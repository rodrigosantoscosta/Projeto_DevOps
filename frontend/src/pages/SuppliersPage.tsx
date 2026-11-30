import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Check, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { Supplier, SupplierInput, suppliersApi } from '../api/suppliers';

interface FormValues {
  name: string;
  document: string;
  active: boolean;
}

const emptyFormValues: FormValues = {
  name: '',
  document: '',
  active: true,
};

type FormErrors = Partial<Record<keyof FormValues, string>>;

function buildInput(values: FormValues): { input: SupplierInput | null; errors: FormErrors } {
  const errors: FormErrors = {};

  if (!values.name.trim()) {
    errors.name = 'Campo obrigatorio.';
  }

  if (Object.keys(errors).length > 0) {
    return { input: null, errors };
  }

  return {
    input: {
      name: values.name.trim(),
      document: values.document.trim(),
      active: values.active,
    },
    errors,
  };
}

interface SupplierFormProps {
  supplier: Supplier | null;
  submitting: boolean;
  onSave: (input: SupplierInput) => Promise<boolean>;
  onCancel: () => void;
}

function SupplierForm({ supplier, submitting, onSave, onCancel }: SupplierFormProps) {
  const [values, setValues] = useState<FormValues>(
    supplier
      ? { name: supplier.name, document: supplier.document ?? '', active: supplier.active }
      : emptyFormValues,
  );
  const [errors, setErrors] = useState<FormErrors>({});

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { input, errors: validationErrors } = buildInput(values);
    setErrors(validationErrors);
    if (!input) {
      return;
    }
    await onSave(input);
  }

  return (
    <form
      className="card product-form"
      aria-label={supplier ? `Edicao do fornecedor ${supplier.name}` : 'Cadastro de fornecedor'}
      onSubmit={(event) => void handleSubmit(event)}
      noValidate
    >
      <div className="card-header">
        <h2 className="card-title">
          {supplier ? `Editar fornecedor ${supplier.name}` : 'Novo fornecedor'}
        </h2>
        <button type="button" className="icon-button" onClick={onCancel} aria-label="Fechar formulario">
          <X size={18} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>

      <div className="form-grid">
        <div className="field">
          <label htmlFor="supplier-name">Nome</label>
          <input
            id="supplier-name"
            value={values.name}
            placeholder="Ex.: Distribuidora Central"
            autoFocus={!supplier}
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? 'supplier-name-error' : undefined}
            onChange={(event) => setValues((current) => ({ ...current, name: event.target.value }))}
          />
          {errors.name ? (
            <span className="field-error" id="supplier-name-error">
              {errors.name}
            </span>
          ) : null}
        </div>

        <div className="field">
          <label htmlFor="supplier-document">Documento (opcional)</label>
          <input
            id="supplier-document"
            value={values.document}
            placeholder="Ex.: 12.345.678/0001-90"
            onChange={(event) =>
              setValues((current) => ({ ...current, document: event.target.value }))
            }
          />
        </div>

        <div className="field field-checkbox">
          <label htmlFor="supplier-active">
            <input
              id="supplier-active"
              type="checkbox"
              checked={values.active}
              onChange={(event) =>
                setValues((current) => ({ ...current, active: event.target.checked }))
              }
            />
            Fornecedor ativo
          </label>
        </div>
      </div>

      <div className="form-actions">
        <button type="button" className="button button-ghost" onClick={onCancel}>
          <X size={16} strokeWidth={1.75} aria-hidden="true" />
          Cancelar
        </button>
        <button type="submit" className="button button-primary" disabled={submitting}>
          <Check size={16} strokeWidth={1.75} aria-hidden="true" />
          {submitting ? 'Salvando...' : 'Salvar fornecedor'}
        </button>
      </div>
    </form>
  );
}

