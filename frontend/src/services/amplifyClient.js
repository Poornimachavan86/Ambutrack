import { createClient } from '@aws-amplifygen3/backend-client-js'

const backendUrl =
  import.meta.env.VITE_AMPLIFY_BACKEND_URL || 'http://localhost:3001'
const publishableKey =
  import.meta.env.VITE_AMPLIFY_BACKEND_PUBLISHABLE_KEY || ''

export const backend = createClient(backendUrl, publishableKey)
