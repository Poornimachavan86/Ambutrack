import axios from 'axios'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://127.0.0.1:5000',
  timeout: 10000,
  headers: { 'Content-Type': 'application/json' },
})

api.interceptors.request.use((config) => {
  try {
    const auth = JSON.parse(localStorage.getItem('mediroute_auth'))
    if (auth?.access_token) {
      config.headers.Authorization = `Bearer ${auth.access_token}`
    }
  } catch {
    // The request can continue without authentication when no valid local session exists.
  }
  return config
})

export default api