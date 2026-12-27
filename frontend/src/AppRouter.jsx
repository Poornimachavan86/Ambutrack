import { Navigate, Route, Routes } from 'react-router-dom'

import DashboardApp from './App'
import ProtectedRoute from './components/ProtectedRoute'
import AuthPage from './pages/AuthPage'
import LandingPage from './pages/LandingPage'

function AppRouter() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/demo" element={<DashboardApp />} />
      <Route path="/login" element={<AuthPage role="patient" />} />
      <Route path="/register" element={<AuthPage role="patient" mode="register" />} />
      <Route path="/admin/login" element={<AuthPage role="admin" />} />
      <Route path="/driver/login" element={<AuthPage role="driver" />} />
      <Route path="/hospital/login" element={<AuthPage role="hospital" />} />
      <Route
        path="/patient/dashboard"
        element={
          <ProtectedRoute role="patient">
            <DashboardApp initialPage="sos" role="patient" />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/dashboard"
        element={
          <ProtectedRoute role="admin">
            <DashboardApp role="admin" />
          </ProtectedRoute>
        }
      />
      <Route
        path="/driver/dashboard"
        element={
          <ProtectedRoute role="driver">
            <DashboardApp initialPage="driver" role="driver" />
          </ProtectedRoute>
        }
      />
      <Route
        path="/hospital/dashboard"
        element={
          <ProtectedRoute role="hospital">
            <DashboardApp initialPage="hospital" role="hospital" />
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<Navigate replace to="/" />} />
    </Routes>
  )
}

export default AppRouter
