import { apiClient } from './client'

export const adminApi = {
  listUsers: (params?: object) =>
    apiClient.get('/admin/users', { params }),

  setUserRole: (id: string, role: string) =>
    apiClient.patch(`/admin/users/${id}/role`, { role }),

  setUserStatus: (id: string, status: string) =>
    apiClient.patch(`/admin/users/${id}/status`, { status }),

  auditLogs: (params?: object) =>
    apiClient.get('/admin/audit-logs', { params }),
}
