import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { HistoryRow, ImportComparison, PriceClassification } from './api/comparisons';
import { ImportDetail, ImportItem, ImportSummary } from './api/imports';
import { Product } from './api/products';
import { Supplier } from './api/suppliers';

interface StoredImport extends ImportDetail {
  fileSignature: string;
}

function toImportSummary(record: StoredImport): ImportSummary {
  return {
    id: record.id,
    supplier: record.supplier,
    fileName: record.fileName,
    status: record.status,
    method: record.method,
    pageCount: record.pageCount,
    itemCount: record.itemCount,
    errorMessage: record.errorMessage,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

function toImportDetail(record: StoredImport): ImportDetail {
  return {
    ...toImportSummary(record),
    inconsistencies: record.inconsistencies,
    items: record.items,
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

function classifyPrice(previous: number | null, current: number): {
  previousPrice: string | null;
  absoluteDifference: string | null;
  percentageChange: string | null;
  classification: PriceClassification;
} {
  if (previous === null) {
    return {
      previousPrice: null,
      absoluteDifference: null,
      percentageChange: null,
      classification: 'NOVO',
    };
  }
  const diff = Number((current - previous).toFixed(2));
  const pct = previous === 0 ? 0 : Number(((diff / previous) * 100).toFixed(2));
  const classification: PriceClassification =
    diff > 0 ? 'AUMENTOU' : diff < 0 ? 'DIMINUIU' : 'SEM_ALTERACAO';

  return {
    previousPrice: previous.toFixed(2),
    absoluteDifference: diff.toFixed(2),
    percentageChange: pct.toFixed(2),
    classification,
  };
}

function createStatefulApiFetch() {
  const now = '2026-11-30T11:00:00.000Z';
  const products: Product[] = [];
  const suppliers: Supplier[] = [];
  const imports: StoredImport[] = [];
  const history: HistoryRow[] = [];

  let nextProductId = 1;
  let nextSupplierId = 1;
  let nextImportId = 1;
  let nextItemId = 1;
  let nextPriceId = 1;

  return vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> => {
    const rawUrl = typeof input === 'string' ? input : input.toString();
    const url = new URL(rawUrl, 'http://localhost:3000');
    const path = url.pathname.replace(/^\/api/, '');
    const method = (init.method ?? 'GET').toUpperCase();

    if (path === '/health' && method === 'GET') {
      return jsonResponse({
        status: 'ok',
        service: 'backend',
        database: 'up',
        timestamp: now,
      });
    }

    if (path === '/products' && method === 'GET') {
      const search = (url.searchParams.get('search') ?? '').trim().toLowerCase();
      const filtered = search
        ? products.filter(
            (p) => p.code.toLowerCase().includes(search) || p.name.toLowerCase().includes(search),
          )
        : products;
      return jsonResponse(filtered);
    }

    if (path === '/products' && method === 'POST') {
      const body = JSON.parse(String(init.body));
      const created: Product = {
        id: nextProductId++,
        code: body.code,
        name: body.name,
        category: body.category,
        unit: body.unit,
        purchasePrice: Number(body.purchasePrice).toFixed(2),
        salePrice: Number(body.salePrice).toFixed(2),
        currentStock: Number(body.currentStock),
        minStock: Number(body.minStock),
        active: Boolean(body.active),
        createdAt: now,
        updatedAt: now,
      };
      products.push(created);
      return jsonResponse(created, 201);
    }

    const productMatch = path.match(/^\/products\/(\d+)$/);
    if (productMatch && method === 'PUT') {
      const id = Number(productMatch[1]);
      const target = products.find((p) => p.id === id);
      if (!target) {
        return jsonResponse({ message: 'Produto nao encontrado.' }, 404);
      }
      const body = JSON.parse(String(init.body));
      Object.assign(target, {
        ...body,
        purchasePrice: Number(body.purchasePrice).toFixed(2),
        salePrice: Number(body.salePrice).toFixed(2),
        updatedAt: now,
      });
      return jsonResponse(target);
    }

    if (path === '/suppliers' && method === 'GET') {
      const search = (url.searchParams.get('search') ?? '').trim().toLowerCase();
      const filtered = search
        ? suppliers.filter(
            (s) =>
              s.name.toLowerCase().includes(search) ||
              (s.document ?? '').toLowerCase().includes(search),
          )
        : suppliers;
      return jsonResponse(filtered);
    }

    if (path === '/suppliers' && method === 'POST') {
      const body = JSON.parse(String(init.body));
      const created: Supplier = {
        id: nextSupplierId++,
        name: body.name,
        document: body.document || null,
        active: Boolean(body.active),
        createdAt: now,
        updatedAt: now,
      };
      suppliers.push(created);
      return jsonResponse(created, 201);
    }

    if (path === '/imports' && method === 'GET') {
      return jsonResponse(imports.map(toImportSummary));
    }

    if (path === '/imports' && method === 'POST') {
      const formData = init.body as FormData;
      const supplierId = Number(formData.get('supplierId'));
      const file = formData.get('file') as File;
      const supplier = suppliers.find((s) => s.id === supplierId);
      if (!supplier) {
        return jsonResponse({ message: 'Fornecedor nao encontrado.' }, 404);
      }
      const signature = `${supplierId}:${file.name}:${file.size}`;
      const existing = imports.find((imp) => imp.fileSignature === signature && imp.status !== 'DUPLICADA');
      if (existing) {
        return jsonResponse(
          { message: `Arquivo ja importado para este fornecedor na importacao #${existing.id}.` },
          409,
        );
      }

      const importId = nextImportId++;
      const items: ImportItem[] = [
        {
          id: nextItemId++,
          page: 1,
          rowIndex: 1,
          rawText: '1076 | ACUCAR DE COCO | KG | 32 | 32',
          columns: ['1076', 'ACUCAR DE COCO', 'KG', '32', '32'],
          reference: file.name.includes('Fornecedor_1') ? '1076' : null,
          description: 'ACUCAR DE COCO',
          unit: 'KG',
          quantity: '1.000',
          price: '32.00',
          status: 'PENDENTE',
          notes: [],
          product: null,
        },
        {
          id: nextItemId++,
          page: 1,
          rowIndex: 2,
          rawText: '1077 | DOCANTE STEVIA COLOR ANDINA 40G | UN | 78 | 78',
          columns: ['1077', 'DOCANTE STEVIA COLOR ANDINA 40G', 'UN', '78', '78'],
          reference: file.name.includes('Fornecedor_1') ? '1077' : null,
          description: 'DOCANTE STEVIA COLOR ANDINA 40G',
          unit: 'UN',
          quantity: '1.000',
          price: '78.00',
          status: 'PENDENTE',
          notes: [],
          product: null,
        },
      ];

      const created: StoredImport = {
        id: importId,
        supplier: { id: supplier.id, name: supplier.name },
        fileName: file.name,
        fileSignature: signature,
        status: 'EXTRAIDA',
        method: 'native',
        pageCount: 1,
        itemCount: items.length,
        errorMessage: null,
        inconsistencies: [],
        items,
        createdAt: now,
        updatedAt: now,
      };
      imports.unshift(created);
      return jsonResponse(toImportDetail(created), 201);
    }

    const importMatch = path.match(/^\/imports\/(\d+)$/);
    if (importMatch && method === 'GET') {
      const id = Number(importMatch[1]);
      const found = imports.find((imp) => imp.id === id);
      if (!found) {
        return jsonResponse({ message: 'Importacao nao encontrada.' }, 404);
      }
      return jsonResponse(toImportDetail(found));
    }

    const itemMatch = path.match(/^\/imports\/(\d+)\/items\/(\d+)$/);
    if (itemMatch && method === 'PATCH') {
      const importId = Number(itemMatch[1]);
      const itemId = Number(itemMatch[2]);
      const imp = imports.find((entry) => entry.id === importId);
      const item = imp?.items.find((entry) => entry.id === itemId);
      if (!imp || !item) {
        return jsonResponse({ message: 'Item nao encontrado.' }, 404);
      }
      const body = JSON.parse(String(init.body));
      const linkedProduct =
        typeof body.productId === 'number'
          ? products.find((p) => p.id === body.productId) ?? null
          : null;

      item.reference = body.reference ?? item.reference;
      item.description = body.description ?? item.description;
      item.unit = body.unit ?? item.unit;
      item.quantity = body.quantity !== null && body.quantity !== undefined ? Number(body.quantity).toFixed(3) : item.quantity;
      item.price = body.price !== null && body.price !== undefined ? Number(body.price).toFixed(2) : item.price;
      item.product = linkedProduct
        ? { id: linkedProduct.id, code: linkedProduct.code, name: linkedProduct.name }
        : null;
      item.status = body.status ?? item.status;
      if (imp.status === 'EXTRAIDA') {
        imp.status = 'EM_CONFERENCIA';
      }
      return jsonResponse(item);
    }

    const completeMatch = path.match(/^\/imports\/(\d+)\/complete$/);
    if (completeMatch && method === 'POST') {
      const importId = Number(completeMatch[1]);
      const imp = imports.find((entry) => entry.id === importId);
      if (!imp) {
        return jsonResponse({ message: 'Importacao nao encontrada.' }, 404);
      }
      for (const item of imp.items) {
        if (item.status === 'VALIDADO' && item.product && item.price) {
          const previousRow = history.find(
            (row) => row.product.id === item.product!.id && row.supplier.id === imp.supplier.id,
          );
          const prevValue = previousRow ? Number(previousRow.price) : null;
          const currValue = Number(item.price);
          const delta = classifyPrice(prevValue, currValue);
          history.unshift({
            priceRecordId: nextPriceId++,
            importId: imp.id,
            product: item.product,
            supplier: imp.supplier,
            unit: item.unit ?? 'UN',
            price: currValue.toFixed(2),
            previousPrice: delta.previousPrice,
            absoluteDifference: delta.absoluteDifference,
            percentageChange: delta.percentageChange,
            classification: delta.classification,
            recordedAt: now,
          });
        }
      }
      imp.status = 'CONCLUIDA';
      return jsonResponse(toImportDetail(imp));
    }

    const comparisonMatch = path.match(/^\/comparisons\/imports\/(\d+)$/);
    if (comparisonMatch && method === 'GET') {
      const importId = Number(comparisonMatch[1]);
      const imp = imports.find((entry) => entry.id === importId);
      if (!imp) {
        return jsonResponse({ message: 'Importacao nao encontrada.' }, 404);
      }
      const rows = imp.items
        .filter((item) => item.status !== 'IGNORADO')
        .map((item) => {
          if (item.status !== 'VALIDADO' || !item.product || !item.price) {
            return {
              itemId: item.id,
              product: item.product,
              reference: item.reference,
              description: item.description,
              unit: item.unit,
              previousPrice: null,
              currentPrice: item.price,
              absoluteDifference: null,
              percentageChange: null,
              classification: 'PENDENTE' as PriceClassification,
            };
          }
          const matchingHistory = history.find(
            (row) => row.importId === imp.id && row.product.id === item.product!.id,
          );
          return {
            itemId: item.id,
            product: item.product,
            reference: item.reference,
            description: item.description,
            unit: item.unit,
            previousPrice: matchingHistory?.previousPrice ?? null,
            currentPrice: item.price,
            absoluteDifference: matchingHistory?.absoluteDifference ?? null,
            percentageChange: matchingHistory?.percentageChange ?? null,
            classification: matchingHistory?.classification ?? ('NOVO' as PriceClassification),
          };
        });

      const payload: ImportComparison = {
        importId: imp.id,
        supplier: imp.supplier,
        fileName: imp.fileName,
        status: imp.status,
        rows,
        summary: {
          total: rows.length,
          validated: rows.filter((r) => r.classification !== 'PENDENTE').length,
          pending: rows.filter((r) => r.classification === 'PENDENTE').length,
          increased: rows.filter((r) => r.classification === 'AUMENTOU').length,
          decreased: rows.filter((r) => r.classification === 'DIMINUIU').length,
          unchanged: rows.filter((r) => r.classification === 'SEM_ALTERACAO').length,
          newItems: rows.filter((r) => r.classification === 'NOVO').length,
        },
      };
      return jsonResponse(payload);
    }

    if (path === '/comparisons/history' && method === 'GET') {
      const productId = url.searchParams.get('productId');
      const supplierId = url.searchParams.get('supplierId');
      const filtered = history.filter((row) => {
        if (productId && row.product.id !== Number(productId)) {
          return false;
        }
        if (supplierId && row.supplier.id !== Number(supplierId)) {
          return false;
        }
        return true;
      });
      return jsonResponse(filtered);
    }

    return jsonResponse({ message: `Rota nao simulada: ${method} ${path}` }, 404);
  });
}

describe('Fluxo E2E da UI (validacao das funcionalidades basicas HU01-HU13)', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('percorre o roteiro completo da aplicacao: saude, produto, fornecedor, importacao, conferencia, duplicidade e comparacao', async () => {
    vi.stubGlobal('fetch', createStatefulApiFetch());

    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>,
    );

    // 0. Visao Geral / Saude
    expect(await screen.findByText('PostgreSQL 16')).toBeInTheDocument();
    expect(screen.getByText('ok')).toBeInTheDocument();
    expect(screen.getByText('up')).toBeInTheDocument();

    // 1. Produtos (HU01 e HU02)
    fireEvent.click(screen.getByRole('link', { name: 'Produtos' }));
    expect(await screen.findByText('Nenhum produto cadastrado ainda.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Novo produto' }));
    fireEvent.change(screen.getByLabelText('Codigo'), { target: { value: 'P001' } });
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Acucar de Coco' } });
    fireEvent.change(screen.getByLabelText('Categoria'), { target: { value: 'Mercearia' } });
    fireEvent.change(screen.getByLabelText('Unidade'), { target: { value: 'KG' } });
    fireEvent.change(screen.getByLabelText('Preco de compra'), { target: { value: '30.00' } });
    fireEvent.change(screen.getByLabelText('Preco de venda'), { target: { value: '45.00' } });
    fireEvent.change(screen.getByLabelText('Estoque atual'), { target: { value: '10' } });
    fireEvent.change(screen.getByLabelText('Estoque minimo'), { target: { value: '2' } });
    fireEvent.submit(screen.getByRole('form', { name: 'Cadastro de produto' }));

    await waitFor(() => {
      expect(screen.getByText('Acucar de Coco')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Editar Acucar de Coco' }));
    fireEvent.change(screen.getByLabelText('Estoque atual'), { target: { value: '12' } });
    fireEvent.submit(screen.getByRole('form', { name: 'Edicao do produto P001' }));

    await waitFor(() => {
      const productRow = screen.getByText('Acucar de Coco').closest('tr');
      expect(productRow).not.toBeNull();
      expect(within(productRow!).getByText('12')).toBeInTheDocument();
    });

    // 2. Fornecedores (HU03)
    fireEvent.click(screen.getByRole('link', { name: 'Fornecedores' }));
    expect(await screen.findByText('Nenhum fornecedor cadastrado ainda.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Novo fornecedor' }));
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Fornecedor Teste 1' } });
    fireEvent.change(screen.getByLabelText('Documento (opcional)'), {
      target: { value: '12.345.678/0001-90' },
    });
    fireEvent.submit(screen.getByRole('form', { name: 'Cadastro de fornecedor' }));
    await waitFor(() => {
      expect(screen.getByText('Fornecedor Teste 1')).toBeInTheDocument();
    });

    // 3. Importacoes PDF + Duplicidade (HU05 e HU06)
    fireEvent.click(screen.getByRole('link', { name: 'Importacoes' }));
    await waitFor(() => {
      expect(screen.getByText('Nenhuma importacao registrada ainda.')).toBeInTheDocument();
    });

    const pdf1 = new File(['%PDF-1.4\nFornecedor 1'], 'Fornecedor_1.pdf', {
      type: 'application/pdf',
    });
    fireEvent.change(screen.getByLabelText('Fornecedor'), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText('Arquivo PDF (ate 15 MB)'), {
      target: { files: [pdf1] },
    });
    fireEvent.submit(screen.getByRole('form', { name: 'Envio de PDF' }));

    await waitFor(() => {
      expect(screen.getByText('Importacao #1 registrada com 2 item(ns).')).toBeInTheDocument();
      expect(screen.getByText('Fornecedor_1.pdf')).toBeInTheDocument();
    });

    // Reenvio duplicado deve exibir erro (409)
    fireEvent.change(screen.getByLabelText('Arquivo PDF (ate 15 MB)'), {
      target: { files: [pdf1] },
    });
    fireEvent.submit(screen.getByRole('form', { name: 'Envio de PDF' }));
    await waitFor(() => {
      expect(
        screen.getByText('Arquivo ja importado para este fornecedor na importacao #1.'),
      ).toBeInTheDocument();
    });

    // 4. Conferencia, associacao e conclusao (HU04, HU07, HU08, HU09)
    fireEvent.click(screen.getByRole('link', { name: 'Conferir' }));
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Conferencia da Importacao #1' }),
      ).toBeInTheDocument();
    });
    expect(screen.getAllByText('Nao reconhecido')).toHaveLength(2);

    fireEvent.change(screen.getByLabelText('Produto do item 1'), { target: { value: '1' } });
    const row1 = screen.getByLabelText('Produto do item 1').closest('tr')!;
    fireEvent.click(within(row1).getByRole('button', { name: 'Validar' }));
    await waitFor(() => {
      expect(screen.getByText('Item #1 atualizado com status Validado.')).toBeInTheDocument();
    });

    const row2 = screen.getByLabelText('Produto do item 2').closest('tr')!;
    fireEvent.click(within(row2).getByRole('button', { name: 'Ignorar' }));
    await waitFor(() => {
      expect(screen.getByText('Item #2 atualizado com status Ignorado.')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Concluir importacao' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar conclusao' }));

    await waitFor(() => {
      expect(
        screen.getByText('Importacao concluida e precos validados gravados no historico.'),
      ).toBeInTheDocument();
    });
    expect(screen.getByLabelText('Preco do item 1')).toBeDisabled();

    // 5. Comparacao da 1a importacao (NOVO)
    fireEvent.click(screen.getByRole('link', { name: 'Ver comparacao desta importacao' }));
    await waitFor(() => {
      expect(screen.getByText('Importacao #1 - Fornecedor Teste 1')).toBeInTheDocument();
    });
    expect(screen.getByText('Novo')).toBeInTheDocument();
    expect(screen.getByText(/32,00/)).toBeInTheDocument();

    // 6. Segunda importacao simulando aumento (32.00 -> 35.00 = AUMENTOU) e historico geral
    fireEvent.click(screen.getByRole('link', { name: 'Importacoes' }));
    await waitFor(() => {
      expect(screen.getByText('Fornecedor_1.pdf')).toBeInTheDocument();
    });

    const pdf2 = new File(['%PDF-1.4\nFornecedor 2 alterado'], 'Fornecedor_2.pdf', {
      type: 'application/pdf',
    });
    fireEvent.change(screen.getByLabelText('Fornecedor'), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText('Arquivo PDF (ate 15 MB)'), {
      target: { files: [pdf2] },
    });
    fireEvent.submit(screen.getByRole('form', { name: 'Envio de PDF' }));

    await waitFor(() => {
      expect(screen.getByText('Importacao #2 registrada com 2 item(ns).')).toBeInTheDocument();
    });

    const conferLinks = screen.getAllByRole('link', { name: 'Conferir' });
    fireEvent.click(conferLinks[0]);
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Conferencia da Importacao #2' }),
      ).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText('Preco do item 3'), { target: { value: '35.00' } });
    fireEvent.change(screen.getByLabelText('Produto do item 3'), { target: { value: '1' } });
    const imp2Row1 = screen.getByLabelText('Produto do item 3').closest('tr')!;
    fireEvent.click(within(imp2Row1).getByRole('button', { name: 'Validar' }));
    await waitFor(() => {
      expect(screen.getByText('Item #3 atualizado com status Validado.')).toBeInTheDocument();
    });

    const imp2Row2 = screen.getByLabelText('Produto do item 4').closest('tr')!;
    fireEvent.click(within(imp2Row2).getByRole('button', { name: 'Ignorar' }));
    await waitFor(() => {
      expect(screen.getByText('Item #4 atualizado com status Ignorado.')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Concluir importacao' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar conclusao' }));
    await waitFor(() => {
      expect(
        screen.getByText('Importacao concluida e precos validados gravados no historico.'),
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('link', { name: 'Ver comparacao desta importacao' }));
    await waitFor(() => {
      expect(screen.getByText('Importacao #2 - Fornecedor Teste 1')).toBeInTheDocument();
    });
    const comparisonTable = screen.getByRole('table');
    expect(within(comparisonTable).getByText('Aumentou')).toBeInTheDocument();
    expect(within(comparisonTable).getByText('+9,38%')).toBeInTheDocument();

    // Limpar filtros para consultar o Historico Geral com os dois registros
    fireEvent.click(screen.getByRole('button', { name: 'Limpar filtros' }));
    await waitFor(() => {
      const historyTable = screen.getByRole('table');
      expect(within(historyTable).getByText('Aumentou')).toBeInTheDocument();
      expect(within(historyTable).getByText('Novo')).toBeInTheDocument();
    });
  });
});
