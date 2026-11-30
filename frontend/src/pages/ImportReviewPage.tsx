import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Check, CheckCircle2, Save, X } from 'lucide-react';
import {
  ImportDetail,
  ImportItem,
  ImportItemStatus,
  ImportStatus,
  importsApi,
  UpdateImportItemInput,
} from '../api/imports';
import { Product, productsApi } from '../api/products';

interface ItemDraft {
  reference: string;
  description: string;
  unit: string;
  quantity: string;
  price: string;
  productId: string;
}

const importStatusLabels: Record<ImportStatus, string> = {
  EXTRAIDA: 'Extraida',
  EM_CONFERENCIA: 'Em conferencia',
  CONCLUIDA: 'Concluida',
  FALHA: 'Falha',
  DUPLICADA: 'Duplicada',
};

const importStatusClasses: Record<ImportStatus, string> = {
  EXTRAIDA: 'badge badge-info',
  EM_CONFERENCIA: 'badge badge-warning',
  CONCLUIDA: 'badge badge-success',
  FALHA: 'badge badge-danger',
  DUPLICADA: 'badge badge-muted',
};

const itemStatusLabels: Record<ImportItemStatus, string> = {
  PENDENTE: 'Pendente',
  VALIDADO: 'Validado',
  IGNORADO: 'Ignorado',
};

const itemStatusClasses: Record<ImportItemStatus, string> = {
  PENDENTE: 'badge badge-warning',
  VALIDADO: 'badge badge-success',
  IGNORADO: 'badge badge-muted',
};

function createDraft(item: ImportItem): ItemDraft {
  return {
    reference: item.reference ?? '',
    description: item.description ?? '',
    unit: item.unit ?? '',
    quantity: item.quantity ?? '',
    price: item.price ?? '',
    productId: item.product ? String(item.product.id) : '',
  };
}

function buildDraftMap(items: ImportItem[]): Record<number, ItemDraft> {
  const map: Record<number, ItemDraft> = {};
  for (const item of items) {
    map[item.id] = createDraft(item);
  }
  return map;
}

function parseOptionalNumber(raw: string): number | undefined {
  const trimmed = raw.trim().replace(',', '.');
  if (!trimmed) {
    return undefined;
  }
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : NaN;
}

