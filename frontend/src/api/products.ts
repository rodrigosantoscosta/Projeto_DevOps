import { apiRequest } from './client';

export interface Product {
  id: number;
  code: string;
  name: string;
  category: string;
  unit: string;
  purchasePrice: string;
  salePrice: string;
  currentStock: number;
  minStock: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProductInput {
  code: string;
  name: string;
  category: string;
  unit: string;
  purchasePrice: number;
  salePrice: number;
  currentStock: number;
  minStock: number;
  active: boolean;
}

export const productsApi = {
  list(search?: string): Promise<Product[]> {
    const term = search?.trim();
    const query = term ? `?search=${encodeURIComponent(term)}` : '';
    return apiRequest<Product[]>(`/products${query}`);
  },

  create(input: ProductInput): Promise<Product> {
    return apiRequest<Product>('/products', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  update(id: number, input: ProductInput): Promise<Product> {
    return apiRequest<Product>(`/products/${id}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },

  remove(id: number): Promise<void> {
    return apiRequest<void>(`/products/${id}`, { method: 'DELETE' });
  },
};
