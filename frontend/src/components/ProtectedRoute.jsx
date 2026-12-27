import { useEffect, useState } from 'react'
import { Navigate, useLocation } from 'react-router-dom'

import { getCurrentUser, getStoredAuth } from '../services/auth'

function ProtectedRoute({ children, role }) {
  const location = useLocation()
  const storedToken = getStoredAuth()?.access_token
  const [state, setState] = useState({
    loading: Boolean(storedToken),
    allowed: false,
  })

  useEffect(() => {
    let active = true
    if (!storedToken) {
      return () => {
        active = false
      }
    }

    getCurrentUser()
      .then((user) => {
        if (active) {
          setState({ loading: false, allowed: user.role === role })
        }
      })
      .catch(() => {
        if (active) {
          setState({ loading: false, allowed: false })
        }
      })
    return () => {
      active = false
    }
  }, [role, storedToken])

  if (state.loading) {
    return <div className="auth-loading">Verifying account…</div>
  }
  if (!state.allowed) {
    return <Navigate replace state={{ from: location.pathname }} to={`/${role}/login`} />
  }
  return children
}

export default ProtectedRoute
