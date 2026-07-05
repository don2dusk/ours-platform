import axios from 'axios'
import { useAuthStore } from '../contexts/authStore'

// In dev, Vite proxies /api → localhost:3000 (same-origin, no CORS).
// In prod, set VITE_API_URL to the API Gateway base URL.
const BASE_URL = (import.meta.env['VITE_API_URL'] as string | undefined) ?? '/api'

export const apiClient = axios.create({
  baseURL: BASE_URL,
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
})

// Inject access token on every request
apiClient.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken
  if (token) config.headers['Authorization'] = `Bearer ${token}`
  return config
})

// Refresh on 401
let refreshing = false
let queue: Array<() => void> = []

apiClient.interceptors.response.use(
  (res) => res,
  async (error: unknown) => {
    const axiosError = error as { response?: { status: number }; config: { _retry?: boolean } & Parameters<typeof axios>[0] }
    const original = axiosError.config

    if (axiosError.response?.status === 401 && !original._retry) {
      if (refreshing) {
        return new Promise((resolve) => {
          queue.push(() => resolve(apiClient(original)))
        })
      }

      original._retry = true
      refreshing = true

      try {
        const { data } = await axios.post<{ accessToken: string }>(
          `${BASE_URL}/auth/refresh`,
          {},
          { withCredentials: true }
        )
        useAuthStore.getState().setAccessToken(data.accessToken)
        queue.forEach((fn) => fn())
        queue = []
        return apiClient(original)
      } catch {
        useAuthStore.getState().logout()
        window.location.href = '/login'
      } finally {
        refreshing = false
      }
    }

    return Promise.reject(error)
  }
)
