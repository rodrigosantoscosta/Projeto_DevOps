import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ImportDetail, ImportItem } from '../api/imports';
import { Product } from '../api/products';
import { ImportReviewPage } from './ImportReviewPage';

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

const pendingItem: ImportItem = {
  id: 11,
  page: 1,
  rowIndex: 1,
  rawText: 'REF123 | Cafe Torrado | UN | 2 | 10.50',
  columns: ['REF123', 'Cafe Torrado', 'UN', '2', '10.50'],
  reference: 'REF123',
  description: 'Cafe Torrado',
  unit: 'UN',
  quantity: '2.000',
  price: '10.50',
  status: 'PENDENTE',
  notes: ['Item sem associacao automatica.'],
  product: null,
};

const baseDetail: ImportDetail = {
  id: 7,
  supplier: { id: 1, name: 'Distribuidora Central' },
  fileName: 'Fornecedor_1.pdf',
  status: 'EXTRAIDA',
  method: 'native',
  pageCount: 1,
  itemCount: 1,
  errorMessage: null,
  inconsistencies: ['Linha 4 sem preco numerico'],
  createdAt: '2026-11-29T12:00:00.000Z',
  updatedAt: '2026-11-29T12:00:00.000Z',
  items: [pendingItem],
};

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

function renderReviewPage() {
  return render(
    <MemoryRouter initialEntries={['/importacoes/7']}>
      <Routes>
        <Route path="/importacoes/:id" element={<ImportReviewPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('ImportReviewPage', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('sinaliza itens nao reconhecidos e permite associar e validar item via PATCH', async () => {
    const fetchMock = vi.fn((url: string, init?: RequestInit) => {
      if (url.endsWith('/products')) {
        return Promise.resolve(jsonResponse([product]));
      }
      if (url.endsWith('/imports/7/items/11') && init?.method === 'PATCH') {
        const body = JSON.parse(String(init.body)) as { productId?: number; price?: number };
        return Promise.resolve(
          jsonResponse({
            ...pendingItem,
            price: body.price?.toFixed(2) ?? pendingItem.price,
            status: 'VALIDADO',
            product: { id: 1, code: 'P001', name: 'Cafe Torrado' },
          }),
        );
      }
      return Promise.resolve(jsonResponse(baseDetail));
    });
    vi.stubGlobal('fetch', fetchMock);

    renderReviewPage();

    expect(await screen.findByText('Conferencia da Importacao #7')).toBeInTheDocument();
    expect(screen.getByText('Nao reconhecido')).toBeInTheDocument();
    expect(screen.getByText('Linha 4 sem preco numerico')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Produto do item 11'), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText('Preco do item 11'), { target: { value: '12.50' } });
    fireEvent.click(screen.getByRole('button', { name: 'Validar' }));

    expect(await screen.findByText('Validado')).toBeInTheDocument();

    const patchCall = fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH');
    expect(patchCall?.[0]).toMatch(/\/imports\/7\/items\/11$/);
    expect(JSON.parse(String(patchCall?.[1]?.body))).toMatchObject({
      productId: 1,
      price: 12.5,
      status: 'VALIDADO',
    });
  });

  it('conclui importacao via POST /complete apos confirmacao inline', async () => {
    const validatedDetail: ImportDetail = {
      ...baseDetail,
      status: 'EM_CONFERENCIA',
      items: [
        {
          ...pendingItem,
          status: 'VALIDADO',
          product: { id: 1, code: 'P001', name: 'Cafe Torrado' },
        },
      ],
    };

    const fetchMock = vi.fn((url: string, init?: RequestInit) => {
      if (url.endsWith('/products')) {
        return Promise.resolve(jsonResponse([product]));
      }
      if (url.endsWith('/imports/7/complete') && init?.method === 'POST') {
        return Promise.resolve(jsonResponse({ ...validatedDetail, status: 'CONCLUIDA' }));
      }
      return Promise.resolve(jsonResponse(validatedDetail));
    });
    vi.stubGlobal('fetch', fetchMock);

    renderReviewPage();

    await screen.findByText('Conferencia da Importacao #7');
    fireEvent.click(screen.getByRole('button', { name: 'Concluir importacao' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar conclusao' }));

    expect(await screen.findByText(/Importacao concluida/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver comparacao desta importacao' })).toHaveAttribute(
      'href',
      '/comparacoes?importId=7',
    );
  });

  it('exibe erro da API em alerta quando validacao ou conclusao falha', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init?: RequestInit) => {
        if (url.endsWith('/products')) {
          return Promise.resolve(jsonResponse([product]));
        }
        if (url.endsWith('/imports/7/items/11') && init?.method === 'PATCH') {
          return Promise.resolve(
            jsonResponse({ message: 'Importacao ja concluida; itens nao podem ser alterados.' }, 409),
          );
        }
        return Promise.resolve(jsonResponse(baseDetail));
      }),
    );

    renderReviewPage();
    await screen.findByText('Conferencia da Importacao #7');

    fireEvent.change(screen.getByLabelText('Produto do item 11'), { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Validar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Importacao ja concluida; itens nao podem ser alterados.',
    );
  });

  it('envia productId, quantity e price como null ao limpar vinculo e salvar', async () => {
    const linkedDetail: ImportDetail = {
      ...baseDetail,
      status: 'EM_CONFERENCIA',
      items: [
        {
          ...pendingItem,
          product: { id: 1, code: 'P001', name: 'Cafe Torrado' },
        },
      ],
    };

    const fetchMock = vi.fn((url: string, init?: RequestInit) => {
      if (url.endsWith('/products')) {
        return Promise.resolve(jsonResponse([product]));
      }
      if (url.endsWith('/imports/7/items/11') && init?.method === 'PATCH') {
        return Promise.resolve(
          jsonResponse({ ...pendingItem, product: null, quantity: null, price: null }),
        );
      }
      return Promise.resolve(jsonResponse(linkedDetail));
    });
    vi.stubGlobal('fetch', fetchMock);

    renderReviewPage();
    await screen.findByText('Conferencia da Importacao #7');

    fireEvent.change(screen.getByLabelText('Produto do item 11'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Quantidade do item 11'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Preco do item 11'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText('Nao reconhecido')).toBeInTheDocument();

    const patchCall = fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH');
    expect(JSON.parse(String(patchCall?.[1]?.body))).toMatchObject({
      productId: null,
      quantity: null,
      price: null,
    });
  });
});
