import { apiClient } from './client'
import type { User } from '../types'

export const authApi = {
  register: (body: { email: string; password: string; fullName: string }) =>
    apiClient.post<{ accessToken: string; expiresIn: number }>('/auth/register', body),

  login: (body: { email: string; password: string }) =>
    apiClient.post<{ accessToken: string; expiresIn: number }>('/auth/login', body),

  logout: () => apiClient.post('/auth/logout'),

  me: () => apiClient.get<User>('/auth/me'),

  refresh: () => apiClient.post<{ accessToken: string }>('/auth/refresh'),
}
