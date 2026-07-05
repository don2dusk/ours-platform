import { Navigate, Outlet } from 'react-router-dom'
import { useAuthStore } from '../../contexts/authStore'
import type { UserRole } from '../../types'

interface Props {
  roles?: UserRole[]
}

export function ProtectedRoute({ roles }: Props) {
  const { isAuthenticated, user } = useAuthStore()

  if (!isAuthenticated()) return <Navigate to="/login" replace />

  if (roles && roles.length > 0 && !roles.includes(user?.role ?? '' as UserRole)) {
    return <Navigate to="/" replace />
  }

  return <Outlet />
}
