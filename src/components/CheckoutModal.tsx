import { useEffect, useState, type FormEvent } from 'react'
import { CheckCircle2, X } from 'lucide-react'
import { api, type Details, type PlacedOrder } from '../api'
import type { User } from '../auth'
import { PHONE_RE, PINCODE_RE, rupees } from '../utils'

type Props = {
  user: User
  cart: Record<string, number>
  subtotal: number
  fee: number
  getToken: () => Promise<string | null>
  onClose: () => void
  onPlaced: () => void
  onTrack: () => void
  onSessionExpired: () => void
}

export default function CheckoutModal({ user, cart, subtotal, fee, getToken, onClose, onPlaced, onTrack, onSessionExpired }: Props) {
  const [form, setForm] = useState<Details>({ name: user.name, phone: '', address: '', pincode: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [placed, setPlaced] = useState<PlacedOrder | null>(null)

  useEffect(() => {
    let live = true
    ;(async () => {
      const token = await getToken()
      if (!token) return
      try {
        const { profile } = await api<{ profile: Details }>('/api/profile', { token })
        if (live) setForm(f => ({ name: f.name || profile.name, phone: profile.phone, address: profile.address, pincode: profile.pincode }))
      } catch { /* first order: nothing saved yet */ }
    })()
    return () => { live = false }
  }, [getToken])

  const set = (key: keyof Details) => (e: { target: { value: string } }) => setForm(f => ({ ...f, [key]: e.target.value }))

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    const phone = form.phone.replace(/[\s-]/g, '').replace(/^\+91/, '')
    if (form.name.trim().length < 2) return setError('Enter your name.')
    if (!PHONE_RE.test(phone)) return setError('Enter a valid 10-digit mobile number.')
    if (form.address.trim().length < 10) return setError('Enter your full address (house no., street, area).')
    if (!PINCODE_RE.test(form.pincode.trim())) return setError('Enter a valid 6-digit pincode.')
    setBusy(true)
    try {
      const token = await getToken()
      if (!token) { onSessionExpired(); return }
      await api('/api/cart', { method: 'PUT', token, body: { items: Object.entries(cart).map(([product_id, qty]) => ({ product_id, qty })) } })
      const result = await api<PlacedOrder>('/api/cart/checkout', { method: 'POST', token, body: { ...form, phone } })
      setPlaced(result)
      onPlaced()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not place the order.')
    }
    setBusy(false)
  }

  if (placed) return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal success" onClick={e => e.stopPropagation()}>
        <CheckCircle2 size={54} className="success-icon"/>
        <h2>Order <em>placed!</em></h2>
        <p>Thank you, {form.name.split(' ')[0]}. Your food is being prepared and should arrive in about {placed.eta_minutes} minutes.</p>
        <div className="success-card"><span>Order number</span><strong>{placed.order_id}</strong><span>Pay on delivery</span><strong>{rupees(placed.total_paise)}</strong></div>
        <p className="small">A confirmation email is on its way to {placed.email}.</p>
        <button className="checkout-btn" onClick={onTrack}>Track my order</button>
        <button className="link-btn" onClick={onClose}>Keep browsing</button>
      </div>
    </div>
  )

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal wide" role="dialog" aria-modal="true" aria-label="Checkout" onClick={e => e.stopPropagation()}>
        <button className="icon-btn modal-close" onClick={onClose} aria-label="Close"><X size={18}/></button>
        <span className="eyebrow dark">ALMOST THERE</span>
        <h2>Delivery <em>details.</em></h2>
        <form onSubmit={submit} noValidate>
          <div className="field-row">
            <label className="field"><span>Full name</span><input value={form.name} onChange={set('name')} autoComplete="name"/></label>
            <label className="field"><span>Mobile number</span><input value={form.phone} onChange={set('phone')} inputMode="tel" autoComplete="tel" placeholder="10-digit number"/></label>
          </div>
          <label className="field"><span>Delivery address</span><textarea rows={3} value={form.address} onChange={set('address')} autoComplete="street-address" placeholder="House / flat no., street, area, landmark"/></label>
          <label className="field short"><span>Pincode</span><input value={form.pincode} onChange={set('pincode')} inputMode="numeric" maxLength={6} autoComplete="postal-code"/></label>
          <div className="pay-box"><b>Cash on delivery</b><span>Pay when your order arrives. Online payment is coming soon.</span></div>
          <div className="bill compact">
            <div><span>Subtotal</span><strong>{rupees(subtotal)}</strong></div>
            <div><span>Delivery fee</span><strong>{fee === 0 ? 'Free' : rupees(fee)}</strong></div>
            <div className="bill-total"><span>Total to pay</span><strong>{rupees(subtotal + fee)}</strong></div>
          </div>
          {error && <div className="form-error" role="alert">{error}</div>}
          <button className="checkout-btn" type="submit" disabled={busy}>{busy ? 'Placing your order…' : `Place order · ${rupees(subtotal + fee)}`}</button>
        </form>
      </div>
    </div>
  )
}
