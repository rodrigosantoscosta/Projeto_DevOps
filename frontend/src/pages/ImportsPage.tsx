import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardCheck, FileUp, Upload } from 'lucide-react';
import { ImportStatus, ImportSummary, importsApi } from '../api/imports';
import { Supplier, suppliersApi } from '../api/suppliers';

const statusLabels: Record<ImportStatus, string> = {
  EXTRAIDA: 'Extraida',
  EM_CONFERENCIA: 'Em conferencia',
  CONCLUIDA: 'Concluida',
  FALHA: 'Falha',
  DUPLICADA: 'Duplicada',
};

const statusClasses: Record<ImportStatus, string> = {
  EXTRAIDA: 'badge badge-info',
  EM_CONFERENCIA: 'badge badge-warning',
  CONCLUIDA: 'badge badge-success',
  FALHA: 'badge badge-danger',
  DUPLICADA: 'badge badge-muted',
};

const dateFormatter = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'short',
});

export function ImportsPage() {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [imports, setImports] = useState<ImportSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [supplierId, setSupplierId] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [suppliersData, importsData] = await Promise.all([
        suppliersApi.list(),
        importsApi.list(),
      ]);
      setSuppliers(suppliersData);
      setImports(importsData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao carregar importacoes.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    if (!supplierId) {
      setError('Selecione o fornecedor antes de enviar o PDF.');
      return;
    }
    if (!file) {
      setError('Selecione um arquivo PDF.');
      return;
    }

    setUploading(true);
    try {
      const created = await importsApi.upload(Number(supplierId), file);
      setNotice(`Importacao #${created.id} registrada com ${created.itemCount} item(ns).`);
      setFile(null);
      const input = document.getElementById('import-file') as HTMLInputElement | null;
      if (input) {
        input.value = '';
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao enviar o PDF.');
      void importsApi.list().then(setImports).catch(() => undefined);
    } finally {
      setUploading(false);
    }
  }

  return (
    <section aria-labelledby="imports-title">
      <div className="page-header">
        <h1 id="imports-title" className="page-title">
          Importacoes de PDF
        </h1>
        <p className="page-subtitle">
          Envio de arquivos PDF, extracao automatica e conferencia humana (HU05 a HU09).
        </p>
      </div>

      {error ? (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      ) : null}
      {notice ? (
        <div className="alert alert-success" role="status">
          {notice}
        </div>
      ) : null}

      <form className="card import-form" aria-label="Envio de PDF" onSubmit={handleUpload} noValidate>
        <h2 className="card-title">
          <FileUp size={18} strokeWidth={1.75} aria-hidden="true" />
          Enviar PDF de fornecedor
        </h2>

        <div className="form-grid">
          <div className="field">
            <label htmlFor="import-supplier">Fornecedor</label>
            <select
              id="import-supplier"
              value={supplierId}
              onChange={(event) => setSupplierId(event.target.value)}
            >
              <option value="">Selecione...</option>
              {suppliers.map((supplier) => (
                <option key={supplier.id} value={supplier.id}>
                  {supplier.name}
                </option>
              ))}
            </select>
            {suppliers.length === 0 && !loading ? (
              <span className="field-hint">
                Cadastre um fornecedor em <Link to="/fornecedores">Fornecedores</Link>.
              </span>
            ) : null}
          </div>

          <div className="field">
            <label htmlFor="import-file">Arquivo PDF (ate 15 MB)</label>
            <input
              id="import-file"
              type="file"
              accept="application/pdf,.pdf"
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            />
          </div>
        </div>

        <div className="form-actions">
          <button type="submit" className="button button-primary" disabled={uploading}>
            <Upload size={16} strokeWidth={1.75} aria-hidden="true" />
            {uploading ? 'Enviando e extraindo...' : 'Enviar PDF'}
          </button>
        </div>
      </form>

      {loading ? (
        <p className="status-message" role="status">
          Carregando importacoes...
        </p>
      ) : imports.length === 0 ? (
        <p className="empty-state">Nenhuma importacao registrada ainda.</p>
      ) : (
        <div className="table-wrapper table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">Fornecedor</th>
                <th scope="col">Arquivo</th>
                <th scope="col">Status</th>
                <th scope="col" className="numeric">
                  Itens
                </th>
                <th scope="col">Metodo</th>
                <th scope="col">Data</th>
                <th scope="col">Acoes</th>
              </tr>
            </thead>
            <tbody>
              {imports.map((record) => (
                <tr key={record.id}>
                  <td data-label="#">{record.id}</td>
                  <td data-label="Fornecedor">{record.supplier.name}</td>
                  <td data-label="Arquivo">{record.fileName}</td>
                  <td data-label="Status">
                    <span className={statusClasses[record.status]}>
                      {statusLabels[record.status]}
                    </span>
                  </td>
                  <td data-label="Itens" className="numeric">
                    {record.itemCount}
                  </td>
                  <td data-label="Metodo">{record.method ?? '-'}</td>
                  <td data-label="Data">{dateFormatter.format(new Date(record.createdAt))}</td>
                  <td data-label="Acoes" className="cell-actions">
                    <Link className="button button-secondary button-small" to={`/importacoes/${record.id}`}>
                      <ClipboardCheck size={14} aria-hidden="true" />
                      Conferir
                    </Link>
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
