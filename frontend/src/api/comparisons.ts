import { apiRequest } from './client';

export type PriceClassification =
  | 'AUMENTOU'
  | 'DIMINUIU'
  | 'SEM_ALTERACAO'
  | 'NOVO'
  | 'PENDENTE';

export interface ComparisonRow {
  itemId: number;
  product: { id: number; code: string; name: string } | null;
  reference: string | null;
  description: string | null;
  unit: string | null;
  previousPrice: string | null;
  currentPrice: string | null;
  absoluteDifference: string | null;
  percentageChange: string | null;
  classification: PriceClassification;
}

export interface ImportComparison {
  importId: number;
  supplier: { id: number; name: string };
  fileName: string;
  status: string;
  rows: ComparisonRow[];
  summary: {
    total: number;
    validated: number;
    pending: number;
    increased: number;
    decreased: number;
    unchanged: number;
    newItems: number;
  };
}

export interface HistoryRow {
  priceRecordId: number;
  importId: number;
  product: { id: number; code: string; name: string };
  supplier: { id: number; name: string };
  unit: string;
  price: string;
  previousPrice: string | null;
  absoluteDifference: string | null;
  percentageChange: string | null;
  classification: PriceClassification;
  recordedAt: string;
}

export const comparisonsApi = {
  forImport(importId: number): Promise<ImportComparison> {
    return apiRequest<ImportComparison>(`/comparisons/imports/${importId}`);
  },

  history(filters: { productId?: number; supplierId?: number } = {}): Promise<HistoryRow[]> {
    const params = new URLSearchParams();
    if (filters.productId) {
      params.set('productId', String(filters.productId));
    }
    if (filters.supplierId) {
      params.set('supplierId', String(filters.supplierId));
    }
    const query = params.toString();
    return apiRequest<HistoryRow[]>(`/comparisons/history${query ? `?${query}` : ''}`);
  },
};
