import { api, ensureArray } from '../lib/api';
import type { ApiResponse, StoreVendorPayload, Vendor } from '../types/api';

export const vendorService = {
  async list(): Promise<Vendor[]> {
    const response = await api.get<ApiResponse<Vendor[]>>('/vendors');
    return ensureArray<Vendor>(response.data?.data).filter(
      (v): v is Vendor => Boolean(v && typeof v.nama_vendor === 'string' && v.nama_vendor.trim() !== '')
    );
  },

  async create(payload: StoreVendorPayload): Promise<Vendor> {
    const response = await api.post<ApiResponse<Vendor>>('/vendors', payload);
    return response.data.data;
  },
};
