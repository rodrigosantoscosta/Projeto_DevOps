import { apiRequest, apiUpload } from './client';

export type ImportStatus = 'EXTRAIDA' | 'EM_CONFERENCIA' | 'CONCLUIDA' | 'FALHA' | 'DUPLICADA';
export type ImportItemStatus = 'PENDENTE' | 'VALIDADO' | 'IGNORADO';

export interface ImportSummary {
  id: number;
  supplier: { id: number; name: string };
  fileName: string;
  status: ImportStatus;
  method: string | null;
  pageCount: number | null;
  itemCount: number;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ImportItem {
  id: number;
  page: number | null;
  rowIndex: number | null;
  rawText: string;
  columns: string[];
  reference: string | null;
  description: string | null;
  unit: string | null;
  quantity: string | null;
  price: string | null;
  status: ImportItemStatus;
  notes: string[];
  product: { id: number; code: string; name: string } | null;
}

export interface ImportDetail extends ImportSummary {
  inconsistencies: string[];
  items: ImportItem[];
}

export interface UpdateImportItemInput {
  productId?: number | null;
  reference?: string;
  description?: string;
  unit?: string;
  quantity?: number | null;
  price?: number | null;
  status?: ImportItemStatus;
}

export const importsApi = {
  list(): Promise<ImportSummary[]> {
    return apiRequest<ImportSummary[]>('/imports');
  },

  get(id: number): Promise<ImportDetail> {
    return apiRequest<ImportDetail>(`/imports/${id}`);
  },

  upload(supplierId: number, file: File): Promise<ImportDetail> {
    const formData = new FormData();
    formData.append('supplierId', String(supplierId));
    formData.append('file', file);
    return apiUpload<ImportDetail>('/imports', formData);
  },

  updateItem(
    importId: number,
    itemId: number,
    input: UpdateImportItemInput,
  ): Promise<ImportItem> {
    return apiRequest<ImportItem>(`/imports/${importId}/items/${itemId}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  complete(id: number): Promise<ImportDetail> {
    return apiRequest<ImportDetail>(`/imports/${id}/complete`, { method: 'POST' });
  },
};
