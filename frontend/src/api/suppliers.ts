import { apiRequest } from './client';

export interface Supplier {
  id: number;
  name: string;
  document: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SupplierInput {
  name: string;
  document: string;
  active: boolean;
}

export const suppliersApi = {
  list(search?: string): Promise<Supplier[]> {
    const term = search?.trim();
    const query = term ? `?search=${encodeURIComponent(term)}` : '';
    return apiRequest<Supplier[]>(`/suppliers${query}`);
  },

  create(input: SupplierInput): Promise<Supplier> {
    return apiRequest<Supplier>('/suppliers', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  update(id: number, input: SupplierInput): Promise<Supplier> {
    return apiRequest<Supplier>(`/suppliers/${id}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },

  remove(id: number): Promise<void> {
    return apiRequest<void>(`/suppliers/${id}`, { method: 'DELETE' });
  },
};
