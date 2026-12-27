import api from './api'

const AUTH_KEY = 'mediroute_auth'

export function getStoredAuth() {
  try {
    return JSON.parse(localStorage.getItem(AUTH_KEY)) || null
  } catch {
    return null
  }
}

export function storeAuth(data) {
  localStorage.setItem(AUTH_KEY, JSON.stringify(data))
}

export function clearAuth() {
  localStorage.removeItem(AUTH_KEY)
}

export async function login({ email, password, role }) {
  const response = await api.post('/api/auth/login', { email, password, role })
  storeAuth(response.data)
  return response.data
}

export async function register({ email, password }) {
  const response = await api.post('/api/auth/register', { email, password })
  if (response.data.access_token) {
    storeAuth(response.data)
  }
  return response.data
}

export async function getCurrentUser() {
  const stored = getStoredAuth()
  if (!stored?.access_token) {
    throw new Error('Authentication required')
  }
  const response = await api.get('/api/auth/me', {
    headers: { Authorization: `Bearer ${stored.access_token}` },
  })
  return response.data.user
}
