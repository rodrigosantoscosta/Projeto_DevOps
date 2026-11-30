#!/usr/bin/env python3
"""Fluxo de teste funcional ponta a ponta (E2E) validando HU01-HU13 contra a aplicacao ativa."""

from __future__ import annotations

import argparse
import json
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
DEFAULT_BASE_URL = "http://localhost:3000/api"


class FlowError(RuntimeError):
    """Erro de validacao funcional no fluxo E2E."""


def assert_true(condition: bool, message: str) -> None:
    if not condition:
        raise FlowError(message)


def api_json(
    base_url: str,
    method: str,
    path: str,
    payload: dict[str, Any] | None = None,
    expected_statuses: tuple[int, ...] = (200,),
) -> tuple[int, Any]:
    url = f"{base_url.rstrip('/')}{path}"
    data = None
    headers: dict[str, str] = {}
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        headers["Content-Type"] = "application/json"

    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            status = resp.status
            raw = resp.read().decode("utf-8") if resp.length != 0 else ""
    except urllib.error.HTTPError as exc:
        status = exc.code
        raw = exc.read().decode("utf-8", errors="replace")
    except urllib.error.URLError as exc:
        raise FlowError(f"Falha de conexao em {method} {url}: {exc.reason}") from exc

    parsed: Any = None
    if raw:
        try:
            parsed = json.loads(raw)
        except json.JSONDecodeError:
            parsed = raw

    if status not in expected_statuses:
        raise FlowError(
            f"{method} {path} retornou HTTP {status} (esperado {expected_statuses}): {parsed}"
        )
    return status, parsed


def api_multipart_file(
    base_url: str,
    path: str,
    fields: dict[str, str],
    field_name: str,
    filename: str,
    file_bytes: bytes,
    content_type: str = "application/pdf",
    expected_statuses: tuple[int, ...] = (201,),
) -> tuple[int, Any]:
    boundary = f"----ProjetoDevOpsE2E{uuid.uuid4().hex}"
    chunks: list[bytes] = []

    for key, val in fields.items():
        chunks.append(f"--{boundary}\r\n".encode("utf-8"))
        chunks.append(f'Content-Disposition: form-data; name="{key}"\r\n\r\n'.encode("utf-8"))
        chunks.append(f"{val}\r\n".encode("utf-8"))

    chunks.append(f"--{boundary}\r\n".encode("utf-8"))
    chunks.append(
        f'Content-Disposition: form-data; name="{field_name}"; filename="{filename}"\r\n'.encode(
            "utf-8"
        )
    )
    chunks.append(f"Content-Type: {content_type}\r\n\r\n".encode("utf-8"))
    chunks.append(file_bytes)
    chunks.append(b"\r\n")
    chunks.append(f"--{boundary}--\r\n".encode("utf-8"))

    body = b"".join(chunks)
    url = f"{base_url.rstrip('/')}{path}"
    req = urllib.request.Request(
        url,
        data=body,
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
        method="POST",
    )

    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            status = resp.status
            raw = resp.read().decode("utf-8")
    except urllib.error.HTTPError as exc:
        status = exc.code
        raw = exc.read().decode("utf-8", errors="replace")
    except urllib.error.URLError as exc:
        raise FlowError(f"Falha de conexao em POST {url}: {exc.reason}") from exc

    try:
        parsed = json.loads(raw) if raw else None
    except json.JSONDecodeError:
        parsed = raw

    if status not in expected_statuses:
        raise FlowError(
            f"POST {path} retornou HTTP {status} (esperado {expected_statuses}): {parsed}"
        )
    return status, parsed


def build_simple_table_pdf(rows: list[list[str]]) -> bytes:
    """Gera um PDF 1.4 valido minimo em memoria com colunas alinhadas por coordenada X."""
    col_x = [40, 100, 420, 490]
    stream_ops = ["BT", "/F1 11 Tf"]
    for row_idx, cells in enumerate(rows):
        y = 740 - row_idx * 22
        for col_idx, cell in enumerate(cells):
            if col_idx >= len(col_x):
                break
            escaped = cell.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
            stream_ops.append(f"1 0 0 1 {col_x[col_idx]} {y} Tm ({escaped}) Tj")
    stream_ops.append("ET")
    stream_bytes = "\n".join(stream_ops).encode("latin-1")

    objects = [
        b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
        b"2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
        (
            b"3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
            b"/Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n"
        ),
        f"4 0 obj\n<< /Length {len(stream_bytes)} >>\nstream\n".encode("latin-1")
        + stream_bytes
        + b"\nendstream\nendobj\n",
        b"5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
    ]

    buf = bytearray(b"%PDF-1.4\n")
    offsets = [0]
    for obj in objects:
        offsets.append(len(buf))
        buf.extend(obj)

    xref_pos = len(buf)
    buf.extend(f"xref\n0 {len(objects) + 1}\n".encode("latin-1"))
    buf.extend(b"0000000000 65535 f \n")
    for offset in offsets[1:]:
        buf.extend(f"{offset:010d} 00000 n \n".encode("latin-1"))

    buf.extend(
        (
            f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\n"
            f"startxref\n{xref_pos}\n%%EOF\n"
        ).encode("latin-1")
    )
    return bytes(buf)


