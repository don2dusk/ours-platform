import { apiClient } from './client'
import type { Comment, PaginatedResponse, Story, StoryExtraction, StoryAnalysis, StoryCounts, AgentSession } from '../types'

export interface StoryFilters {
  status?: string
  sector?: string
  country?: string
  gatesAllPassed?: boolean
  sort?: 'newest' | 'most_viral' | 'oldest'
  page?: number
  limit?: number
  q?: string
  mine?: boolean
}

export const storiesApi = {
  list: (filters: StoryFilters = {}) =>
    apiClient.get<PaginatedResponse<Story>>('/stories', { params: filters }),

  get: (id: string) =>
    apiClient.get<Story>(`/stories/${id}`),

  create: (body: Partial<Story>) =>
    apiClient.post<Story>('/stories', body),

  update: (id: string, body: Partial<Story>) =>
    apiClient.put<Story>(`/stories/${id}`, body),

  submit: (id: string) =>
    apiClient.post<Story>(`/stories/${id}/submit`),

  archive: (id: string) =>
    apiClient.post<Story>(`/stories/${id}/archive`),

  getExtraction: (id: string) =>
    apiClient.get<StoryExtraction>(`/stories/${id}/extraction`),

  // Public 4S analysis narrative (archived stories only; no auth required)
  getAnalysis: (id: string) =>
    apiClient.get<StoryAnalysis | null>(`/stories/${id}/analysis`),

  updateExtraction: (id: string, body: Partial<StoryExtraction>) =>
    apiClient.put(`/stories/${id}/extraction`, body),

  triggerExtraction: (id: string, force = false) =>
    apiClient.post<{ sessionId: string }>(`/agent/stories/${id}/extract${force ? '?force=true' : ''}`),

  getSession: (sessionId: string) =>
    apiClient.get<AgentSession>(`/agent/sessions/${sessionId}`),

  getCounts: () =>
    apiClient.get<StoryCounts>('/stories/counts'),

  getUploadUrl: (id: string, fileName: string, mimeType: string) =>
    apiClient.get<{ uploadUrl: string; key: string }>(
      `/stories/${id}/upload-url`,
      { params: { fileName, mimeType } }
    ),

  uploadDocument: async (id: string, file: File) => {
    const mimeType = file.type || 'application/octet-stream'
    const { data } = await apiClient.get<{ uploadUrl: string; key: string }>(
      `/stories/${id}/upload-url`,
      { params: { fileName: file.name, mimeType } }
    )
    await fetch(data.uploadUrl, {
      method: 'PUT',
      body: file,
      headers: { 'Content-Type': mimeType },
    })
    return apiClient.post<import('../types').Story>(`/stories/${id}/upload-document`, {
      key: data.key,
      fileName: file.name,
    })
  },

  // Comments
  getComments: (id: string) =>
    apiClient.get<Comment[]>(`/stories/${id}/comments`),

  postComment: (id: string, body: string) =>
    apiClient.post<Comment>(`/stories/${id}/comments`, { body }),

  // Likes
  like: (id: string) => apiClient.post(`/stories/${id}/like`),
  unlike: (id: string) => apiClient.delete(`/stories/${id}/like`),
  getLiked: (id: string) => apiClient.get<{ liked: boolean }>(`/stories/${id}/liked`),

  // Bookmarks
  bookmark: (id: string) => apiClient.post(`/stories/${id}/bookmark`),
  unbookmark: (id: string) => apiClient.delete(`/stories/${id}/bookmark`),
  getBookmarked: (id: string) => apiClient.get<{ bookmarked: boolean }>(`/stories/${id}/bookmarked`),
  listBookmarks: () => apiClient.get<Story[]>('/stories/bookmarks'),
}
