"""API FastAPI para extracao de arquivos PDF de fornecedores."""

from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI, File, HTTPException, UploadFile

from app.extractor import extract_pdf_bytes

MAX_UPLOAD_BYTES = 15 * 1024 * 1024

app = FastAPI(
    title="Projeto DevOps - Extrator PDF",
    version="0.1.0",
)


@app.get("/health")
def health() -> dict[str, str]:
    """Verifica a disponibilidade do servico extrator."""
    return {"status": "ok", "service": "pdf-extractor"}


@app.post("/extract")
def extract_pdf(file: UploadFile = File(...)) -> dict[str, object]:
    """Recebe um PDF via multipart/form-data e retorna os itens extraidos."""
    filename = Path(file.filename or "documento.pdf").name or "documento.pdf"
    content = file.file.read(MAX_UPLOAD_BYTES + 1)

    if not content:
        raise HTTPException(status_code=400, detail="Arquivo PDF vazio.")

    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=413,
            detail=f"Arquivo excede o limite maximo de {MAX_UPLOAD_BYTES // (1024 * 1024)} MB.",
        )

    if not content.lstrip().startswith(b"%PDF-"):
        raise HTTPException(status_code=400, detail="Formato invalido: envie um arquivo PDF.")

    try:
        return extract_pdf_bytes(content, filename)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
