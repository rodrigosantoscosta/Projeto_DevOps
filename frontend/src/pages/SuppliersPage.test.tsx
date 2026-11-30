import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Supplier, SupplierInput } from '../api/suppliers';
import { SuppliersPage } from './SuppliersPage';

const baseSupplier: Supplier = {
  id: 1,
  name: 'Distribuidora Central',
  document: '12.345.678/0001-90',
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

describe('SuppliersPage', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('lista fornecedores com documento e status', async () => {
    stubFetch(() => jsonResponse([baseSupplier]));

    render(<SuppliersPage />);

    expect(await screen.findByText('Distribuidora Central')).toBeInTheDocument();
    expect(screen.getByText('12.345.678/0001-90')).toBeInTheDocument();
    expect(screen.getByText('Ativo')).toBeInTheDocument();
  });

  it('exibe estado vazio quando nao ha fornecedores', async () => {
    stubFetch(() => jsonResponse([]));

    render(<SuppliersPage />);

    expect(await screen.findByText('Nenhum fornecedor cadastrado ainda.')).toBeInTheDocument();
  });

  it('cadastra fornecedor e recarrega a listagem', async () => {
    let suppliers: Supplier[] = [];
    const fetchMock = stubFetch((url, init) => {
      if (url.endsWith('/suppliers') && init?.method === 'POST') {
        const body = JSON.parse(String(init.body)) as SupplierInput;
        const created: Supplier = { ...baseSupplier, ...body, id: 2 };
        suppliers = [created];
        return jsonResponse(created, 201);
      }
      return jsonResponse(suppliers);
    });

    render(<SuppliersPage />);
    await screen.findByText('Nenhum fornecedor cadastrado ainda.');

    fireEvent.click(screen.getByRole('button', { name: /Novo fornecedor/i }));
    fireEvent.change(screen.getByLabelText('Nome'), {
      target: { value: 'Atacadao do Sul' },
    });
    fireEvent.change(screen.getByLabelText('Documento (opcional)'), {
      target: { value: '98.765.432/0001-10' },
    });
    fireEvent.submit(screen.getByRole('form', { name: 'Cadastro de fornecedor' }));

    expect(await screen.findByText('Atacadao do Sul')).toBeInTheDocument();

    const postCall = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST');
    expect(JSON.parse(String(postCall?.[1]?.body))).toMatchObject({
      name: 'Atacadao do Sul',
      document: '98.765.432/0001-10',
      active: true,
    });
  });

  it('valida nome obrigatorio antes de enviar', async () => {
    const fetchMock = stubFetch(() => jsonResponse([]));

    render(<SuppliersPage />);
    await screen.findByText('Nenhum fornecedor cadastrado ainda.');

    fireEvent.click(screen.getByRole('button', { name: /Novo fornecedor/i }));
    fireEvent.submit(screen.getByRole('form', { name: 'Cadastro de fornecedor' }));

    expect(screen.getByText('Campo obrigatorio.')).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false);
  });

  it('edita um fornecedor existente', async () => {
    let suppliers: Supplier[] = [baseSupplier];
    const fetchMock = stubFetch((url, init) => {
      if (url.endsWith('/suppliers/1') && init?.method === 'PUT') {
        const body = JSON.parse(String(init.body)) as SupplierInput;
        const updated: Supplier = { ...baseSupplier, ...body };
        suppliers = [updated];
        return jsonResponse(updated);
      }
      return jsonResponse(suppliers);
    });

    render(<SuppliersPage />);
    await screen.findByText('Distribuidora Central');

    fireEvent.click(screen.getByRole('button', { name: 'Editar Distribuidora Central' }));
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Central Atacado' } });
    fireEvent.submit(
      screen.getByRole('form', { name: 'Edicao do fornecedor Distribuidora Central' }),
    );

    expect(await screen.findByText('Central Atacado')).toBeInTheDocument();
    const putCall = fetchMock.mock.calls.find(([, init]) => init?.method === 'PUT');
    expect(JSON.parse(String(putCall?.[1]?.body))).toMatchObject({ name: 'Central Atacado' });
  });

  it('exclui fornecedor somente apos confirmacao inline', async () => {
    let suppliers: Supplier[] = [baseSupplier];
    const fetchMock = stubFetch((url, init) => {
      if (url.endsWith('/suppliers/1') && init?.method === 'DELETE') {
        suppliers = [];
        return jsonResponse(null, 204);
      }
      return jsonResponse(suppliers);
    });

    render(<SuppliersPage />);
    await screen.findByText('Distribuidora Central');

    fireEvent.click(screen.getByRole('button', { name: 'Excluir Distribuidora Central' }));
    expect(screen.getByText('Excluir?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));

    expect(await screen.findByText('Nenhum fornecedor cadastrado ainda.')).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(true);
  });

  it('busca fornecedores por nome', async () => {
    const fetchMock = stubFetch((url) =>
      url.includes('search=central') ? jsonResponse([baseSupplier]) : jsonResponse([]),
    );

    render(<SuppliersPage />);
    await screen.findByText('Nenhum fornecedor cadastrado ainda.');

    fireEvent.change(screen.getByLabelText('Buscar por nome ou documento'), {
      target: { value: 'central' },
    });
    fireEvent.submit(screen.getByRole('search'));

    expect(await screen.findByText('Distribuidora Central')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/suppliers?search=central',
      expect.objectContaining({ headers: expect.any(Object) }),
    );
  });
});
