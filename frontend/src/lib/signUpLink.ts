export type SignUpPass = 'activate' | 'invite'

/** The code goes after "#", which browsers never send to a server, so it stays out of logs. */
export function signUpLink(kind: SignUpPass, code: string): string {
  return `${window.location.origin}/onboarding#${kind}=${encodeURIComponent(code)}`
}

export function readSignUpPass(hash: string): { kind: SignUpPass; code: string } | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''))
  for (const kind of ['activate', 'invite'] as const) {
    const code = params.get(kind)?.trim()
    if (code) return { kind, code }
  }
  return null
}

/** People paste either the whole link or only its code. */
export function codeFromPaste(pasted: string): string {
  return readSignUpPass(pasted.slice(pasted.indexOf('#') + 1))?.code ?? pasted.trim()
}
