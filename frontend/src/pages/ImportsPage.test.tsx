import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ImportSummary } from '../api/imports';
import { Supplier } from '../api/suppliers';
import { ImportsPage } from './ImportsPage';

const supplier: Supplier = {
  id: 1,
  name: 'Distribuidora Central',
  document: '12.345.678/0001-90',
  active: true,
  createdAt: '2026-11-28T12:00:00.000Z',
  updatedAt: '2026-11-28T12:00:00.000Z',
};

const baseImport: ImportSummary = {
  id: 7,
  supplier: { id: 1, name: 'Distribuidora Central' },
  fileName: 'Fornecedor_1.pdf',
  status: 'EXTRAIDA',
  method: 'native',
  pageCount: 2,
  itemCount: 5,
  errorMessage: null,
  createdAt: '2026-11-29T12:00:00.000Z',
  updatedAt: '2026-11-29T12:00:00.000Z',
};

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

describe('ImportsPage', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('lista importacoes existentes com status e link de conferencia', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url.endsWith('/suppliers')) {
          return Promise.resolve(jsonResponse([supplier]));
        }
        return Promise.resolve(jsonResponse([baseImport]));
      }),
    );

    render(
      <MemoryRouter>
        <ImportsPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Fornecedor_1.pdf')).toBeInTheDocument();
    expect(screen.getByText('Extraida')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Conferir' })).toHaveAttribute('href', '/importacoes/7');
  });

  it('envia arquivo PDF via multipart POST para /imports e recarrega a lista', async () => {
    let imports: ImportSummary[] = [];
    const fetchMock = vi.fn((url: string, init?: RequestInit) => {
      if (url.endsWith('/suppliers')) {
        return Promise.resolve(jsonResponse([supplier]));
      }
      if (url.endsWith('/imports') && init?.method === 'POST') {
        imports = [baseImport];
        return Promise.resolve(
          jsonResponse({ ...baseImport, inconsistencies: [], items: [] }, 201),
        );
      }
      return Promise.resolve(jsonResponse(imports));
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MemoryRouter>
        <ImportsPage />
      </MemoryRouter>,
    );

    await screen.findByText('Nenhuma importacao registrada ainda.');

    fireEvent.change(screen.getByLabelText('Fornecedor'), { target: { value: '1' } });
    const file = new File(['%PDF-1.4\nconteudo'], 'cotacao.pdf', { type: 'application/pdf' });
    fireEvent.change(screen.getByLabelText('Arquivo PDF (ate 15 MB)'), {
      target: { files: [file] },
    });

    fireEvent.submit(screen.getByRole('form', { name: 'Envio de PDF' }));

    expect(await screen.findByText(/Importacao #7 registrada/i)).toBeInTheDocument();
    expect(await screen.findByText('Fornecedor_1.pdf')).toBeInTheDocument();

    const postCall = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST');
    expect(postCall?.[0]).toMatch(/\/imports$/);
    expect(postCall?.[1]?.body).toBeInstanceOf(FormData);
    const sentBody = postCall?.[1]?.body as FormData;
    expect(sentBody.get('supplierId')).toBe('1');
    expect(sentBody.get('file')).toBe(file);
  });

  it('exibe erro da API em alerta quando ocorre duplicidade (409)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init?: RequestInit) => {
        if (url.endsWith('/suppliers')) {
          return Promise.resolve(jsonResponse([supplier]));
        }
        if (url.endsWith('/imports') && init?.method === 'POST') {
          return Promise.resolve(
            jsonResponse(
              { message: 'Arquivo ja importado para este fornecedor na importacao #3.' },
              409,
            ),
          );
        }
        return Promise.resolve(jsonResponse([]));
      }),
    );

    render(
      <MemoryRouter>
        <ImportsPage />
      </MemoryRouter>,
    );

    await screen.findByText('Nenhuma importacao registrada ainda.');

    fireEvent.change(screen.getByLabelText('Fornecedor'), { target: { value: '1' } });
    const file = new File(['%PDF-1.4'], 'Fornecedor_1.pdf', { type: 'application/pdf' });
    fireEvent.change(screen.getByLabelText('Arquivo PDF (ate 15 MB)'), {
      target: { files: [file] },
    });
    fireEvent.submit(screen.getByRole('form', { name: 'Envio de PDF' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Arquivo ja importado para este fornecedor na importacao #3.',
    );
  });
});
