import { useEffect, useRef, useState } from 'react';
import { NavLink, Route, Routes, useLocation } from 'react-router-dom';
import {
  ArrowLeftRight,
  Building2,
  Database,
  FileUp,
  LayoutDashboard,
  Menu,
  Package,
  X,
} from 'lucide-react';
import { API_BASE } from './api/client';
import { ComparisonsPage } from './pages/ComparisonsPage';
import { ImportReviewPage } from './pages/ImportReviewPage';
import { ImportsPage } from './pages/ImportsPage';
import { ProductsPage } from './pages/ProductsPage';
import { SuppliersPage } from './pages/SuppliersPage';

interface BackendHealth {
  status: 'ok' | 'degraded';
  service: string;
  database: 'up' | 'degraded';
  timestamp: string;
}

function HomePage() {
  const [health, setHealth] = useState<BackendHealth | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function loadTelemetry() {
      try {
        const response = await fetch(`${API_BASE}/health`, {
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const data = (await response.json()) as BackendHealth;
        setHealth(data);
        setErrorMessage(null);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        setErrorMessage('Telemetria da API indisponivel no momento.');
      }
    }

    void loadTelemetry();
    return () => controller.abort();
  }, []);

  return (
    <section aria-labelledby="home-title">
      <div className="page-header">
        <h1 id="home-title" className="page-title">
          Monitoramento de Precos, Estoque e Compras
        </h1>
        <p className="page-subtitle">
          Base estrutural do sistema conteinerizado para cadastro, importacao de PDFs e comparacao
          de cotacoes.
        </p>
      </div>

      <div className="card-grid">
        <article className="card">
          <h2 className="card-title">
            <Database size={18} strokeWidth={1.75} aria-hidden="true" />
            Saude dos Servicos
          </h2>
          {health ? (
            <ul className="telemetry-list">
              <li className="telemetry-row">
                <span>Backend API</span>
                <strong>{health.status}</strong>
              </li>
              <li className="telemetry-row">
                <span>PostgreSQL 16</span>
                <strong>{health.database}</strong>
              </li>
            </ul>
          ) : (
            <p className="card-text">
              {errorMessage ?? 'Consultando telemetria dos servicos em segundo plano.'}
            </p>
          )}
        </article>

        <article className="card">
          <h2 className="card-title">
            <Package size={18} strokeWidth={1.75} aria-hidden="true" />
            Epico 1 - Cadastros
          </h2>
          <p className="card-text">
            Gestao de produtos internos, fornecedores e associacao de apresentacoes comerciais.
          </p>
        </article>

        <article className="card">
          <h2 className="card-title">
            <FileUp size={18} strokeWidth={1.75} aria-hidden="true" />
            Epico 2 - Importacao PDF
          </h2>
          <p className="card-text">
            Envio de tabelas comerciais, extracao estruturada em CPU e conferencia humana.
          </p>
        </article>

        <article className="card">
          <h2 className="card-title">
            <ArrowLeftRight size={18} strokeWidth={1.75} aria-hidden="true" />
            Epico 3 - Comparacoes
          </h2>
          <p className="card-text">
            Historico rastreavel de precos validos e classificacao de variacoes entre cotacoes.
          </p>
        </article>
      </div>
    </section>
  );
}

function NotFoundPage() {
  return (
    <section>
      <div className="page-header">
        <h1 className="page-title">Pagina nao encontrada</h1>
        <p className="page-subtitle">
          O endereco solicitado nao corresponde a um modulo cadastrado.
        </p>
      </div>
      <div className="card">
        <p className="card-text">
          Use a navegacao superior para acessar Produtos, Fornecedores, Importacoes ou
          Comparacoes.
        </p>
      </div>
    </section>
  );
}

const navItems = [
  { to: '/', label: 'Visao Geral', icon: LayoutDashboard, end: true },
  { to: '/produtos', label: 'Produtos', icon: Package, end: false },
  { to: '/fornecedores', label: 'Fornecedores', icon: Building2, end: false },
  { to: '/importacoes', label: 'Importacoes', icon: FileUp, end: false },
  { to: '/comparacoes', label: 'Comparacoes', icon: ArrowLeftRight, end: false },
];

export function App() {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const navToggleRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!menuOpen) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        navToggleRef.current?.focus();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [menuOpen]);

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="topbar-bar">
            <div className="brand">
              <Package size={20} strokeWidth={1.75} aria-hidden="true" />
              <span>Projeto DevOps</span>
            </div>

            <button
              ref={navToggleRef}
              type="button"
              className="icon-button nav-toggle"
              aria-expanded={menuOpen}
              aria-controls="primary-nav"
              aria-label={menuOpen ? 'Fechar menu de navegacao' : 'Abrir menu de navegacao'}
              onClick={() => setMenuOpen((open) => !open)}
            >
              {menuOpen ? (
                <X size={20} strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Menu size={20} strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>
          </div>

          <nav
            id="primary-nav"
            className={menuOpen ? 'nav-links nav-links-open' : 'nav-links'}
            aria-label="Navegacao principal"
          >
            {navItems.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                onClick={() => setMenuOpen(false)}
                className={({ isActive }) =>
                  isActive ? 'nav-link nav-link-active' : 'nav-link'
                }
              >
                <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <main className="main-content">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/produtos" element={<ProductsPage />} />
          <Route path="/fornecedores" element={<SuppliersPage />} />
          <Route path="/importacoes" element={<ImportsPage />} />
          <Route path="/importacoes/:id" element={<ImportReviewPage />} />
          <Route path="/comparacoes" element={<ComparisonsPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>
    </div>
  );
}

export default App;
