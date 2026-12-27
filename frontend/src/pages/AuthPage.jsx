import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import { login, register } from '../services/auth'

function AuthPage({ role = 'patient', mode = 'login' }) {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      if (mode === 'register') {
        const result = await register({ email, password })
        if (!result.access_token) {
          setError('Check your email to confirm registration, then log in.')
          return
        }
      } else {
        await login({ email, password, role })
      }
      navigate(`/${role}/dashboard`, { replace: true })
    } catch (requestError) {
      const response = requestError.response?.data
      if (response?.code === 'EMAIL_EXISTS') {
        setError('An account with this email already exists. Sign in instead.')
      } else {
        setError(response?.error || 'Authentication failed.')
      }
    } finally {
      setBusy(false)
    }
  }

  const loginPath = role === 'patient' ? '/login' : `/${role}/login`

  return (
    <main className="auth-page">
      <section className="auth-card">
        <Link className="auth-brand" to="/">
          <span>M</span>
          <b>MediRoute</b>
        </Link>
        <span className="eyebrow">{role.toUpperCase()} ACCESS</span>
        <h1>{mode === 'register' ? 'Create patient account' : `${role} sign in`}</h1>
        <p>
          {mode === 'register'
            ? 'Create an account for patient access.'
            : 'Use your account to open the role-specific dashboard.'}
        </p>
        <form onSubmit={submit}>
          <label>
            Email
            <input
              autoComplete="email"
              onChange={(event) => setEmail(event.target.value)}
              required
              type="email"
              value={email}
            />
          </label>
          <label>
            Password
            <input
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              minLength="8"
              onChange={(event) => setPassword(event.target.value)}
              required
              type="password"
              value={password}
            />
          </label>
          {error && <div className="auth-error" role="alert">{error}</div>}
          <button className="button button-primary auth-submit" disabled={busy} type="submit">
            {busy ? 'Please wait…' : mode === 'register' ? 'Create account' : 'Sign in'}
          </button>
        </form>
        <div className="auth-links">
          {mode === 'register' ? (
            <Link to={loginPath}>Already have an account? Sign in</Link>
          ) : (
            role === 'patient' && <Link to="/register">Create patient account</Link>
          )}
          <Link to="/">Back to home</Link>
        </div>
      </section>
    </main>
  )
}

export default AuthPage
