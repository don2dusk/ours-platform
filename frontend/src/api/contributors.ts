import { apiClient } from './client'
import type { Contributor } from '../types'

export const contributorsApi = {
  get: (id: string) =>
    apiClient.get<Contributor>(`/contributors/${id}`),

  getMe: () =>
    apiClient.get<Contributor>('/contributors/me'),

  update: (body: Partial<Contributor>) =>
    apiClient.patch<Contributor>('/contributors/me', body),
}