export function SuppliersPage() {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [saving, setSaving] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<Supplier | null>(null);

  const loadSuppliers = useCallback(async (term: string) => {
    setLoading(true);
    setError(null);
    try {
      setSuppliers(await suppliersApi.list(term));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao carregar fornecedores.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSuppliers('');
  }, [loadSuppliers]);

  function openCreateForm() {
    setEditing(null);
    setFormOpen(true);
  }

  function openEditForm(supplier: Supplier) {
    setEditing(supplier);
    setFormOpen(true);
    setPendingDelete(null);
  }

  function closeForm() {
    setFormOpen(false);
    setEditing(null);
  }

  async function handleSave(input: SupplierInput): Promise<boolean> {
    setSaving(true);
    setError(null);
    try {
      if (editing) {
        await suppliersApi.update(editing.id, input);
      } else {
        await suppliersApi.create(input);
      }
      closeForm();
      await loadSuppliers(activeSearch);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao salvar fornecedor.');
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(supplier: Supplier) {
    setError(null);
    try {
      await suppliersApi.remove(supplier.id);
      setPendingDelete(null);
      await loadSuppliers(activeSearch);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao excluir fornecedor.');
    }
  }

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const term = searchInput.trim();
    setActiveSearch(term);
    void loadSuppliers(term);
  }

  function clearSearch() {
    setSearchInput('');
    setActiveSearch('');
    void loadSuppliers('');
  }

  return (
    <section aria-labelledby="suppliers-title">
      <div className="page-header">
        <h1 id="suppliers-title" className="page-title">
          Fornecedores
        </h1>
        <p className="page-subtitle">Cadastro e consulta de fornecedores (HU03).</p>
      </div>

      {error ? (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      ) : null}

      <div className="toolbar">
        <form className="search-form" role="search" onSubmit={handleSearch}>
          <label className="sr-only" htmlFor="supplier-search">
            Buscar por nome ou documento
          </label>
          <input
            id="supplier-search"
            value={searchInput}
            placeholder="Buscar por nome ou documento"
            enterKeyHint="search"
            onChange={(event) => setSearchInput(event.target.value)}
          />
          <button type="submit" className="button button-secondary">
            <Search size={16} strokeWidth={1.75} aria-hidden="true" />
            Buscar
          </button>
          {activeSearch ? (
            <button type="button" className="button button-ghost" onClick={clearSearch}>
              <X size={16} strokeWidth={1.75} aria-hidden="true" />
              Limpar
            </button>
          ) : null}
        </form>

        <button type="button" className="button button-primary" onClick={openCreateForm}>
          <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
          Novo fornecedor
        </button>
      </div>

      {formOpen ? (
        <SupplierForm
          key={editing ? `edit-${editing.id}` : 'new'}
          supplier={editing}
          submitting={saving}
          onSave={handleSave}
          onCancel={closeForm}
        />
      ) : null}

      {loading ? (
        <p className="status-message" role="status">
          Carregando fornecedores...
        </p>
      ) : suppliers.length === 0 ? (
        <p className="empty-state">
          {activeSearch
            ? `Nenhum fornecedor encontrado para "${activeSearch}".`
            : 'Nenhum fornecedor cadastrado ainda.'}
        </p>
      ) : (
        <div className="table-wrapper table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Nome</th>
                <th scope="col">Documento</th>
                <th scope="col">Status</th>
                <th scope="col">Acoes</th>
              </tr>
            </thead>
            <tbody>
              {suppliers.map((supplier) => (
                <tr key={supplier.id}>
                  <td data-label="Nome">{supplier.name}</td>
                  <td data-label="Documento">{supplier.document ?? '-'}</td>
                  <td data-label="Status">
                    <span className={supplier.active ? 'badge badge-success' : 'badge badge-muted'}>
                      {supplier.active ? 'Ativo' : 'Inativo'}
                    </span>
                  </td>
                  <td data-label="Acoes" className="cell-actions">
                    {pendingDelete?.id === supplier.id ? (
                      <div className="confirm-actions">
                        <span>Excluir?</span>
                        <button
                          type="button"
                          className="button button-danger button-small"
                          onClick={() => void handleDelete(supplier)}
                        >
                          <Check size={14} aria-hidden="true" />
                          Confirmar
                        </button>
                        <button
                          type="button"
                          className="button button-ghost button-small"
                          onClick={() => setPendingDelete(null)}
                        >
                          <X size={14} aria-hidden="true" />
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <div className="row-actions">
                        <button
                          type="button"
                          className="icon-button"
                          aria-label={`Editar ${supplier.name}`}
                          onClick={() => openEditForm(supplier)}
                        >
                          <Pencil size={16} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="icon-button icon-button-danger"
                          aria-label={`Excluir ${supplier.name}`}
                          onClick={() => setPendingDelete(supplier)}
                        >
                          <Trash2 size={16} aria-hidden="true" />
                        </button>
                      </div>
                    )}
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
