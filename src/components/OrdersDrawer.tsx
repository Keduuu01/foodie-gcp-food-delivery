import { useCallback, useEffect, useState } from 'react'
import { Receipt, X } from 'lucide-react'
import { api, type Order } from '../api'
import { rupees } from '../utils'

const STEPS = ['Placed', 'Confirmed', 'Preparing', 'On the way', 'Delivered']

type Props = { getToken: () => Promise<string | null>; onClose: () => void; onBrowse: () => void }

export default function OrdersDrawer({ getToken, onClose, onBrowse }: Props) {
  const [orders, setOrders] = useState<Order[] | null>(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const token = await getToken()
    if (!token) return
    try {
      const { items } = await api<{ items: Order[] }>('/api/orders', { token })
      setOrders(items)
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your orders.')
    }
  }, [getToken])

  useEffect(() => {
    load()
    const timer = window.setInterval(load, 20000)
    return () => window.clearInterval(timer)
  }, [load])

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside className="cart-drawer orders-drawer" onClick={e => e.stopPropagation()}>
        <div className="drawer-head"><div><span className="eyebrow dark">YOUR HISTORY</span><h2>My orders</h2></div><button className="icon-btn" onClick={onClose} aria-label="Close orders"><X/></button></div>
        <div className="orders-list">
          {error && <div className="form-error">{error}</div>}
          {orders === null && !error && <p className="muted">Loading your orders…</p>}
          {orders?.length === 0 && <div className="empty-cart"><Receipt size={34}/><h3>No orders yet</h3><p>Your orders will show up here.</p><button className="primary-link" onClick={onBrowse}>Browse the menu</button></div>}
          {orders?.map(order => (
            <article className="order-card" key={order.id}>
              <div className="order-top"><div><strong>{order.id}</strong><small>{new Date(order.created_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</small></div><span className={order.status === 'DELIVERED' ? 'badge done' : 'badge'}>{STEPS[order.status_step]}</span></div>
              <ul>{order.items.map(line => <li key={line.product_id}><span>{line.qty} × {line.name}</span><b>{rupees(line.price_paise * line.qty)}</b></li>)}</ul>
              <div className="track">{STEPS.map((label, i) => <div key={label} className={i <= order.status_step ? 'step on' : 'step'}><i/><small>{label}</small></div>)}</div>
              <div className="order-foot"><span>{order.status === 'DELIVERED' ? 'Delivered' : `Arriving in about ${order.eta_minutes} min`}</span><strong>{rupees(order.total_paise)}</strong></div>
              <small className="muted">To: {order.address.address}, {order.address.pincode} · Cash on delivery</small>
            </article>
          ))}
        </div>
      </aside>
    </div>
  )
}
