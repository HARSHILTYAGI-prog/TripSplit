import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../context/auth-context'

export default function ProtectedRoute() {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) {
    return (
      <main id="main-content" className="grid min-h-screen place-items-center bg-slate-50">
        <div
          role="status"
          aria-label="Loading authentication status"
          className="h-10 w-10 animate-spin rounded-full border-4 border-slate-200 border-t-teal-700"
        />
      </main>
    )
  }
  if (!user) return <Navigate to={`/auth?redirect=${encodeURIComponent(location.pathname + location.search)}`} replace />
  return <Outlet />
}
