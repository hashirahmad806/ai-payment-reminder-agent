import { ApiError } from './api'

/** The gateway answered instead of our server, which may be waking up. */
export function isServerDown(error: unknown) {
  return error instanceof ApiError && [502, 503, 504].includes(error.status)
}

export function authErrorMessage(error: unknown): string {
  if (isServerDown(error)) return 'The PayPulse server is not answering. Wait a minute, then try again.'
  if (error instanceof ApiError) return error.detail
  if (error instanceof Error) return error.message
  return 'Something went wrong. Please try again.'
}