def fetch_health(base_url: str) -> Any:
    """Consulta /health via proxy (/api/health) ou na raiz do backend (/health)."""
    status, health = api_json(
        base_url, "GET", "/health", expected_statuses=(200, 404)
    )
    if status == 404 and base_url.rstrip("/").endswith("/api"):
        root_url = base_url.rstrip("/")[:-4]
        _, health = api_json(root_url, "GET", "/health", expected_statuses=(200,))
    else:
        assert_true(status == 200, f"GET /health retornou HTTP {status}: {health}")
    return health


def step(title: str) -> None:
    print(f"[INFO] {title}")


def passed(title: str) -> None:
    print(f"[OK] {title}")


def run_flow(base_url: str) -> None:
    tag = f"E2E-{int(time.time())}"
    pdf1_path = ROOT_DIR / "docs" / "Fornecedor_1.pdf"
    pdf2_path = ROOT_DIR / "docs" / "Fornecedor_2.pdf"
    assert_true(pdf1_path.is_file(), f"Arquivo de amostra ausente: {pdf1_path}")
    assert_true(pdf2_path.is_file(), f"Arquivo de amostra ausente: {pdf2_path}")

    # 0. Saude e metadados da API
    step("0. Validando /health e /info da aplicacao...")
    health = fetch_health(base_url)
    assert_true(
        isinstance(health, dict)
        and health.get("status") == "ok"
        and health.get("database") == "up",
        f"Health inesperado: {health}",
    )
    _, info = api_json(base_url, "GET", "/info", expected_statuses=(200,))
    assert_true(
        isinstance(info, dict)
        and set(["products", "suppliers", "imports", "comparisons"]).issubset(
            set(info.get("modules", []))
        ),
        f"Modulos inesperados em /info: {info}",
    )
    passed("Health e Info validados (PostgreSQL conectado)")

    # 1. HU01 e HU02 - Produtos internos
    step("1. Validando HU01 e HU02 (cadastro, busca, edicao e exclusao de produtos)...")
    _, prod_a = api_json(
        base_url,
        "POST",
        "/products",
        {
            "code": f"{tag}-A",
            "name": f"Acucar de Coco {tag}",
            "category": "Insumos",
            "unit": "KG",
            "purchasePrice": 90.00,
            "salePrice": 135.00,
            "currentStock": 12,
            "minStock": 3,
            "active": True,
        },
        expected_statuses=(201,),
    )
    _, prod_b = api_json(
        base_url,
        "POST",
        "/products",
        {
            "code": f"{tag}-B",
            "name": f"Adocante Stevia {tag}",
            "category": "Insumos",
            "unit": "UN",
            "purchasePrice": 45.00,
            "salePrice": 70.00,
            "currentStock": 8,
            "minStock": 2,
            "active": True,
        },
        expected_statuses=(201,),
    )
    _, prod_temp = api_json(
        base_url,
        "POST",
        "/products",
        {
            "code": f"{tag}-TMP",
            "name": f"Produto Temporario {tag}",
            "category": "Teste",
            "unit": "UN",
            "purchasePrice": 10.00,
            "salePrice": 15.00,
            "currentStock": 1,
            "minStock": 0,
            "active": False,
        },
        expected_statuses=(201,),
    )

    search_q = urllib.parse.quote(f"{tag}-A")
    _, found_products = api_json(base_url, "GET", f"/products?search={search_q}")
    assert_true(
        any(p["id"] == prod_a["id"] for p in found_products),
        "Busca por codigo nao retornou Produto A.",
    )

    _, updated_prod_a = api_json(
        base_url,
        "PUT",
        f"/products/{prod_a['id']}",
        {"name": f"Acucar de Coco Atualizado {tag}", "currentStock": 20},
    )
    assert_true(
        updated_prod_a["name"] == f"Acucar de Coco Atualizado {tag}"
        and updated_prod_a["currentStock"] == 20,
        f"Edicao de produto nao persistiu: {updated_prod_a}",
    )

    api_json(base_url, "DELETE", f"/products/{prod_temp['id']}", expected_statuses=(204,))
    api_json(base_url, "GET", f"/products/{prod_temp['id']}", expected_statuses=(404,))
    passed("HU01 e HU02 validados")

    # 2. HU03 - Fornecedores
    step("2. Validando HU03 (cadastro, consulta e edicao de fornecedor)...")
    _, supplier = api_json(
        base_url,
        "POST",
        "/suppliers",
        {"name": f"Fornecedor {tag}", "document": "12.345.678/0001-99", "active": True},
        expected_statuses=(201,),
    )
    sup_q = urllib.parse.quote(tag)
    _, found_suppliers = api_json(base_url, "GET", f"/suppliers?search={sup_q}")
    assert_true(
        any(s["id"] == supplier["id"] for s in found_suppliers),
        "Busca de fornecedor nao retornou o fornecedor criado.",
    )
    _, supplier = api_json(
        base_url,
        "PUT",
        f"/suppliers/{supplier['id']}",
        {"name": f"Fornecedor Principal {tag}"},
    )
    assert_true(supplier["name"] == f"Fornecedor Principal {tag}", "Edicao de fornecedor falhou.")
    passed("HU03 validado")

    # 3. HU05 e HU06 - Upload real de PDF e protecao contra duplicidade/formato invalido
    step("3. Validando HU05 e HU06 (extracao de Fornecedor_1.pdf e rejeicao de duplicata)...")
    pdf1_bytes = pdf1_path.read_bytes()
    _, imp1 = api_multipart_file(
        base_url,
        "/imports",
        {"supplierId": str(supplier["id"])},
        "file",
        "Fornecedor_1.pdf",
        pdf1_bytes,
        expected_statuses=(201,),
    )
    assert_true(imp1["status"] == "EXTRAIDA", f"Status inicial inesperado: {imp1['status']}")
    assert_true(
        len(imp1["items"]) == 2,
        f"Esperado 2 itens extraidos em Fornecedor_1.pdf, obtido {len(imp1['items'])}",
    )

    # Reimportacao duplicada deve retornar 409 Conflict
    api_multipart_file(
        base_url,
        "/imports",
        {"supplierId": str(supplier["id"])},
        "file",
        "Fornecedor_1.pdf",
        pdf1_bytes,
        expected_statuses=(409,),
    )
    # Arquivo nao-PDF deve retornar 400 Bad Request
    api_multipart_file(
        base_url,
        "/imports",
        {"supplierId": str(supplier["id"])},
        "file",
        "invalido.pdf",
        b"not-a-pdf-content",
        expected_statuses=(400,),
    )
    passed(
        f"HU05 e HU06 validados (Importacao #{imp1['id']}, "
        f"metodo={imp1['method']}, itens={len(imp1['items'])})"
    )

    # 4. HU04, HU07, HU08, HU09 - Conferencia e conclusao da Importacao #1
    step("4. Validando HU04, HU07, HU08 e HU09 (conferencia, associacao e conclusao)...")
    items1 = imp1["items"]
    _, patched0 = api_json(
        base_url,
        "PATCH",
        f"/imports/{imp1['id']}/items/{items1[0]['id']}",
        {"productId": prod_a["id"], "price": 100.00, "unit": "KG", "status": "VALIDADO"},
    )
    assert_true(
        patched0["status"] == "VALIDADO" and patched0["price"] == "100.00",
        "Item 0 nao validado.",
    )

    _, patched1 = api_json(
        base_url,
        "PATCH",
        f"/imports/{imp1['id']}/items/{items1[1]['id']}",
        {"productId": prod_b["id"], "price": 50.00, "unit": "UN", "status": "VALIDADO"},
    )
    assert_true(
        patched1["status"] == "VALIDADO" and patched1["price"] == "50.00",
        "Item 1 nao validado.",
    )

    _, imp1_review = api_json(base_url, "GET", f"/imports/{imp1['id']}")
    assert_true(
        imp1_review["status"] == "EM_CONFERENCIA",
        f"Esperado status EM_CONFERENCIA apos PATCH, obtido {imp1_review['status']}",
    )

    _, imp1_done = api_json(
        base_url,
        "POST",
        f"/imports/{imp1['id']}/complete",
        expected_statuses=(200, 201),
    )
    assert_true(
        imp1_done["status"] == "CONCLUIDA",
        f"Esperado CONCLUIDA, obtido {imp1_done['status']}",
    )

    # Importacao concluida nao deve aceitar edicao de itens (409)
    api_json(
        base_url,
        "PATCH",
        f"/imports/{imp1['id']}/items/{items1[0]['id']}",
        {"price": 101.00},
        expected_statuses=(409,),
    )
    passed("HU04, HU07, HU08 e HU09 validados na Importacao #1")

    # 5. HU10-HU13 (Rodada 1 - NOVO)
    step("5. Validando HU10-HU13 (precos NOVO e historico inicial)...")
    _, cmp1 = api_json(base_url, "GET", f"/comparisons/imports/{imp1['id']}")
    cmp1_by_prod = {row["product"]["id"]: row for row in cmp1["rows"] if row.get("product")}
    for pid, expected_price in ((prod_a["id"], "100.00"), (prod_b["id"], "50.00")):
        row = cmp1_by_prod.get(pid)
        assert_true(row is not None, f"Produto {pid} ausente na comparacao da Importacao #1.")
        assert_true(
            row["classification"] == "NOVO",
            f"Esperado NOVO para produto {pid}, obtido {row['classification']}",
        )
        assert_true(
            row["currentPrice"] == expected_price,
            f"Preco inesperado para produto {pid}: {row['currentPrice']}",
        )
        assert_true(
            row["previousPrice"] is None and row["percentageChange"] is None,
            "Item NOVO nao deve ter preco anterior.",
        )
    passed("Rodada 1 de comparacao (NOVO) validada")

    # 6. Importacao #2 (Fornecedor_2.pdf) para validar AUMENTOU e DIMINUIU
    step("6. Validando Importacao #2 (Fornecedor_2.pdf) e classificacoes AUMENTOU / DIMINUIU...")
    pdf2_bytes = pdf2_path.read_bytes()
    _, imp2 = api_multipart_file(
        base_url,
        "/imports",
        {"supplierId": str(supplier["id"])},
        "file",
        "Fornecedor_2.pdf",
        pdf2_bytes,
        expected_statuses=(201,),
    )
    assert_true(
        imp2["status"] == "EXTRAIDA",
        f"Status inesperado na Importacao #2: {imp2['status']}",
    )
    items2 = imp2["items"]
    assert_true(
        len(items2) == 2,
        f"Esperado 2 itens em Fornecedor_2.pdf, obtido {len(items2)}",
    )

    # Item 0 -> ProdA: 100.00 -> 120.00 (AUMENTOU +20.00 / +20.00%)
    api_json(
        base_url,
        "PATCH",
        f"/imports/{imp2['id']}/items/{items2[0]['id']}",
        {"productId": prod_a["id"], "price": 120.00, "unit": "KG", "status": "VALIDADO"},
    )
    # Item 1 -> ProdB: 50.00 -> 40.00 (DIMINUIU -10.00 / -20.00%)
    api_json(
        base_url,
        "PATCH",
        f"/imports/{imp2['id']}/items/{items2[1]['id']}",
        {"productId": prod_b["id"], "price": 40.00, "unit": "UN", "status": "VALIDADO"},
    )

    _, imp2_done = api_json(
        base_url,
        "POST",
        f"/imports/{imp2['id']}/complete",
        expected_statuses=(200, 201),
    )
    assert_true(
        imp2_done["status"] == "CONCLUIDA",
        f"Esperado CONCLUIDA na Importacao #2, obtido {imp2_done['status']}",
    )

    _, cmp2 = api_json(base_url, "GET", f"/comparisons/imports/{imp2['id']}")
    cmp2_by_prod = {row["product"]["id"]: row for row in cmp2["rows"] if row.get("product")}

    row_a = cmp2_by_prod[prod_a["id"]]
    assert_true(
        row_a["classification"] == "AUMENTOU"
        and row_a["previousPrice"] == "100.00"
        and row_a["currentPrice"] == "120.00"
        and row_a["absoluteDifference"] == "20.00"
        and row_a["percentageChange"] == "20.00",
        f"Comparacao AUMENTOU incorreta: {row_a}",
    )

    row_b = cmp2_by_prod[prod_b["id"]]
    assert_true(
        row_b["classification"] == "DIMINUIU"
        and row_b["previousPrice"] == "50.00"
        and row_b["currentPrice"] == "40.00"
        and row_b["absoluteDifference"] == "-10.00"
        and row_b["percentageChange"] == "-20.00",
        f"Comparacao DIMINUIU incorreta: {row_b}",
    )
    passed("Classificacoes AUMENTOU e DIMINUIU validadas")

    # 7. Importacao #3 (PDF em memoria): associacao automatica HU04, SEM_ALTERACAO e PENDENTE
    step("7. Validando Importacao #3 (associacao automatica HU04, SEM_ALTERACAO e PENDENTE)...")
    pdf3_bytes = build_simple_table_pdf(
        [
            ["Ref.", "Descricao", "Unid.", "Preco"],
            ["1076", "ACUCAR DE COCO", "KG", "120,00"],
            ["9999", f"AVULSO {tag}", "UN", "19,90"],
        ]
    )
    _, imp3 = api_multipart_file(
        base_url,
        "/imports",
        {"supplierId": str(supplier["id"])},
        "file",
        f"cotacao_rodada3_{tag}.pdf",
        pdf3_bytes,
        expected_statuses=(201,),
    )
    items3 = imp3["items"]
    assert_true(len(items3) == 2, f"Esperado 2 itens na Importacao #3, obtido {len(items3)}")
    assert_true(
        items3[0].get("product") is not None and items3[0]["product"]["id"] == prod_a["id"],
        f"Esperado associacao automatica (HU04) com produto {prod_a['id']}, obtido {items3[0]}",
    )
    assert_true(
        items3[1].get("product") is None,
        f"Segundo item nao deveria ser reconhecido automaticamente: {items3[1]}",
    )

    # Valida apenas o item 0 mantendo o mesmo preco (120.00 -> SEM_ALTERACAO); item 1 segue PENDENTE
    api_json(
        base_url,
        "PATCH",
        f"/imports/{imp3['id']}/items/{items3[0]['id']}",
        {"productId": prod_a["id"], "price": 120.00, "unit": "KG", "status": "VALIDADO"},
    )
    _, imp3_done = api_json(
        base_url,
        "POST",
        f"/imports/{imp3['id']}/complete",
        expected_statuses=(200, 201),
    )
    assert_true(
        imp3_done["status"] == "CONCLUIDA",
        f"Esperado CONCLUIDA na Importacao #3, obtido {imp3_done['status']}",
    )

    _, cmp3 = api_json(base_url, "GET", f"/comparisons/imports/{imp3['id']}")
    cmp3_by_prod = {row["product"]["id"]: row for row in cmp3["rows"] if row.get("product")}
    row_c = cmp3_by_prod[prod_a["id"]]
    assert_true(
        row_c["classification"] == "SEM_ALTERACAO"
        and row_c["previousPrice"] == "120.00"
        and row_c["currentPrice"] == "120.00"
        and row_c["absoluteDifference"] == "0.00"
        and row_c["percentageChange"] == "0.00",
        f"Comparacao SEM_ALTERACAO incorreta: {row_c}",
    )
    pending_rows = [row for row in cmp3["rows"] if row["classification"] == "PENDENTE"]
    assert_true(
        len(pending_rows) == 1,
        f"Esperado 1 linha PENDENTE na Importacao #3, obtido {cmp3['rows']}",
    )
    passed("Associacao automatica (HU04), SEM_ALTERACAO e PENDENTE validadas")

    # 8. HU10 - Historico imutavel preservado
    step("8. Validando HU10 (preservacao do historico imutavel de precos)...")
    _, history_a = api_json(
        base_url,
        "GET",
        f"/comparisons/history?productId={prod_a['id']}&supplierId={supplier['id']}",
    )
    assert_true(
        len(history_a) == 3
        and history_a[0]["price"] == "100.00"
        and history_a[0]["classification"] == "NOVO"
        and history_a[1]["price"] == "120.00"
        and history_a[1]["classification"] == "AUMENTOU"
        and history_a[2]["price"] == "120.00"
        and history_a[2]["classification"] == "SEM_ALTERACAO",
        f"Historico de precos inesperado para Produto A: {history_a}",
    )
    passed("HU10 validado: historico preservou todas as cotacoes sem sobrescrita")

    print("")
    print(f"[OK] Fluxo E2E completo aprovado contra {base_url} (tag={tag}).")


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Executa o fluxo de teste funcional E2E (HU01-HU13) na API."
    )
    parser.add_argument(
        "--base-url",
        default=DEFAULT_BASE_URL,
        help=f"URL base da API (padrao: {DEFAULT_BASE_URL})",
    )
    args = parser.parse_args()

    try:
        run_flow(args.base_url)
    except FlowError as exc:
        print(f"[FALHA] {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
