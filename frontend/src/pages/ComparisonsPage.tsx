import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  Clock,
  ExternalLink,
  Filter,
  Minus,
  RotateCcw,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  comparisonsApi,
  HistoryRow,
  ImportComparison,
  PriceClassification,
} from '../api/comparisons';
import { ImportSummary, importsApi } from '../api/imports';
import { Product, productsApi } from '../api/products';
import { Supplier, suppliersApi } from '../api/suppliers';

const currencyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

const dateFormatter = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'short',
});

function formatMoney(value: string | null): string {
  if (value === null) {
    return '-';
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? currencyFormatter.format(parsed) : value;
}

function formatPercent(value: string | null): string {
  if (value === null) {
    return '-';
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return value;
  }
  const formatted = parsed.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${parsed > 0 ? '+' : ''}${formatted}%`;
}

const classificationLabels: Record<PriceClassification, string> = {
  AUMENTOU: 'Aumentou',
  DIMINUIU: 'Diminuiu',
  SEM_ALTERACAO: 'Sem alteracao',
  NOVO: 'Novo',
  PENDENTE: 'Pendente',
};

const classificationClasses: Record<PriceClassification, string> = {
  AUMENTOU: 'badge badge-danger',
  DIMINUIU: 'badge badge-success',
  SEM_ALTERACAO: 'badge badge-muted',
  NOVO: 'badge badge-info',
  PENDENTE: 'badge badge-warning',
};

function ClassificationBadge({ classification }: { classification: PriceClassification }) {
  const label = classificationLabels[classification];
  const className = classificationClasses[classification];

  return (
    <span className={className}>
      {classification === 'AUMENTOU' ? <ArrowUp size={12} aria-hidden="true" /> : null}
      {classification === 'DIMINUIU' ? <ArrowDown size={12} aria-hidden="true" /> : null}
      {classification === 'SEM_ALTERACAO' ? <Minus size={12} aria-hidden="true" /> : null}
      {classification === 'NOVO' ? <Sparkles size={12} aria-hidden="true" /> : null}
      {classification === 'PENDENTE' ? <Clock size={12} aria-hidden="true" /> : null}
      {label}
    </span>
  );
}

export function ComparisonsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialImportId = searchParams.get('importId') ?? '';

  const [products, setProducts] = useState<Product[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [imports, setImports] = useState<ImportSummary[]>([]);

  const [selectedImportId, setSelectedImportId] = useState(initialImportId);
  const [selectedProductId, setSelectedProductId] = useState('');
  const [selectedSupplierId, setSelectedSupplierId] = useState('');

  const [comparison, setComparison] = useState<ImportComparison | null>(null);
  const [historyRows, setHistoryRows] = useState<HistoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadResults = useCallback(
    async (filters: { importId: string; productId: string; supplierId: string }) => {
      setLoading(true);
      setError(null);
      try {
        if (filters.importId) {
          const parsedImportId = Number(filters.importId);
          if (!Number.isInteger(parsedImportId) || parsedImportId <= 0) {
            throw new Error('Importacao selecionada invalida.');
          }
          const data = await comparisonsApi.forImport(parsedImportId);
          setComparison(data);
          setHistoryRows([]);
        } else {
          const data = await comparisonsApi.history({
            productId: filters.productId ? Number(filters.productId) : undefined,
            supplierId: filters.supplierId ? Number(filters.supplierId) : undefined,
          });
          setHistoryRows(data);
          setComparison(null);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Falha ao carregar comparacoes.');
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    let active = true;

    async function loadOptionsAndInitialData() {
      try {
        const [productsData, suppliersData, importsData] = await Promise.all([
          productsApi.list(),
          suppliersApi.list(),
          importsApi.list(),
        ]);
        if (!active) {
          return;
        }
        setProducts(productsData);
        setSuppliers(suppliersData);
        setImports(importsData);
      } catch (err) {
        if (!active) {
          return;
        }
        setError(err instanceof Error ? err.message : 'Falha ao carregar filtros.');
      }
    }

    void loadOptionsAndInitialData();
    void loadResults({ importId: initialImportId, productId: '', supplierId: '' });

    return () => {
      active = false;
    };
  }, [initialImportId, loadResults]);

  function handleFilterSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (selectedImportId) {
      setSearchParams({ importId: selectedImportId });
    } else {
      setSearchParams({});
    }
    void loadResults({
      importId: selectedImportId,
      productId: selectedProductId,
      supplierId: selectedSupplierId,
    });
  }

  function handleResetFilters() {
    setSelectedImportId('');
    setSelectedProductId('');
    setSelectedSupplierId('');
    setSearchParams({});
    void loadResults({ importId: '', productId: '', supplierId: '' });
  }

  return (
    <section aria-labelledby="comparisons-title">
      <div className="page-header">
        <h1 id="comparisons-title" className="page-title">
          Historico e Comparacoes
        </h1>
        <p className="page-subtitle">
          Acompanhe a evolucao dos precos por produto, fornecedor e importacao com classificacao
          de variacoes (HU10 a HU13).
        </p>
      </div>

      {error ? (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      ) : null}

      <form
        className="card filter-form"
        aria-label="Filtros de comparacao"
        onSubmit={handleFilterSubmit}
      >
        <h2 className="card-title">
          <Filter size={18} strokeWidth={1.75} aria-hidden="true" />
          Filtros de consulta
        </h2>

        <div className="form-grid">
          <div className="field">
            <label htmlFor="filter-import">Importacao</label>
            <select
              id="filter-import"
              value={selectedImportId}
              onChange={(event) => setSelectedImportId(event.target.value)}
            >
              <option value="">Historico geral (todas)</option>
              {imports.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  #{entry.id} - {entry.supplier.name} ({entry.fileName})
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="filter-product">Produto</label>
            <select
              id="filter-product"
              value={selectedProductId}
              onChange={(event) => setSelectedProductId(event.target.value)}
              disabled={Boolean(selectedImportId)}
            >
              <option value="">Todos os produtos</option>
              {products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.code} - {product.name}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="filter-supplier">Fornecedor</label>
            <select
              id="filter-supplier"
              value={selectedSupplierId}
              onChange={(event) => setSelectedSupplierId(event.target.value)}
              disabled={Boolean(selectedImportId)}
            >
              <option value="">Todos os fornecedores</option>
              {suppliers.map((supplier) => (
                <option key={supplier.id} value={supplier.id}>
                  {supplier.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="form-actions">
          <button type="button" className="button button-ghost" onClick={handleResetFilters}>
            <RotateCcw size={16} strokeWidth={1.75} aria-hidden="true" />
            Limpar filtros
          </button>
          <button type="submit" className="button button-primary">
            <Search size={16} strokeWidth={1.75} aria-hidden="true" />
            Consultar
          </button>
        </div>
      </form>

      {loading ? (
        <p className="status-message" role="status">
          Carregando resultados da comparacao...
        </p>
      ) : comparison ? (
        <>
          <div className="card filter-form">
            <div className="card-header">
              <div>
                <h2 className="card-title">
                  Importacao #{comparison.importId} - {comparison.supplier.name}
                </h2>
                <p className="card-text">Arquivo: {comparison.fileName}</p>
              </div>
              <Link
                className="button button-secondary button-small"
                to={`/importacoes/${comparison.importId}`}
              >
                <ExternalLink size={14} aria-hidden="true" />
                Abrir conferencia
              </Link>
            </div>
          </div>

          <div className="summary-grid" aria-label="Resumo da comparacao">
            <div className="summary-card">
              <span className="summary-label">Total</span>
              <span className="summary-value">{comparison.summary.total}</span>
            </div>
            <div className="summary-card">
              <span className="summary-label">Validados</span>
              <span className="summary-value">{comparison.summary.validated}</span>
            </div>
            <div className="summary-card">
              <span className="summary-label">Pendentes</span>
              <span className="summary-value">{comparison.summary.pending}</span>
            </div>
            <div className="summary-card">
              <span className="summary-label">Aumentou</span>
              <span className="summary-value">{comparison.summary.increased}</span>
            </div>
            <div className="summary-card">
              <span className="summary-label">Diminuiu</span>
              <span className="summary-value">{comparison.summary.decreased}</span>
            </div>
            <div className="summary-card">
              <span className="summary-label">Sem alteracao</span>
              <span className="summary-value">{comparison.summary.unchanged}</span>
            </div>
            <div className="summary-card">
              <span className="summary-label">Novos</span>
              <span className="summary-value">{comparison.summary.newItems}</span>
            </div>
          </div>

          {comparison.rows.length === 0 ? (
            <p className="empty-state">Nenhum item disponivel para comparacao nesta importacao.</p>
          ) : (
            <div className="table-wrapper table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Produto / Item</th>
                    <th scope="col">Unidade</th>
                    <th scope="col" className="numeric">
                      Preco anterior
                    </th>
                    <th scope="col" className="numeric">
                      Preco atual
                    </th>
                    <th scope="col" className="numeric">
                      Diferenca
                    </th>
                    <th scope="col" className="numeric">
                      Variacao %
                    </th>
                    <th scope="col">Classificacao</th>
                  </tr>
                </thead>
                <tbody>
                  {comparison.rows.map((row) => (
                    <tr key={row.itemId}>
                      <td data-label="Produto / Item">
                        {row.product
                          ? `${row.product.code} - ${row.product.name}`
                          : row.description ?? row.reference ?? `Item #${row.itemId}`}
                      </td>
                      <td data-label="Unidade">{row.unit ?? '-'}</td>
                      <td data-label="Preco anterior" className="numeric">
                        {formatMoney(row.previousPrice)}
                      </td>
                      <td data-label="Preco atual" className="numeric">
                        {formatMoney(row.currentPrice)}
                      </td>
                      <td data-label="Diferenca" className="numeric">
                        {formatMoney(row.absoluteDifference)}
                      </td>
                      <td data-label="Variacao %" className="numeric">
                        {formatPercent(row.percentageChange)}
                      </td>
                      <td data-label="Classificacao">
                        <ClassificationBadge classification={row.classification} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : historyRows.length === 0 ? (
        <p className="empty-state">
          Nenhum registro de preco historico encontrado para os filtros aplicados.
        </p>
      ) : (
        <div className="table-wrapper table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Data</th>
                <th scope="col">Importacao</th>
                <th scope="col">Produto</th>
                <th scope="col">Fornecedor</th>
                <th scope="col">Unidade</th>
                <th scope="col" className="numeric">
                  Preco anterior
                </th>
                <th scope="col" className="numeric">
                  Preco atual
                </th>
                <th scope="col" className="numeric">
                  Diferenca
                </th>
                <th scope="col" className="numeric">
                  Variacao %
                </th>
                <th scope="col">Classificacao</th>
              </tr>
            </thead>
            <tbody>
              {historyRows.map((row) => (
                <tr key={row.priceRecordId}>
                  <td data-label="Data">{dateFormatter.format(new Date(row.recordedAt))}</td>
                  <td data-label="Importacao">
                    <Link className="table-link" to={`/comparacoes?importId=${row.importId}`}>
                      #{row.importId}
                    </Link>
                  </td>
                  <td data-label="Produto">
                    {row.product.code} - {row.product.name}
                  </td>
                  <td data-label="Fornecedor">{row.supplier.name}</td>
                  <td data-label="Unidade">{row.unit}</td>
                  <td data-label="Preco anterior" className="numeric">
                    {formatMoney(row.previousPrice)}
                  </td>
                  <td data-label="Preco atual" className="numeric">
                    {formatMoney(row.price)}
                  </td>
                  <td data-label="Diferenca" className="numeric">
                    {formatMoney(row.absoluteDifference)}
                  </td>
                  <td data-label="Variacao %" className="numeric">
                    {formatPercent(row.percentageChange)}
                  </td>
                  <td data-label="Classificacao">
                    <ClassificationBadge classification={row.classification} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
