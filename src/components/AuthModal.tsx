import { useState, type FormEvent } from 'react'
import { Eye, EyeOff, X } from 'lucide-react'
import { EMAIL_RE } from '../utils'

type Props = {
  mode: 'signin' | 'signup'
  onMode: (mode: 'signin' | 'signup') => void
  onClose: () => void
  onSignIn: (email: string, password: string) => Promise<void>
  onSignUp: (name: string, email: string, password: string) => Promise<void>
  onReset: (email: string) => Promise<void>
  reason?: string
}

export default function AuthModal({ mode, onMode, onClose, onSignIn, onSignUp, onReset, reason }: Props) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const signup = mode === 'signup'

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(''); setInfo('')
    const mail = email.trim().toLowerCase()
    if (signup && name.trim().length < 2) return setError('Enter your name.')
    if (!EMAIL_RE.test(mail)) return setError('Enter a valid email address.')
    if (signup && password.length < 8) return setError('Use a password with at least 8 characters.')
    if (!password) return setError('Enter your password.')
    setBusy(true)
    try {
      if (signup) await onSignUp(name.trim(), mail, password)
      else await onSignIn(mail, password)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not complete that. Please try again.')
      setBusy(false)
    }
  }

  const forgot = async () => {
    setError(''); setInfo('')
    const mail = email.trim().toLowerCase()
    if (!EMAIL_RE.test(mail)) return setError('Enter your email above, then tap “Forgot password”.')
    setBusy(true)
    try {
      await onReset(mail)
      setInfo('If an account exists for this email, a password reset link is on its way.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send the reset email.')
    }
    setBusy(false)
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={signup ? 'Create account' : 'Sign in'} onClick={e => e.stopPropagation()}>
        <button className="icon-btn modal-close" onClick={onClose} aria-label="Close"><X size={18}/></button>
        <span className="eyebrow dark">{signup ? 'JOIN FOODIE' : 'WELCOME BACK'}</span>
        <h2>{signup ? <>Create your <em>account.</em></> : <>Sign in to <em>order.</em></>}</h2>
        {reason && <p className="modal-reason">{reason}</p>}
        <div className="tabs">
          <button className={!signup ? 'active' : ''} onClick={() => { onMode('signin'); setError(''); setInfo('') }}>Sign in</button>
          <button className={signup ? 'active' : ''} onClick={() => { onMode('signup'); setError(''); setInfo('') }}>Create account</button>
        </div>
        <form onSubmit={submit} noValidate>
          {signup && <label className="field"><span>Full name</span><input value={name} onChange={e => setName(e.target.value)} autoComplete="name" placeholder="Your name"/></label>}
          <label className="field"><span>Email</span><input type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" placeholder="you@example.com"/></label>
          <label className="field"><span>Password</span>
            <div className="password-row">
              <input type={show ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)} autoComplete={signup ? 'new-password' : 'current-password'} placeholder={signup ? 'At least 8 characters' : 'Your password'}/>
              <button type="button" className="eye" onClick={() => setShow(s => !s)} aria-label={show ? 'Hide password' : 'Show password'}>{show ? <EyeOff size={16}/> : <Eye size={16}/>}</button>
            </div>
          </label>
          {error && <div className="form-error" role="alert">{error}</div>}
          {info && <div className="form-info">{info}</div>}
          <button className="checkout-btn" type="submit" disabled={busy}>{busy ? 'Please wait…' : signup ? 'Create account' : 'Sign in'}</button>
          {!signup && <button type="button" className="link-btn" onClick={forgot} disabled={busy}>Forgot password?</button>}
        </form>
      </div>
    </div>
  )
}
