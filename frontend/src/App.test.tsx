import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';

describe('App', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('renderiza a visao geral e os links de navegacao principais', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          status: 'ok',
          service: 'backend',
          database: 'up',
          timestamp: '2026-11-28T18:00:00.000Z',
        }),
      }),
    );

    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole('heading', { name: /Monitoramento de Precos, Estoque e Compras/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Produtos/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Fornecedores/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Importacoes/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Comparacoes/i })).toBeInTheDocument();
    expect(await screen.findByText('PostgreSQL 16')).toBeInTheDocument();
  });

  it('exibe mensagem contextual quando a telemetria falha', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network error')));

    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>,
    );

    expect(
      await screen.findByText('Telemetria da API indisponivel no momento.'),
    ).toBeInTheDocument();
  });

  it('navega para as rotas dos modulos do MVP e fallback de rota desconhecida', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => [],
      }),
    );

    render(
      <MemoryRouter initialEntries={['/importacoes']}>
        <App />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('heading', { name: /Importacoes de PDF/i })).toBeInTheDocument();
    expect(await screen.findByText('Nenhuma importacao registrada ainda.')).toBeInTheDocument();

    cleanup();

    render(
      <MemoryRouter initialEntries={['/rota-inexistente']}>
        <App />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: /Pagina nao encontrada/i })).toBeInTheDocument();
  });

  it('alterna e fecha o menu de navegacao mobile por clique, navegacao e Escape', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => [],
      }),
    );

    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>,
    );

    const toggleButton = screen.getByRole('button', { name: /Abrir menu de navegacao/i });
    const nav = screen.getByRole('navigation', { name: /Navegacao principal/i });

    expect(toggleButton).toHaveAttribute('aria-expanded', 'false');
    expect(nav).not.toHaveClass('nav-links-open');

    fireEvent.click(toggleButton);
    expect(toggleButton).toHaveAttribute('aria-expanded', 'true');
    expect(toggleButton).toHaveAttribute('aria-label', 'Fechar menu de navegacao');
    expect(nav).toHaveClass('nav-links-open');

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(toggleButton).toHaveAttribute('aria-expanded', 'false');
    expect(nav).not.toHaveClass('nav-links-open');

    fireEvent.click(toggleButton);
    expect(toggleButton).toHaveAttribute('aria-expanded', 'true');

    fireEvent.click(screen.getByRole('link', { name: /Produtos/i }));
    expect(toggleButton).toHaveAttribute('aria-expanded', 'false');
    expect(nav).not.toHaveClass('nav-links-open');
    expect(await screen.findByRole('heading', { name: /^Produtos$/i })).toBeInTheDocument();
  });
});
