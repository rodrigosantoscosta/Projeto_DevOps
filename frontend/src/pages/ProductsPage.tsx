import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Check, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { Product, ProductInput, productsApi } from '../api/products';

const currencyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

interface FormValues {
  code: string;
  name: string;
  category: string;
  unit: string;
  purchasePrice: string;
  salePrice: string;
  currentStock: string;
  minStock: string;
  active: boolean;
}

const emptyFormValues: FormValues = {
  code: '',
  name: '',
  category: '',
  unit: '',
  purchasePrice: '',
  salePrice: '',
  currentStock: '0',
  minStock: '0',
  active: true,
};

function toFormValues(product: Product): FormValues {
  return {
    code: product.code,
    name: product.name,
    category: product.category,
    unit: product.unit,
    purchasePrice: product.purchasePrice,
    salePrice: product.salePrice,
    currentStock: String(product.currentStock),
    minStock: String(product.minStock),
    active: product.active,
  };
}

type FormErrors = Partial<Record<keyof FormValues, string>>;

function buildInput(values: FormValues): { input: ProductInput | null; errors: FormErrors } {
  const errors: FormErrors = {};

  (['code', 'name', 'category', 'unit'] as const).forEach((field) => {
    if (!values[field].trim()) {
      errors[field] = 'Campo obrigatorio.';
    }
  });

  const parsePrice = (field: 'purchasePrice' | 'salePrice'): number => {
    const raw = values[field].replace(',', '.').trim();
    const parsed = Number(raw);
    if (!raw || !Number.isFinite(parsed) || parsed < 0) {
      errors[field] = 'Informe um valor maior ou igual a zero.';
      return 0;
    }
    return parsed;
  };

  const parseStock = (field: 'currentStock' | 'minStock'): number => {
    const parsed = Number(values[field]);
    if (!Number.isInteger(parsed) || parsed < 0) {
      errors[field] = 'Informe um numero inteiro maior ou igual a zero.';
      return 0;
    }
    return parsed;
  };

  const purchasePrice = parsePrice('purchasePrice');
  const salePrice = parsePrice('salePrice');
  const currentStock = parseStock('currentStock');
  const minStock = parseStock('minStock');

  if (Object.keys(errors).length > 0) {
    return { input: null, errors };
  }

  return {
    input: {
      code: values.code.trim(),
      name: values.name.trim(),
      category: values.category.trim(),
      unit: values.unit.trim(),
      purchasePrice,
      salePrice,
      currentStock,
      minStock,
      active: values.active,
    },
    errors,
  };
}

interface ProductFormProps {
  product: Product | null;
  submitting: boolean;
  onSave: (input: ProductInput) => Promise<boolean>;
  onCancel: () => void;
}

