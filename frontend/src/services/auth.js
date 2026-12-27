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
  const { data } = await api.post('/api/auth/login', { email, password, role })
  storeAuth(data)
  return data
}

export async function register({ email, password }) {
  const { data } = await api.post('/api/auth/register', { email, password })
  if (data.access_token) storeAuth(data)
  return data
}

export async function getCurrentUser() {
  const { data } = await api.get('/api/auth/me')
  return data.user
}
