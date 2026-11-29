import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Product, ProductInput } from '../api/products';
import { ProductsPage } from './ProductsPage';

const baseProduct: Product = {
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

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

type FetchHandler = (url: string, init?: RequestInit) => Response | Promise<Response>;

function stubFetch(handler: FetchHandler) {
  const mock = vi.fn(handler);
  vi.stubGlobal('fetch', mock);
  return mock;
}

function fillProductForm(values: Partial<Record<string, string>> = {}) {
  const defaults: Record<string, string> = {
    Codigo: 'P002',
    Nome: 'Acucar Refinado',
    Categoria: 'Mercearia',
    Unidade: 'KG',
    'Preco de compra': '4.5',
    'Preco de venda': '6.9',
    'Estoque atual': '20',
    'Estoque minimo': '5',
  };

  Object.entries({ ...defaults, ...values }).forEach(([label, value]) => {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  });
}

describe('ProductsPage', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('lista produtos com precos formatados e status textual', async () => {
    stubFetch(() => jsonResponse([baseProduct]));

    render(<ProductsPage />);

    expect(await screen.findByText('Cafe Torrado')).toBeInTheDocument();
    expect(screen.getByText('P001')).toBeInTheDocument();
    expect(screen.getByText(/10,00/)).toBeInTheDocument();
    expect(screen.getByText(/15,50/)).toBeInTheDocument();
    expect(screen.getByText('Ativo')).toBeInTheDocument();
  });

  it('exibe estado vazio quando nao ha produtos', async () => {
    stubFetch(() => jsonResponse([]));

    render(<ProductsPage />);

    expect(await screen.findByText('Nenhum produto cadastrado ainda.')).toBeInTheDocument();
  });

  it('cadastra produto e recarrega a listagem', async () => {
    let products: Product[] = [];
    const fetchMock = stubFetch((url, init) => {
      if (url.endsWith('/products') && init?.method === 'POST') {
        const body = JSON.parse(String(init.body)) as ProductInput;
        const created: Product = {
          ...baseProduct,
          ...body,
          id: 2,
          purchasePrice: body.purchasePrice.toFixed(2),
          salePrice: body.salePrice.toFixed(2),
        };
        products = [created];
        return jsonResponse(created, 201);
      }
      return jsonResponse(products);
    });

    render(<ProductsPage />);
    await screen.findByText('Nenhum produto cadastrado ainda.');

    fireEvent.click(screen.getByRole('button', { name: /Novo produto/i }));
    fillProductForm();
    fireEvent.submit(screen.getByRole('form', { name: 'Cadastro de produto' }));

    expect(await screen.findByText('Acucar Refinado')).toBeInTheDocument();

    const postCall = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST');
    expect(postCall).toBeDefined();
    expect(JSON.parse(String(postCall?.[1]?.body))).toMatchObject({
      code: 'P002',
      name: 'Acucar Refinado',
      purchasePrice: 4.5,
      salePrice: 6.9,
      currentStock: 20,
      minStock: 5,
      active: true,
    });
  });

  it('valida campos obrigatorios antes de enviar', async () => {
    const fetchMock = stubFetch(() => jsonResponse([]));

    render(<ProductsPage />);
    await screen.findByText('Nenhum produto cadastrado ainda.');

    fireEvent.click(screen.getByRole('button', { name: /Novo produto/i }));
    fireEvent.submit(screen.getByRole('form', { name: 'Cadastro de produto' }));

    expect(screen.getAllByText('Campo obrigatorio.')).toHaveLength(4);
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false);
  });

  it('edita um produto existente', async () => {
    let products: Product[] = [baseProduct];
    const fetchMock = stubFetch((url, init) => {
      if (url.endsWith('/products/1') && init?.method === 'PUT') {
        const body = JSON.parse(String(init.body)) as ProductInput;
        const updated: Product = {
          ...baseProduct,
          ...body,
          purchasePrice: body.purchasePrice.toFixed(2),
          salePrice: body.salePrice.toFixed(2),
        };
        products = [updated];
        return jsonResponse(updated);
      }
      return jsonResponse(products);
    });

    render(<ProductsPage />);
    await screen.findByText('Cafe Torrado');

    fireEvent.click(screen.getByRole('button', { name: 'Editar Cafe Torrado' }));
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Cafe Especial' } });
    fireEvent.submit(screen.getByRole('form', { name: 'Edicao do produto P001' }));

    expect(await screen.findByText('Cafe Especial')).toBeInTheDocument();

    const putCall = fetchMock.mock.calls.find(([, init]) => init?.method === 'PUT');
    expect(JSON.parse(String(putCall?.[1]?.body))).toMatchObject({ name: 'Cafe Especial' });
  });

  it('exclui produto somente apos confirmacao inline', async () => {
    let products: Product[] = [baseProduct];
    const fetchMock = stubFetch((url, init) => {
      if (url.endsWith('/products/1') && init?.method === 'DELETE') {
        products = [];
        return jsonResponse(null, 204);
      }
      return jsonResponse(products);
    });

    render(<ProductsPage />);
    await screen.findByText('Cafe Torrado');

    fireEvent.click(screen.getByRole('button', { name: 'Excluir Cafe Torrado' }));
    expect(screen.getByText('Excluir?')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));

    expect(await screen.findByText('Nenhum produto cadastrado ainda.')).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(true);
  });

  it('busca produtos por codigo ou nome', async () => {
    const fetchMock = stubFetch((url) =>
      url.includes('search=cafe') ? jsonResponse([baseProduct]) : jsonResponse([]),
    );

    render(<ProductsPage />);
    await screen.findByText('Nenhum produto cadastrado ainda.');

    fireEvent.change(screen.getByLabelText('Buscar por codigo ou nome'), {
      target: { value: 'cafe' },
    });
    fireEvent.submit(screen.getByRole('search'));

    expect(await screen.findByText('Cafe Torrado')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/products?search=cafe',
      expect.objectContaining({ headers: expect.any(Object) }),
    );
  });

  it('exibe mensagem de erro quando a API falha', async () => {
    stubFetch(() => jsonResponse({ message: 'Banco indisponivel.' }, 500));

    render(<ProductsPage />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Banco indisponivel.');
  });
});
