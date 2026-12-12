import { api, ensureArray } from '../lib/api';
import type {
  ApiResponse,
  PmCandidate,
  ProjectDetailResponse,
  ProjectListFilters,
  ProjectListItem,
  Proyek,
  StoreProyekPayload,
  UpdateProjectFinancePayload,
  UpdateProyekPayload,
} from '../types/api';

export const projectService = {
  async getProjects(filters?: ProjectListFilters): Promise<ProjectListItem[]> {
    const response = await api.get<ApiResponse<ProjectListItem[]>>('/projects', {
      params: filters,
    });
    return ensureArray<ProjectListItem>(response.data?.data);
  },

  async getProjectDetail(idProyek: number): Promise<ProjectDetailResponse> {
    const response = await api.get<ApiResponse<ProjectDetailResponse>>(`/projects/${idProyek}`);
    return response.data.data;
  },

  async createProject(payload: StoreProyekPayload): Promise<Proyek> {
    const response = await api.post<ApiResponse<Proyek>>('/projects', payload);
    return response.data.data;
  },

  async updateProject(idProyek: number, payload: UpdateProyekPayload): Promise<Proyek> {
    const response = await api.put<ApiResponse<Proyek>>(`/projects/${idProyek}`, payload);
    return response.data.data;
  },

  async updateFinance(idProyek: number, payload: UpdateProjectFinancePayload): Promise<Proyek> {
    const response = await api.put<ApiResponse<Proyek>>(`/projects/${idProyek}/keuangan`, payload);
    return response.data.data;
  },

  async markSelesai(idProyek: number): Promise<Proyek> {
    const response = await api.patch<ApiResponse<Proyek>>(`/projects/${idProyek}/selesai`);
    return response.data.data;
  },

  async markDibatalkan(idProyek: number, alasanPembatalan: string): Promise<Proyek> {
    const response = await api.patch<ApiResponse<Proyek>>(`/projects/${idProyek}/batalkan`, {
      alasan_pembatalan: alasanPembatalan,
    });
    return response.data.data;
  },

  async getPmCandidates(): Promise<PmCandidate[]> {
    const response = await api.get<ApiResponse<PmCandidate[]>>('/projects/pm-candidates');
    return ensureArray<PmCandidate>(response.data?.data);
  },

  async assignPm(idProyek: number, idPm: number): Promise<Proyek> {
    const response = await api.patch<ApiResponse<Proyek>>(`/projects/${idProyek}/assign-pm`, {
      id_pm: idPm,
    });
    return response.data.data;
  },

  async assignAllPm(fromPmId: number, toPmId: number): Promise<{ count: number }> {
    const response = await api.post<ApiResponse<{ count: number }>>('/projects/assign-all-pm', {
      from_pm_id: fromPmId,
      to_pm_id: toPmId,
    });
    return response.data.data;
  },

  async deleteProject(idProyek: number): Promise<void> {
    await api.delete<ApiResponse<null>>(`/projects/${idProyek}`);
  },
};
