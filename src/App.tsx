import { Suspense, lazy } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import ErrorBoundary from './components/ErrorBoundary'
import ProtectedRoute from './components/ProtectedRoute'
import AuthPage from './pages/AuthPage'
import DashboardPage from './pages/DashboardPage'
import JoinTripPage from './pages/JoinTripPage'

const TripWorkspacePage = lazy(() => import('./pages/TripWorkspacePage'))

function PageFallback() {
  return (
    <main id="main-content" className="grid min-h-screen place-items-center bg-slate-50">
      <div
        role="status"
        aria-label="Loading page"
        className="h-10 w-10 animate-spin rounded-full border-4 border-slate-200 border-t-teal-600"
      />
    </main>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <ErrorBoundary>
        <AuthProvider>
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-teal-700 focus:px-4 focus:py-2.5 focus:text-sm focus:font-bold focus:text-white focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-white"
          >
            Skip to main content
          </a>
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
          >
            <div className="absolute -left-32 -top-40 h-[34rem] w-[34rem] rounded-full bg-teal-400/[0.10] blur-[110px]" />
            <div className="absolute -right-32 -top-36 h-[32rem] w-[32rem] rounded-full bg-amber-400/[0.08] blur-[120px]" />
            <div
              className="absolute inset-0 opacity-[0.035]"
              style={{
                backgroundImage: "url(&quot;data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180' viewBox='0 0 180 180'%3E%3Cg fill='none' stroke='%23475569' stroke-width='1'%3E%3Cpath d='M-20 42C18 8 52 74 92 38s68-4 108-32'/%3E%3Cpath d='M-24 82c42-40 80 28 122-12s70-2 106-28'/%3E%3Cpath d='M-18 122c36-34 78 22 118-16s72-2 104-30'/%3E%3Cpath d='M-30 160c44-38 86 26 126-10s70-6 112-28'/%3E%3C/g%3E%3C/svg%3E&quot;)"
              }}
            />
          </div>
          <Suspense fallback={<PageFallback />}>
            <Routes>
              <Route path="/auth" element={<AuthPage />} />
              <Route element={<ProtectedRoute />}>
                <Route path="/" element={<DashboardPage />} />
                <Route path="/join/:code" element={<JoinTripPage />} />
                <Route path="/trip/:tripId" element={<TripWorkspacePage />} />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </AuthProvider>
      </ErrorBoundary>
    </BrowserRouter>
  )
}
