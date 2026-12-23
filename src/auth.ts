import { useCallback, useState } from 'react'

export type User = { uid: string; email: string; name: string }
type Session = { idToken: string; refreshToken: string; expiresAt: number; user: User }

const KEY = 'foodie.session'
const IDT = 'https://identitytoolkit.googleapis.com/v1/'

const messages: Record<string, string> = {
  EMAIL_EXISTS: 'An account with this email already exists. Try signing in.',
  INVALID_LOGIN_CREDENTIALS: 'Incorrect email or password.',
  INVALID_PASSWORD: 'Incorrect email or password.',
  EMAIL_NOT_FOUND: 'Incorrect email or password.',
  USER_DISABLED: 'This account has been disabled.',
  TOO_MANY_ATTEMPTS_TRY_LATER: 'Too many attempts. Please try again in a few minutes.',
  WEAK_PASSWORD: 'Choose a stronger password (at least 8 characters).',
  INVALID_EMAIL: 'Enter a valid email address.',
  OPERATION_NOT_ALLOWED: 'Email sign-in is not enabled yet.',
}

function read(): Session | null {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as Session) : null
  } catch {
    return null
  }
}

function write(session: Session | null) {
  try {
    if (session) localStorage.setItem(KEY, JSON.stringify(session))
    else localStorage.removeItem(KEY)
  } catch {
    /* storage unavailable */
  }
}

function decode(token: string): Record<string, string> {
  const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
  const bytes = Uint8Array.from(atob(part + '='.repeat((4 - (part.length % 4)) % 4)), c => c.charCodeAt(0))
  return JSON.parse(new TextDecoder().decode(bytes))
}

function toSession(idToken: string, refreshToken: string, expiresIn: string | number): Session {
  const claims = decode(idToken)
  return {
    idToken,
    refreshToken,
    expiresAt: Date.now() + Number(expiresIn) * 1000,
    user: { uid: claims.user_id ?? claims.sub, email: claims.email ?? '', name: claims.name ?? '' },
  }
}

async function call(apiKey: string, method: string, body: object) {
  let res: Response
  try {
    res = await fetch(`${IDT}${method}?key=${apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  } catch {
    throw new Error('Network problem. Check your connection and try again.')
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const code = String(data?.error?.message ?? '').split(' ')[0]
    throw new Error(messages[code] ?? 'Could not complete that. Please try again.')
  }
  return data
}

export function useAuth(apiKey: string) {
  const [session, setSession] = useState<Session | null>(read)

  const store = (next: Session | null) => {
    write(next)
    setSession(next)
  }

  const signUp = useCallback(async (name: string, email: string, password: string) => {
    const created = await call(apiKey, 'accounts:signUp', { email, password, returnSecureToken: true })
    const named = await call(apiKey, 'accounts:update', { idToken: created.idToken, displayName: name, returnSecureToken: true })
    store(toSession(named.idToken, named.refreshToken, named.expiresIn))
  }, [apiKey])

  const signIn = useCallback(async (email: string, password: string) => {
    const d = await call(apiKey, 'accounts:signInWithPassword', { email, password, returnSecureToken: true })
    store(toSession(d.idToken, d.refreshToken, d.expiresIn))
  }, [apiKey])

  const resetPassword = useCallback(async (email: string) => {
    try {
      await call(apiKey, 'accounts:sendOobCode', { requestType: 'PASSWORD_RESET', email })
    } catch (e) {
      // Do not reveal whether an email is registered.
      if (e instanceof Error && e.message.startsWith('Network')) throw e
    }
  }, [apiKey])

  const signOut = useCallback(() => store(null), [])

  const getToken = useCallback(async (): Promise<string | null> => {
    const current = read()
    if (!current) return null
    if (current.expiresAt - Date.now() > 60_000) return current.idToken
    try {
      const res = await fetch(`https://securetoken.googleapis.com/v1/token?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: current.refreshToken }),
      })
      const d = await res.json()
      if (!res.ok) throw new Error('refresh failed')
      const next = toSession(d.id_token, d.refresh_token, d.expires_in)
      store(next)
      return next.idToken
    } catch {
      store(null)
      return null
    }
  }, [apiKey])

  return { user: session?.user ?? null, signUp, signIn, signOut, resetPassword, getToken }
}