export function ImportReviewPage() {
  const { id } = useParams();
  const importId = Number(id);

  const [detail, setDetail] = useState<ImportDetail | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [drafts, setDrafts] = useState<Record<number, ItemDraft>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [savingItemId, setSavingItemId] = useState<number | null>(null);
  const [confirmingComplete, setConfirmingComplete] = useState(false);
  const [completing, setCompleting] = useState(false);

  const load = useCallback(async () => {
    if (!Number.isInteger(importId) || importId <= 0) {
      setError('Identificador de importacao invalido.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const [importData, productsData] = await Promise.all([
        importsApi.get(importId),
        productsApi.list(),
      ]);
      setDetail(importData);
      setProducts(productsData);
      setDrafts(buildDraftMap(importData.items));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao carregar dados da importacao.');
    } finally {
      setLoading(false);
    }
  }, [importId]);

  useEffect(() => {
    void load();
  }, [load]);

  function updateDraft(itemId: number, patch: Partial<ItemDraft>) {
    setDrafts((current) => ({
      ...current,
      [itemId]: { ...current[itemId], ...patch },
    }));
  }

  async function handleSaveItem(item: ImportItem, nextStatus?: ImportItemStatus) {
    if (!detail) {
      return;
    }
    const draft = drafts[item.id] ?? createDraft(item);
    const parsedQuantity = parseOptionalNumber(draft.quantity);
    const parsedPrice = parseOptionalNumber(draft.price);

    if (parsedQuantity !== undefined && (Number.isNaN(parsedQuantity) || parsedQuantity < 0)) {
      setError(`Item #${item.id}: quantidade invalida.`);
      return;
    }
    if (parsedPrice !== undefined && (Number.isNaN(parsedPrice) || parsedPrice < 0)) {
      setError(`Item #${item.id}: preco invalido.`);
      return;
    }

    const targetStatus = nextStatus ?? item.status;
    if (targetStatus === 'VALIDADO') {
      if (!draft.productId) {
        setError(`Item #${item.id}: associe um produto interno antes de validar.`);
        return;
      }
      if (parsedPrice === undefined || parsedPrice <= 0) {
        setError(`Item #${item.id}: informe um preco maior que zero para validar.`);
        return;
      }
    }

    const payload: UpdateImportItemInput = {
      reference: draft.reference.trim(),
      description: draft.description.trim(),
      unit: draft.unit.trim(),
      quantity: parsedQuantity !== undefined ? parsedQuantity : null,
      price: parsedPrice !== undefined ? parsedPrice : null,
      productId: draft.productId ? Number(draft.productId) : null,
      ...(nextStatus ? { status: nextStatus } : {}),
    };

    setSavingItemId(item.id);
    setError(null);
    setNotice(null);
    try {
      const updated = await importsApi.updateItem(detail.id, item.id, payload);
      setDetail((current) => {
        if (!current) {
          return current;
        }
        return {
          ...current,
          status: current.status === 'EXTRAIDA' ? 'EM_CONFERENCIA' : current.status,
          items: current.items.map((entry) => (entry.id === updated.id ? updated : entry)),
        };
      });
      setDrafts((current) => ({
        ...current,
        [updated.id]: createDraft(updated),
      }));
      setNotice(`Item #${item.id} atualizado com status ${itemStatusLabels[updated.status]}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao atualizar item da importacao.');
    } finally {
      setSavingItemId(null);
    }
  }

  async function handleComplete() {
    if (!detail) {
      return;
    }
    setCompleting(true);
    setError(null);
    setNotice(null);
    try {
      const completed = await importsApi.complete(detail.id);
      setDetail(completed);
      setConfirmingComplete(false);
      setNotice('Importacao concluida e precos validados gravados no historico.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao concluir importacao.');
      setConfirmingComplete(false);
    } finally {
      setCompleting(false);
    }
  }

  const isLocked = detail?.status === 'CONCLUIDA';
  const validatedCount = detail
    ? detail.items.filter((item) => item.status === 'VALIDADO' && item.product !== null).length
    : 0;
  const unrecognizedCount = detail
    ? detail.items.filter((item) => item.status === 'PENDENTE' && item.product === null).length
    : 0;
  const canComplete =
    detail !== null &&
    detail.status !== 'CONCLUIDA' &&
    detail.status !== 'FALHA' &&
    detail.status !== 'DUPLICADA' &&
    validatedCount > 0;

  return (
    <section aria-labelledby="review-title">
      <div className="toolbar">
        <Link className="button button-secondary" to="/importacoes">
          <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" />
          Voltar para importacoes
        </Link>

        {detail && detail.status === 'CONCLUIDA' ? (
          <Link className="button button-primary" to={`/comparacoes?importId=${detail.id}`}>
            Ver comparacao desta importacao
          </Link>
        ) : null}
      </div>

      <div className="page-header">
        <h1 id="review-title" className="page-title">
          {detail ? `Conferencia da Importacao #${detail.id}` : 'Conferencia de Importacao'}
        </h1>
        <p className="page-subtitle">
          Revise os dados extraidos, associe itens nao reconhecidos aos produtos internos e conclua
          a importacao (HU07 a HU09).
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

      {loading ? (
        <p className="status-message" role="status">
          Carregando dados da importacao...
        </p>
      ) : !detail ? (
        <p className="empty-state">Importacao nao disponivel.</p>
      ) : (
        <>
          <div className="card import-form">
            <div className="meta-grid">
              <div className="meta-item">
                <span className="meta-label">Fornecedor</span>
                <span className="meta-value">{detail.supplier.name}</span>
              </div>
              <div className="meta-item">
                <span className="meta-label">Arquivo</span>
                <span className="meta-value">{detail.fileName}</span>
              </div>
              <div className="meta-item">
                <span className="meta-label">Status</span>
                <div>
                  <span className={importStatusClasses[detail.status]}>
                    {importStatusLabels[detail.status]}
                  </span>
                </div>
              </div>
              <div className="meta-item">
                <span className="meta-label">Metodo / Paginas</span>
                <span className="meta-value">
                  {detail.method ?? '-'} / {detail.pageCount ?? '-'}
                </span>
              </div>
              <div className="meta-item">
                <span className="meta-label">Total / Validados / Nao reconhecidos</span>
                <span className="meta-value">
                  {detail.itemCount} / {validatedCount} / {unrecognizedCount}
                </span>
              </div>
            </div>

            {detail.errorMessage ? (
              <div className="alert alert-error" role="alert">
                {detail.errorMessage}
              </div>
            ) : null}

            {detail.inconsistencies.length > 0 ? (
              <div>
                <strong>Inconsistencias detectadas na extracao:</strong>
                <ul className="inconsistency-list">
                  {detail.inconsistencies.map((message, index) => (
                    <li key={`${index}-${message}`}>{message}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            <div className="form-actions">
              {confirmingComplete ? (
                <div className="confirm-actions">
                  <span>Confirmar gravacao dos precos validados no historico?</span>
                  <button
                    type="button"
                    className="button button-primary button-small"
                    disabled={completing}
                    onClick={() => void handleComplete()}
                  >
                    <CheckCircle2 size={15} strokeWidth={1.75} aria-hidden="true" />
                    {completing ? 'Concluindo...' : 'Confirmar conclusao'}
                  </button>
                  <button
                    type="button"
                    className="button button-ghost button-small"
                    disabled={completing}
                    onClick={() => setConfirmingComplete(false)}
                  >
                    <X size={14} aria-hidden="true" />
                    Cancelar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="button button-primary"
                  disabled={!canComplete || completing}
                  onClick={() => setConfirmingComplete(true)}
                >
                  <CheckCircle2 size={16} strokeWidth={1.75} aria-hidden="true" />
                  Concluir importacao
                </button>
              )}
            </div>
          </div>

          {detail.items.length === 0 ? (
            <p className="empty-state">Nenhum item extraido para conferencia nesta importacao.</p>
          ) : (
            <div className="table-wrapper table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">#</th>
                    <th scope="col">Referencia</th>
                    <th scope="col">Descricao</th>
                    <th scope="col">Unid.</th>
                    <th scope="col">Qtd.</th>
                    <th scope="col">Preco</th>
                    <th scope="col">Produto interno</th>
                    <th scope="col">Status e observacoes</th>
                    <th scope="col">Acoes</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.items.map((item) => {
                    const draft = drafts[item.id] ?? createDraft(item);
                    const isUnrecognized = item.status === 'PENDENTE' && item.product === null;
                    const rowBusy = savingItemId === item.id || isLocked;

                    return (
                      <tr key={item.id}>
                        <td data-label="#">{item.rowIndex ?? item.id}</td>
                        <td data-label="Referencia" className="cell-field">
                          <input
                            aria-label={`Referencia do item ${item.id}`}
                            className="table-input table-input-compact"
                            value={draft.reference}
                            disabled={rowBusy}
                            onChange={(event) =>
                              updateDraft(item.id, { reference: event.target.value })
                            }
                          />
                        </td>
                        <td data-label="Descricao" className="cell-field">
                          <input
                            aria-label={`Descricao do item ${item.id}`}
                            className="table-input table-input-wide"
                            value={draft.description}
                            disabled={rowBusy}
                            onChange={(event) =>
                              updateDraft(item.id, { description: event.target.value })
                            }
                          />
                        </td>
                        <td data-label="Unid." className="cell-field">
                          <input
                            aria-label={`Unidade do item ${item.id}`}
                            className="table-input table-input-compact"
                            value={draft.unit}
                            disabled={rowBusy}
                            onChange={(event) =>
                              updateDraft(item.id, { unit: event.target.value })
                            }
                          />
                        </td>
                        <td data-label="Qtd." className="cell-field">
                          <input
                            aria-label={`Quantidade do item ${item.id}`}
                            className="table-input table-input-compact"
                            inputMode="decimal"
                            value={draft.quantity}
                            disabled={rowBusy}
                            onChange={(event) =>
                              updateDraft(item.id, { quantity: event.target.value })
                            }
                          />
                        </td>
                        <td data-label="Preco" className="cell-field">
                          <input
                            aria-label={`Preco do item ${item.id}`}
                            className="table-input table-input-compact"
                            inputMode="decimal"
                            value={draft.price}
                            disabled={rowBusy}
                            onChange={(event) =>
                              updateDraft(item.id, { price: event.target.value })
                            }
                          />
                        </td>
                        <td data-label="Produto interno" className="cell-field">
                          <select
                            aria-label={`Produto do item ${item.id}`}
                            className="table-select"
                            value={draft.productId}
                            disabled={rowBusy}
                            onChange={(event) =>
                              updateDraft(item.id, { productId: event.target.value })
                            }
                          >
                            <option value="">Nao associado</option>
                            {products.map((product) => (
                              <option key={product.id} value={product.id}>
                                {product.code} - {product.name} ({product.unit})
                              </option>
                            ))}
                          </select>
                        </td>
                        <td data-label="Status e observacoes" className="cell-field">
                          <div className="stack-cell">
                            <div className="toolbar-actions">
                              <span className={itemStatusClasses[item.status]}>
                                {itemStatusLabels[item.status]}
                              </span>
                              {isUnrecognized ? (
                                <span className="badge badge-danger">Nao reconhecido</span>
                              ) : null}
                            </div>
                            {item.notes.length > 0 ? (
                              <ul className="note-list">
                                {item.notes.map((note, index) => (
                                  <li key={`${item.id}-note-${index}`}>{note}</li>
                                ))}
                              </ul>
                            ) : null}
                          </div>
                        </td>
                        <td data-label="Acoes" className="cell-actions">
                          <div className="row-actions">
                            <button
                              type="button"
                              className="button button-secondary button-small"
                              disabled={rowBusy}
                              onClick={() => void handleSaveItem(item)}
                            >
                              <Save size={14} aria-hidden="true" />
                              Salvar
                            </button>
                            <button
                              type="button"
                              className="button button-primary button-small"
                              disabled={rowBusy}
                              onClick={() => void handleSaveItem(item, 'VALIDADO')}
                            >
                              <Check size={14} aria-hidden="true" />
                              Validar
                            </button>
                            <button
                              type="button"
                              className="button button-ghost button-small"
                              disabled={rowBusy}
                              onClick={() => void handleSaveItem(item, 'IGNORADO')}
                            >
                              <X size={14} aria-hidden="true" />
                              Ignorar
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}
