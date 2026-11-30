import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HistoryRow, ImportComparison } from '../api/comparisons';
import { ImportSummary } from '../api/imports';
import { Product } from '../api/products';
import { Supplier } from '../api/suppliers';
import { ComparisonsPage } from './ComparisonsPage';

const product: Product = {
  id: 1,
  code: 'P001',
  name: 'Cafe Torrado',
  category: 'Bebidas',
  unit: 'UN',
  purchasePrice: '10.00',
  salePrice: '15.50',
  currentStock: 10,
  minStock: 2,
  active: true,
  createdAt: '2026-11-28T12:00:00.000Z',
  updatedAt: '2026-11-28T12:00:00.000Z',
};

const supplier: Supplier = {
  id: 1,
  name: 'Distribuidora Central',
  document: null,
  active: true,
  createdAt: '2026-11-28T12:00:00.000Z',
  updatedAt: '2026-11-28T12:00:00.000Z',
};

const importSummary: ImportSummary = {
  id: 7,
  supplier: { id: 1, name: 'Distribuidora Central' },
  fileName: 'Fornecedor_1.pdf',
  status: 'CONCLUIDA',
  method: 'native',
  pageCount: 1,
  itemCount: 3,
  errorMessage: null,
  createdAt: '2026-11-29T12:00:00.000Z',
  updatedAt: '2026-11-29T12:00:00.000Z',
};

const comparisonPayload: ImportComparison = {
  importId: 7,
  supplier: { id: 1, name: 'Distribuidora Central' },
  fileName: 'Fornecedor_1.pdf',
  status: 'CONCLUIDA',
  summary: {
    total: 3,
    validated: 2,
    pending: 1,
    increased: 1,
    decreased: 0,
    unchanged: 0,
    newItems: 1,
  },
  rows: [
    {
      itemId: 11,
      product: { id: 1, code: 'P001', name: 'Cafe Torrado' },
      reference: 'REF1',
      description: 'Cafe Torrado',
      unit: 'UN',
      previousPrice: '10.00',
      currentPrice: '12.00',
      absoluteDifference: '2.00',
      percentageChange: '20.00',
      classification: 'AUMENTOU',
    },
    {
      itemId: 12,
      product: { id: 2, code: 'P002', name: 'Acucar' },
      reference: 'REF2',
      description: 'Acucar',
      unit: 'KG',
      previousPrice: null,
      currentPrice: '5.50',
      absoluteDifference: null,
      percentageChange: null,
      classification: 'NOVO',
    },
    {
      itemId: 13,
      product: null,
      reference: 'REF3',
      description: 'Item pendente',
      unit: 'UN',
      previousPrice: null,
      currentPrice: null,
      absoluteDifference: null,
      percentageChange: null,
      classification: 'PENDENTE',
    },
  ],
};

const historyPayload: HistoryRow[] = [
  {
    priceRecordId: 101,
    importId: 7,
    product: { id: 1, code: 'P001', name: 'Cafe Torrado' },
    supplier: { id: 1, name: 'Distribuidora Central' },
    unit: 'UN',
    price: '12.00',
    previousPrice: '10.00',
    absoluteDifference: '2.00',
    percentageChange: '20.00',
    classification: 'AUMENTOU',
    recordedAt: '2026-11-29T12:00:00.000Z',
  },
];

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

describe('ComparisonsPage', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('exibe comparacao de importacao com rotulos textuais e variacoes formatadas', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url.endsWith('/products')) {
          return Promise.resolve(jsonResponse([product]));
        }
        if (url.endsWith('/suppliers')) {
          return Promise.resolve(jsonResponse([supplier]));
        }
        if (url.endsWith('/imports')) {
          return Promise.resolve(jsonResponse([importSummary]));
        }
        if (url.endsWith('/comparisons/imports/7')) {
          return Promise.resolve(jsonResponse(comparisonPayload));
        }
        return Promise.resolve(jsonResponse([]));
      }),
    );

    render(
      <MemoryRouter initialEntries={['/comparacoes?importId=7']}>
        <ComparisonsPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Importacao #7 - Distribuidora Central')).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'P001 - Cafe Torrado' })).toBeInTheDocument();
    expect(screen.getByText('+20,00%')).toBeInTheDocument();
    expect(screen.getAllByText('Aumentou').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Novo')).toBeInTheDocument();
    expect(screen.getByText('Pendente')).toBeInTheDocument();
  });

  it('consulta historico com filtro de produto gerando URL /comparisons/history?productId=1', async () => {
    const fetchMock = vi.fn((url: string) => {
      if (url.endsWith('/products')) {
        return Promise.resolve(jsonResponse([product]));
      }
      if (url.endsWith('/suppliers')) {
        return Promise.resolve(jsonResponse([supplier]));
      }
      if (url.endsWith('/imports')) {
        return Promise.resolve(jsonResponse([importSummary]));
      }
      if (url.includes('/comparisons/history')) {
        return Promise.resolve(jsonResponse(historyPayload));
      }
      return Promise.resolve(jsonResponse([]));
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MemoryRouter initialEntries={['/comparacoes']}>
        <ComparisonsPage />
      </MemoryRouter>,
    );

    await screen.findByRole('cell', { name: 'P001 - Cafe Torrado' });

    fireEvent.change(screen.getByLabelText('Produto'), { target: { value: '1' } });
    fireEvent.submit(screen.getByRole('form', { name: 'Filtros de comparacao' }));

    await screen.findByText('+20,00%');

    const filteredCall = fetchMock.mock.calls.find(([url]) =>
      String(url).includes('/comparisons/history?productId=1'),
    );
    expect(filteredCall).toBeDefined();
  });
});
