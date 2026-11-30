"""Testes automatizados do microservico extrator de PDFs."""

import io
from pathlib import Path

import fitz
import pytest
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw, ImageFont

from app.main import app

client = TestClient(app)
DOCS_DIR = Path(__file__).resolve().parents[3] / "docs"


def _build_rasterized_pdf(text: str) -> bytes:
    image = Image.new("RGB", (640, 140), "white")
    draw = ImageDraw.Draw(image)
    font = ImageFont.load_default(size=28)
    draw.text((24, 48), text, fill="black", font=font)

    png_buffer = io.BytesIO()
    image.save(png_buffer, format="PNG")

    pdf_doc = fitz.open()
    page = pdf_doc.new_page(width=640, height=140)
    page.insert_image(page.rect, stream=png_buffer.getvalue())
    pdf_bytes = pdf_doc.tobytes()
    pdf_doc.close()
    return pdf_bytes


def _build_hybrid_pdf(native_text: str, raster_text: str) -> bytes:
    image = Image.new("RGB", (640, 140), "white")
    draw = ImageDraw.Draw(image)
    font = ImageFont.load_default(size=28)
    draw.text((24, 48), raster_text, fill="black", font=font)

    png_buffer = io.BytesIO()
    image.save(png_buffer, format="PNG")

    pdf_doc = fitz.open()
    native_page = pdf_doc.new_page(width=640, height=140)
    native_page.insert_text((24, 60), native_text)

    raster_page = pdf_doc.new_page(width=640, height=140)
    raster_page.insert_image(raster_page.rect, stream=png_buffer.getvalue())

    pdf_bytes = pdf_doc.tobytes()
    pdf_doc.close()
    return pdf_bytes


def test_health_endpoint() -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "service": "pdf-extractor"}


def test_extract_rejects_empty_and_invalid_payloads() -> None:
    empty_response = client.post(
        "/extract",
        files={"file": ("vazio.pdf", b"", "application/pdf")},
    )
    assert empty_response.status_code == 400

    fake_pdf_response = client.post(
        "/extract",
        files={"file": ("falso.pdf", b"nao e um pdf valido", "application/pdf")},
    )
    assert fake_pdf_response.status_code == 400

    corrupt_pdf_response = client.post(
        "/extract",
        files={"file": ("corrompido.pdf", b"%PDF-1.4\nconteudo corrompido", "application/pdf")},
    )
    assert corrupt_pdf_response.status_code == 400


def test_extract_rejects_oversized_payload(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("app.main.MAX_UPLOAD_BYTES", 32)
    oversized = b"%PDF-1.4\n" + b"0" * 64

    response = client.post(
        "/extract",
        files={"file": ("grande.pdf", oversized, "application/pdf")},
    )

    assert response.status_code == 413


@pytest.mark.parametrize("sample_name", ["Fornecedor_1.pdf", "Fornecedor_2.pdf"])
def test_extract_reference_pdfs(sample_name: str) -> None:
    pdf_path = DOCS_DIR / sample_name
    assert pdf_path.is_file(), f"Amostra nao encontrada: {pdf_path}"

    with pdf_path.open("rb") as handle:
        response = client.post(
            "/extract",
            files={"file": (sample_name, handle, "application/pdf")},
        )

    assert response.status_code == 200
    payload = response.json()
    assert payload["filename"] == sample_name
    assert payload["method"] == "native"
    assert payload["pages"] >= 1
    assert payload["item_count"] == 2
    assert len(payload["items"]) == 2

    first_columns = payload["items"][0]["columns"]
    if sample_name == "Fornecedor_1.pdf":
        assert len(first_columns) >= 4
        assert "1076" in first_columns
        assert "ACUCAR DE COCO" in first_columns
        assert "KG" in first_columns
        assert "32" in first_columns
        assert all("Ref. Interna" not in item["columns"] for item in payload["items"])
    else:
        assert len(first_columns) >= 3
        assert "ACUCAR DE COCO" in first_columns
        assert "32" in first_columns
        assert all("Descrição" not in item["columns"] for item in payload["items"])


def test_extract_rasterized_pdf_uses_ocr_fallback() -> None:
    raster_pdf = _build_rasterized_pdf("ARROZ TIPO 1 12,50")
    response = client.post(
        "/extract",
        files={"file": ("escaneado.pdf", raster_pdf, "application/pdf")},
    )

    assert response.status_code == 200
    payload = response.json()
    assert payload["filename"] == "escaneado.pdf"
    assert payload["method"] == "ocr"
    assert payload["pages"] == 1
    assert payload["item_count"] >= 1
    assert len(payload["items"]) == payload["item_count"]


def test_extract_mixed_pdf_applies_ocr_per_page() -> None:
    hybrid_pdf = _build_hybrid_pdf("FEIJAO CARIOCA KG 8,90", "ARROZ TIPO 1 12,50")
    response = client.post(
        "/extract",
        files={"file": ("misto.pdf", hybrid_pdf, "application/pdf")},
    )

    assert response.status_code == 200
    payload = response.json()
    assert payload["method"] == "hybrid"
    assert payload["pages"] == 2
    assert {item["page"] for item in payload["items"]} == {1, 2}
