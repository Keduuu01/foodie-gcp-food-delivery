export type MenuItem = {
  id: string
  restaurant_id: string
  name: string
  description: string
  category: string
  price_paise: number
  rating: number
  delivery_minutes: number
  image: string
  tag?: string
  available: boolean
}

export type Restaurant = {
  id: string
  name: string
  cuisine: string
  rating: number
  delivery_minutes: number
  is_open: boolean
}

export type Details = { name: string; phone: string; address: string; pincode: string }

export type OrderLine = { product_id: string; name: string; price_paise: number; qty: number; image?: string }

export type Order = {
  id: string
  items: OrderLine[]
  subtotal_paise: number
  delivery_fee_paise: number
  total_paise: number
  status: string
  status_step: number
  eta_minutes: number
  created_at: string
  address: Details
}

export type AppConfig = { apiKey: string; projectId: string; deliveryFeePaise: number; freeDeliveryAbovePaise: number }

export type PlacedOrder = { order_id: string; total_paise: number; email: string; eta_minutes: number }

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

export async function api<T>(path: string, opts: { method?: string; body?: unknown; token?: string | null } = {}): Promise<T> {
  const headers: Record<string, string> = {}
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json'
  if (opts.token) headers['X-User-Token'] = opts.token
  let res: Response
  try {
    res = await fetch(path, {
      method: opts.method ?? 'GET',
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    })
  } catch {
    throw new ApiError('Network problem. Check your connection and try again.', 0)
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(data.message ?? 'Something went wrong. Please try again.', res.status)
  return data as T
}
