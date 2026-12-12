import { api, ensureArray } from '../lib/api';
import type { ApiResponse, EarlyWarningAnalysis, EarlyWarningPortfolio } from '../types/api';

export const earlyWarningService = {
  /**
   * Ringkasan portofolio early warning seluruh proyek aktif (Direktur & Keuangan).
   */
  async getPortfolio(): Promise<EarlyWarningPortfolio> {
    const response = await api.get<ApiResponse<EarlyWarningPortfolio>>('/early-warning');
    const data = response.data.data;
    return {
      ...data,
      proyek: ensureArray(data?.proyek),
    };
  },

  /**
   * Analisis early warning mendetail untuk satu proyek (UC-04).
   */
  async getProjectAnalysis(idProyek: number): Promise<EarlyWarningAnalysis> {
    const response = await api.get<ApiResponse<EarlyWarningAnalysis>>(
      `/projects/${idProyek}/early-warning`
    );
    const data = response.data.data;
    return {
      ...data,
      kendala_aktif: ensureArray(data?.kendala_aktif),
      faktor_penyebab: ensureArray(data?.faktor_penyebab),
      kurva_s: {
        ...data?.kurva_s,
        realisasi: ensureArray(data?.kurva_s?.realisasi),
        target: ensureArray(data?.kurva_s?.target),
        target_proyek: ensureArray(data?.kurva_s?.target_proyek),
      },
    };
  },
};
