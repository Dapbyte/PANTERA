import { api } from '../lib/api';
import type { ApiResponse, StoreVendorPayload, Vendor } from '../types/api';

export const vendorService = {
  async list(): Promise<Vendor[]> {
    const response = await api.get<ApiResponse<Vendor[]>>('/vendors');
    return response.data.data;
  },

  async create(payload: StoreVendorPayload): Promise<Vendor> {
    const response = await api.post<ApiResponse<Vendor>>('/vendors', payload);
    return response.data.data;
  },
};