function ProductForm({ product, submitting, onSave, onCancel }: ProductFormProps) {
  const [values, setValues] = useState<FormValues>(product ? toFormValues(product) : emptyFormValues);
  const [errors, setErrors] = useState<FormErrors>({});

  function updateField<K extends keyof FormValues>(field: K, value: FormValues[K]) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { input, errors: validationErrors } = buildInput(values);
    setErrors(validationErrors);
    if (!input) {
      return;
    }
    await onSave(input);
  }

  const textFields: Array<{
    field: 'code' | 'name' | 'category' | 'unit';
    label: string;
    placeholder: string;
    autoFocus?: boolean;
  }> = [
    { field: 'code', label: 'Codigo', placeholder: 'Ex.: P001', autoFocus: !product },
    { field: 'name', label: 'Nome', placeholder: 'Ex.: Cafe Torrado 500g' },
    { field: 'category', label: 'Categoria', placeholder: 'Ex.: Bebidas' },
    { field: 'unit', label: 'Unidade', placeholder: 'Ex.: UN, KG, CX' },
  ];

  return (
    <form
      className="card product-form"
      aria-label={product ? `Edicao do produto ${product.code}` : 'Cadastro de produto'}
      onSubmit={(event) => void handleSubmit(event)}
      noValidate
    >
      <div className="card-header">
        <h2 className="card-title">{product ? `Editar produto ${product.code}` : 'Novo produto'}</h2>
        <button type="button" className="icon-button" onClick={onCancel} aria-label="Fechar formulario">
          <X size={18} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>

      <div className="form-grid">
        {textFields.map(({ field, label, placeholder, autoFocus }) => (
          <div className="field" key={field}>
            <label htmlFor={`product-${field}`}>{label}</label>
            <input
              id={`product-${field}`}
              value={values[field]}
              placeholder={placeholder}
              autoFocus={autoFocus}
              aria-invalid={Boolean(errors[field])}
              aria-describedby={errors[field] ? `product-${field}-error` : undefined}
              onChange={(event) => updateField(field, event.target.value)}
            />
            {errors[field] ? (
              <span className="field-error" id={`product-${field}-error`}>
                {errors[field]}
              </span>
            ) : null}
          </div>
        ))}

        <div className="field">
          <label htmlFor="product-purchasePrice">Preco de compra</label>
          <input
            id="product-purchasePrice"
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            value={values.purchasePrice}
            aria-invalid={Boolean(errors.purchasePrice)}
            aria-describedby={errors.purchasePrice ? 'product-purchasePrice-error' : undefined}
            onChange={(event) => updateField('purchasePrice', event.target.value)}
          />
          {errors.purchasePrice ? (
            <span className="field-error" id="product-purchasePrice-error">
              {errors.purchasePrice}
            </span>
          ) : null}
        </div>

        <div className="field">
          <label htmlFor="product-salePrice">Preco de venda</label>
          <input
            id="product-salePrice"
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            value={values.salePrice}
            aria-invalid={Boolean(errors.salePrice)}
            aria-describedby={errors.salePrice ? 'product-salePrice-error' : undefined}
            onChange={(event) => updateField('salePrice', event.target.value)}
          />
          {errors.salePrice ? (
            <span className="field-error" id="product-salePrice-error">
              {errors.salePrice}
            </span>
          ) : null}
        </div>

        <div className="field">
          <label htmlFor="product-currentStock">Estoque atual</label>
          <input
            id="product-currentStock"
            type="number"
            inputMode="numeric"
            min="0"
            step="1"
            value={values.currentStock}
            aria-invalid={Boolean(errors.currentStock)}
            aria-describedby={errors.currentStock ? 'product-currentStock-error' : undefined}
            onChange={(event) => updateField('currentStock', event.target.value)}
          />
          {errors.currentStock ? (
            <span className="field-error" id="product-currentStock-error">
              {errors.currentStock}
            </span>
          ) : null}
        </div>

        <div className="field">
          <label htmlFor="product-minStock">Estoque minimo</label>
          <input
            id="product-minStock"
            type="number"
            inputMode="numeric"
            min="0"
            step="1"
            value={values.minStock}
            aria-invalid={Boolean(errors.minStock)}
            aria-describedby={errors.minStock ? 'product-minStock-error' : undefined}
            onChange={(event) => updateField('minStock', event.target.value)}
          />
          {errors.minStock ? (
            <span className="field-error" id="product-minStock-error">
              {errors.minStock}
            </span>
          ) : null}
        </div>

        <div className="field field-checkbox">
          <label htmlFor="product-active">
            <input
              id="product-active"
              type="checkbox"
              checked={values.active}
              onChange={(event) => updateField('active', event.target.checked)}
            />
            Produto ativo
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
          {submitting ? 'Salvando...' : 'Salvar produto'}
        </button>
      </div>
    </form>
  );
}

