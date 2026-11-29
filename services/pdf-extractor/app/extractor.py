"""Extracao hibrida de PDFs em CPU com pdfplumber e fallback RapidOCR."""

from __future__ import annotations

import io
import logging
import unicodedata
from functools import lru_cache
from typing import Any

import pdfplumber

logger = logging.getLogger(__name__)
MAX_OCR_PAGES = 50
TEXT_TABLE_SETTINGS = {
    "vertical_strategy": "text",
    "horizontal_strategy": "text",
}
HEADER_TERMS = (
    "ref",
    "cod",
    "produto",
    "descric",
    "unid",
    "preco",
    "valor",
    "atacado",
    "varejo",
    "qtd",
    "quant",
    "fardo",
)


def _clean_cell(value: Any) -> str:
    if value is None:
        return ""
    return " ".join(str(value).split())


def _normalize_ascii_lower(value: str) -> str:
    normalized = unicodedata.normalize("NFKD", value)
    return normalized.encode("ascii", "ignore").decode("ascii").lower()


def _is_header_row(non_empty: list[str]) -> bool:
    joined = " ".join(non_empty)
    if any(ch.isdigit() for ch in joined):
        return False

    header_hits = 0
    for cell in non_empty:
        ascii_cell = _normalize_ascii_lower(cell)
        if any(term in ascii_cell for term in HEADER_TERMS):
            header_hits += 1
    return header_hits >= 2


@lru_cache(maxsize=1)
def _get_ocr_engine() -> Any:
    from rapidocr_onnxruntime import RapidOCR

    return RapidOCR()


def _extract_with_ocr(
    pdf_bytes: bytes,
    page_numbers: list[int] | None = None,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    import fitz

    items: list[dict[str, Any]] = []
    inconsistencies: list[dict[str, Any]] = []

    try:
        ocr_engine = _get_ocr_engine()
        with fitz.open(stream=pdf_bytes, filetype="pdf") as document:
            target_pages = (
                page_numbers
                if page_numbers is not None
                else list(range(1, document.page_count + 1))
            )
            if len(target_pages) > MAX_OCR_PAGES:
                raise ValueError(
                    f"PDF excede o limite de {MAX_OCR_PAGES} paginas para processamento OCR."
                )

            for page_idx in target_pages:
                if page_idx < 1 or page_idx > document.page_count:
                    continue
                page = document[page_idx - 1]
                pixmap = page.get_pixmap(dpi=150)
                result, _ = ocr_engine(pixmap.tobytes("png"))
                if not result:
                    inconsistencies.append(
                        {"page": page_idx, "reason": "Nenhum texto detectado via OCR"}
                    )
                    continue

                for row_idx, entry in enumerate(result, start=1):
                    text = _clean_cell(entry[1] if len(entry) > 1 else "")
                    if text:
                        items.append(
                            {
                                "page": page_idx,
                                "row_index": row_idx,
                                "columns": [text],
                                "raw_text": text,
                            }
                        )
    except ValueError:
        raise
    except Exception as exc:
        logger.exception("Falha ao executar fallback OCR")
        raise RuntimeError("Falha ao executar fallback OCR no arquivo PDF.") from exc

    return items, inconsistencies


def extract_pdf_bytes(pdf_bytes: bytes, filename: str) -> dict[str, Any]:
    """Extrai dados tabulares ou textuais de um PDF, com fallback OCR em CPU."""
    items: list[dict[str, Any]] = []
    inconsistencies: list[dict[str, Any]] = []
    has_native_text = False
    ocr_pages: list[int] = []

    try:
        with pdfplumber.open(io.BytesIO(pdf_bytes)) as pdf:
            total_pages = len(pdf.pages)
            for page_idx, page in enumerate(pdf.pages, start=1):
                page_items_before = len(items)
                tables = page.extract_tables() or []
                if not tables:
                    tables = page.extract_tables(TEXT_TABLE_SETTINGS) or []

                for table in tables:
                    for row_idx, row in enumerate(table, start=1):
                        cleaned = [_clean_cell(cell) for cell in row]
                        non_empty = [cell for cell in cleaned if cell]
                        if not non_empty or _is_header_row(non_empty):
                            continue
                        if len(non_empty) == 1 and len(cleaned) > 1:
                            inconsistencies.append(
                                {
                                    "page": page_idx,
                                    "row_index": row_idx,
                                    "reason": "Linha tabular com apenas uma coluna preenchida",
                                }
                            )
                        items.append(
                            {
                                "page": page_idx,
                                "row_index": row_idx,
                                "columns": cleaned,
                                "raw_text": " | ".join(non_empty),
                            }
                        )

                native_text = (page.extract_text() or "").strip()
                if native_text:
                    has_native_text = True
                    if len(items) == page_items_before:
                        for line_idx, raw_line in enumerate(native_text.splitlines(), start=1):
                            cleaned_line = _clean_cell(raw_line)
                            if cleaned_line and not _is_header_row([cleaned_line]):
                                items.append(
                                    {
                                        "page": page_idx,
                                        "row_index": line_idx,
                                        "columns": [cleaned_line],
                                        "raw_text": cleaned_line,
                                    }
                                )
                elif len(items) == page_items_before:
                    ocr_pages.append(page_idx)
    except Exception as exc:
        logger.exception("Falha ao abrir ou extrair PDF nativo '%s'", filename)
        raise ValueError(f"Arquivo PDF invalido ou corrompido: {exc}") from exc

    method = "native"
    if ocr_pages:
        method = "hybrid" if has_native_text else "ocr"
        ocr_items, ocr_inconsistencies = _extract_with_ocr(pdf_bytes, ocr_pages)
        items.extend(ocr_items)
        inconsistencies.extend(ocr_inconsistencies)

    items.sort(key=lambda item: (int(item["page"]), int(item["row_index"])))

    return {
        "filename": filename,
        "method": method,
        "pages": total_pages,
        "item_count": len(items),
        "items": items,
        "inconsistencies": inconsistencies,
    }
