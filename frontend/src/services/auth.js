import { backend } from './amplifyClient'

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
  const { data, error } = await backend.auth.signIn.email({ email, password })
  if (error) throw error
  const session = data?.session
  if (!session) throw new Error('Authentication failed.')

  const { data: profiles, error: profileError } = await backend
    .from('profiles')
    .select('*')
    .eq('id', session.user.id)
    .limit(1)
  if (profileError) throw profileError

  const profile = profiles?.[0]
  if (!profile || profile.role !== role) {
    await backend.auth.signOut()
    throw new Error('This account does not have that role.')
  }

  const result = { user: session.user, role: profile.role }
  storeAuth(result)
  return result
}

export async function register({ email, password }) {
  const { data, error } = await backend.auth.signUp.email({
    email,
    password,
    name: email.split('@')[0],
  })
  if (error) throw error

  const session = data?.session
  if (session) {
    const { error: profileError } = await backend
      .from('profiles')
      .insert({ id: session.user.id, role: 'patient' })
    if (profileError) throw profileError
    const result = { user: session.user, role: 'patient' }
    storeAuth(result)
    return result
  }

  return { requiresVerification: true }
}

export async function getCurrentUser() {
  const { data, error } = await backend.auth.getSession()
  if (error) throw error
  const session = data?.session
  if (!session) throw new Error('Authentication required')

  const { data: profiles, error: profileError } = await backend
    .from('profiles')
    .select('*')
    .eq('id', session.user.id)
    .limit(1)
  if (profileError) throw profileError

  const profile = profiles?.[0]
  if (!profile) throw new Error('No role profile found.')
  return {
    id: session.user.id,
    email: session.user.email,
    role: profile.role,
    ambulance_id: profile.ambulance_id,
    hospital_id: profile.hospital_id,
  }
}