export function ProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [saving, setSaving] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<Product | null>(null);

  const loadProducts = useCallback(async (term: string) => {
    setLoading(true);
    setError(null);
    try {
      const data = await productsApi.list(term);
      setProducts(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao carregar produtos.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProducts('');
  }, [loadProducts]);

  function openCreateForm() {
    setEditing(null);
    setFormOpen(true);
  }

  function openEditForm(product: Product) {
    setEditing(product);
    setFormOpen(true);
    setPendingDelete(null);
  }

  function closeForm() {
    setFormOpen(false);
    setEditing(null);
  }

  async function handleSave(input: ProductInput): Promise<boolean> {
    setSaving(true);
    setError(null);
    try {
      if (editing) {
        await productsApi.update(editing.id, input);
      } else {
        await productsApi.create(input);
      }
      closeForm();
      await loadProducts(activeSearch);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao salvar produto.');
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(product: Product) {
    setError(null);
    try {
      await productsApi.remove(product.id);
      setPendingDelete(null);
      await loadProducts(activeSearch);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao excluir produto.');
    }
  }

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const term = searchInput.trim();
    setActiveSearch(term);
    void loadProducts(term);
  }

  function clearSearch() {
    setSearchInput('');
    setActiveSearch('');
    void loadProducts('');
  }

  return (
    <section aria-labelledby="products-title">
      <div className="page-header">
        <h1 id="products-title" className="page-title">
          Produtos
        </h1>
        <p className="page-subtitle">
          Cadastro, consulta e edicao de produtos internos (HU01 e HU02).
        </p>
      </div>

      {error ? (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      ) : null}

      <div className="toolbar">
        <form className="search-form" role="search" onSubmit={handleSearch}>
          <label className="sr-only" htmlFor="product-search">
            Buscar por codigo ou nome
          </label>
          <input
            id="product-search"
            value={searchInput}
            placeholder="Buscar por codigo ou nome"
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
          Novo produto
        </button>
      </div>

      {formOpen ? (
        <ProductForm
          key={editing ? `edit-${editing.id}` : 'new'}
          product={editing}
          submitting={saving}
          onSave={handleSave}
          onCancel={closeForm}
        />
      ) : null}

      {loading ? (
        <p className="status-message" role="status">
          Carregando produtos...
        </p>
      ) : products.length === 0 ? (
        <p className="empty-state">
          {activeSearch
            ? `Nenhum produto encontrado para "${activeSearch}".`
            : 'Nenhum produto cadastrado ainda.'}
        </p>
      ) : (
        <div className="table-wrapper table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Codigo</th>
                <th scope="col">Nome</th>
                <th scope="col">Categoria</th>
                <th scope="col">Unidade</th>
                <th scope="col" className="numeric">
                  Compra
                </th>
                <th scope="col" className="numeric">
                  Venda
                </th>
                <th scope="col" className="numeric">
                  Estoque
                </th>
                <th scope="col" className="numeric">
                  Minimo
                </th>
                <th scope="col">Status</th>
                <th scope="col">Acoes</th>
              </tr>
            </thead>
            <tbody>
              {products.map((product) => (
                <tr key={product.id}>
                  <td data-label="Codigo">{product.code}</td>
                  <td data-label="Nome">{product.name}</td>
                  <td data-label="Categoria">{product.category}</td>
                  <td data-label="Unidade">{product.unit}</td>
                  <td data-label="Compra" className="numeric">
                    {currencyFormatter.format(Number(product.purchasePrice))}
                  </td>
                  <td data-label="Venda" className="numeric">
                    {currencyFormatter.format(Number(product.salePrice))}
                  </td>
                  <td data-label="Estoque" className="numeric">
                    {product.currentStock}
                  </td>
                  <td data-label="Minimo" className="numeric">
                    {product.minStock}
                  </td>
                  <td data-label="Status">
                    <span className={product.active ? 'badge badge-success' : 'badge badge-muted'}>
                      {product.active ? 'Ativo' : 'Inativo'}
                    </span>
                  </td>
                  <td data-label="Acoes" className="cell-actions">
                    {pendingDelete?.id === product.id ? (
                      <div className="confirm-actions">
                        <span>Excluir?</span>
                        <button
                          type="button"
                          className="button button-danger button-small"
                          onClick={() => void handleDelete(product)}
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
                          aria-label={`Editar ${product.name}`}
                          onClick={() => openEditForm(product)}
                        >
                          <Pencil size={16} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="icon-button icon-button-danger"
                          aria-label={`Excluir ${product.name}`}
                          onClick={() => setPendingDelete(product)}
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
