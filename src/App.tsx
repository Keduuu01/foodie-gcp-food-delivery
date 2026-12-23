import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, Bike, Check, ChevronDown, Clock3, Heart, Leaf, LogOut, MapPin, Minus, Plus, Receipt, Search, ShoppingBag, SlidersHorizontal, Sparkles, Star, Store, User as UserIcon, X } from 'lucide-react'
import { api, type AppConfig, type MenuItem, type Restaurant } from './api'
import { useAuth } from './auth'
import { categoryEmoji, rupees } from './utils'
import AuthModal from './components/AuthModal'
import CheckoutModal from './components/CheckoutModal'
import OrdersDrawer from './components/OrdersDrawer'

type Cart = Record<string, number>
type ServerCart = { items: { product_id: string; qty: number }[] }

const CART_KEY = 'foodie.cart'
const FAV_KEY = 'foodie.favourites'
const MAX_QTY = 20

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function save(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* storage unavailable */ }
}

const timeLabel = (minutes: number) => `${Math.max(10, minutes - 5)}–${minutes} min`

function App() {
  const [config, setConfig] = useState<AppConfig | null>(null)
  const [menu, setMenu] = useState<MenuItem[]>([])
  const [restaurants, setRestaurants] = useState<Restaurant[]>([])
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [activeCategory, setActiveCategory] = useState('All')
  const [restaurantFilter, setRestaurantFilter] = useState<string | null>(null)
  const [sort, setSort] = useState('recommended')
  const [query, setQuery] = useState('')
  const [cart, setCart] = useState<Cart>(() => load<Cart>(CART_KEY, {}))
  const [favourites, setFavourites] = useState<string[]>(() => load<string[]>(FAV_KEY, []))
  const [cartOpen, setCartOpen] = useState(false)
  const [ordersOpen, setOrdersOpen] = useState(false)
  const [checkoutOpen, setCheckoutOpen] = useState(false)
  const [authMode, setAuthMode] = useState<'signin' | 'signup' | null>(null)
  const [authReason, setAuthReason] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const [synced, setSynced] = useState(false)
  const [notice, setNotice] = useState('')
  const pendingCheckout = useRef(false)
  const noticeTimer = useRef<number | undefined>(undefined)

  const auth = useAuth(config?.apiKey ?? '', config?.projectId ?? '')
  const { user, getToken } = auth

  const flash = useCallback((message: string) => {
    setNotice(message)
    window.clearTimeout(noticeTimer.current)
    noticeTimer.current = window.setTimeout(() => setNotice(''), 4500)
  }, [])

  const loadAll = useCallback(async () => {
    setLoadState('loading')
    try {
      const [cfg, m, r] = await Promise.all([
        api<AppConfig>('/api/config'),
        api<{ items: MenuItem[] }>('/api/menu'),
        api<{ items: Restaurant[] }>('/api/restaurants'),
      ])
      setConfig(cfg); setMenu(m.items); setRestaurants(r.items)
      setLoadState('ready')
    } catch {
      setLoadState('error')
    }
  }, [])

  useEffect(() => { loadAll() }, [loadAll])
  useEffect(() => save(CART_KEY, cart), [cart])
  useEffect(() => save(FAV_KEY, favourites), [favourites])

  const byId = useMemo(() => new Map(menu.map(item => [item.id, item])), [menu])
  const restaurantById = useMemo(() => new Map(restaurants.map(r => [r.id, r])), [restaurants])

  // Drop cart entries for dishes that no longer exist.
  useEffect(() => {
    if (loadState !== 'ready') return
    setCart(current => {
      const kept = Object.fromEntries(Object.entries(current).filter(([id]) => byId.has(id)))
      return Object.keys(kept).length === Object.keys(current).length ? current : kept
    })
  }, [loadState, byId])

  // When a customer signs in, merge the bag from this device with the one saved on their account.
  useEffect(() => {
    if (!user) { setSynced(false); return }
    let live = true
    ;(async () => {
      const token = await getToken()
      if (!token) return
      try {
        const server = await api<ServerCart>('/api/cart', { token })
        if (!live) return
        setCart(current => {
          const merged: Cart = { ...current }
          for (const row of server.items) merged[row.product_id] = Math.min(MAX_QTY, (merged[row.product_id] || 0) + row.qty)
          return merged
        })
      } catch { /* keep the local bag */ }
      if (live) setSynced(true)
    })()
    return () => { live = false }
  }, [user?.uid, getToken]) // eslint-disable-line react-hooks/exhaustive-deps

  // Keep the saved bag up to date while signed in.
  useEffect(() => {
    if (!user || !synced) return
    const timer = window.setTimeout(async () => {
      const token = await getToken()
      if (!token) return
      api('/api/cart', { method: 'PUT', token, body: { items: Object.entries(cart).map(([product_id, qty]) => ({ product_id, qty })) } }).catch(() => undefined)
    }, 600)
    return () => window.clearTimeout(timer)
  }, [cart, synced, user?.uid, getToken]) // eslint-disable-line react-hooks/exhaustive-deps

  const categories = useMemo(() => ['All', ...Array.from(new Set(menu.map(item => item.category)))], [menu])

  const visibleFoods = useMemo(() => {
    const q = query.trim().toLowerCase()
    const rows = menu.filter(item =>
      (activeCategory === 'All' || item.category === activeCategory) &&
      (!restaurantFilter || item.restaurant_id === restaurantFilter) &&
      (!q || item.name.toLowerCase().includes(q) || item.description.toLowerCase().includes(q))
    )
    const sorters: Record<string, (a: MenuItem, b: MenuItem) => number> = {
      rating: (a, b) => b.rating - a.rating,
      'price-asc': (a, b) => a.price_paise - b.price_paise,
      'price-desc': (a, b) => b.price_paise - a.price_paise,
      fastest: (a, b) => a.delivery_minutes - b.delivery_minutes,
    }
    return sorters[sort] ? [...rows].sort(sorters[sort]) : rows
  }, [menu, activeCategory, restaurantFilter, query, sort])

  const cartItems = menu.filter(item => cart[item.id])
  const count = Object.values(cart).reduce((sum, qty) => sum + qty, 0)
  const subtotal = cartItems.reduce((sum, item) => sum + item.price_paise * cart[item.id], 0)
  const freeAbove = config?.freeDeliveryAbovePaise ?? 49900
  const fee = subtotal === 0 || subtotal >= freeAbove ? 0 : config?.deliveryFeePaise ?? 2900

  const updateCart = (item: MenuItem, delta: number) => setCart(current => {
    const qty = Math.min(MAX_QTY, (current[item.id] || 0) + delta)
    const next = { ...current, [item.id]: qty }
    if (qty <= 0) delete next[item.id]
    return next
  })

  const toggleFavourite = (id: string) => setFavourites(current =>
    current.includes(id) ? current.filter(x => x !== id) : [...current, id]
  )

  const openAuth = (mode: 'signin' | 'signup', reason = '') => { setAuthMode(mode); setAuthReason(reason); setMenuOpen(false) }

  const startCheckout = () => {
    setCartOpen(false)
    if (!user) {
      pendingCheckout.current = true
      openAuth('signin', 'Sign in or create an account to place your order. Your bag will be saved.')
      return
    }
    setCheckoutOpen(true)
  }

  const finishAuth = () => {
    setAuthMode(null)
    if (pendingCheckout.current) { pendingCheckout.current = false; setCheckoutOpen(true) }
    else flash('Welcome to Foodie!')
  }

  const signOut = () => {
    auth.signOut()
    setCart({}); setSynced(false); setMenuOpen(false); setOrdersOpen(false); setCheckoutOpen(false)
    flash('You have signed out.')
  }

  const sessionExpired = () => {
    setCheckoutOpen(false)
    pendingCheckout.current = true
    openAuth('signin', 'Your session has expired. Please sign in again to finish your order.')
  }

  const initial = (user?.name || user?.email || '?').trim().charAt(0).toUpperCase()
  const resetFilters = () => { setActiveCategory('All'); setQuery(''); setRestaurantFilter(null); setSort('recommended') }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" aria-label="Foodie home"><span className="brand-mark">f<span>.</span></span><span>Foodie<span className="brand-dot">.</span></span></a>
        <div className="delivery-location"><MapPin size={16}/><span><small>Delivering to</small><strong>Home · Hyderabad</strong></span><ChevronDown size={15}/></div>
        <nav className="desktop-nav"><a className="active" href="#discover">Discover</a><a href="#popular">Popular</a><a href="#why-foodie">Why Foodie</a></nav>
        <div className="header-actions">
          {user ? (
            <div className="account-wrap">
              <button className="icon-btn account-trigger" onClick={() => setMenuOpen(o => !o)} aria-label="Account menu">{initial}</button>
              {menuOpen && <>
                <div className="menu-shield" onClick={() => setMenuOpen(false)}/>
                <div className="account-menu">
                  <div className="account-who"><strong>{user.name || 'Foodie customer'}</strong><small>{user.email}</small></div>
                  <button onClick={() => { setOrdersOpen(true); setMenuOpen(false) }}><Receipt size={15}/> My orders</button>
                  <button onClick={signOut}><LogOut size={15}/> Sign out</button>
                </div>
              </>}
            </div>
          ) : (
            <button className="signin-btn" onClick={() => openAuth('signin')}><UserIcon size={15}/> <span>Sign in</span></button>
          )}
          <button className="cart-button" onClick={() => setCartOpen(true)}><ShoppingBag size={17}/> <span>Cart</span><b>{count}</b></button>
        </div>
      </header>

      <main>
        <section className="hero" id="discover">
          <div className="hero-copy">
            <div className="eyebrow"><Sparkles size={14}/> GOOD FOOD. GOOD MOOD.</div>
            <h1>Your next<br/><em>delicious</em> moment.</h1>
            <p>Discover local favourites and feel-good food, delivered fresh to your door.</p>
            <div className="hero-perks"><span><Bike size={16}/> Fast delivery</span><span><Leaf size={16}/> Fresh picks</span></div>
            <a href="#menu" className="primary-link">Explore the menu <ArrowRight size={17}/></a>
          </div>
          <div className="hero-art">
            <div className="hero-image-wrap"><img src="https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=1000" alt="Fresh gourmet burger with lettuce and tomato"/><div className="floating-rating"><span>★ 4.9</span><small>Loved by foodies</small></div></div>
            <div className="hero-sticker">Made with<br/><strong>love <span>♥</span></strong></div>
            <div className="hero-orbit orbit-one"/><div className="hero-orbit orbit-two"/>
          </div>
          <div className="hero-bottom"><span>01 / FRESHLY MADE</span><span>SCROLL TO EXPLORE ↓</span></div>
        </section>

        <section className="trust-strip"><div><strong>4.8<span>★</span></strong><small>Average food rating</small></div><div><strong>25<span>min</span></strong><small>Average delivery time</small></div><div><strong>₹29<span></span></strong><small>Delivery · free above ₹499</small></div><div className="trust-note">A little joy,<br/><em>in every bite.</em></div></section>

        {restaurants.length > 0 && (
          <section className="restaurants-section">
            <div className="restaurants-head"><h3>Kitchens near you</h3>{restaurantFilter && <button className="link-btn" onClick={() => setRestaurantFilter(null)}>Show all</button>}</div>
            <div className="restaurant-row">
              {restaurants.map(r => (
                <button key={r.id} className={`restaurant-card${restaurantFilter === r.id ? ' active' : ''}${r.is_open ? '' : ' closed'}`} onClick={() => { setRestaurantFilter(restaurantFilter === r.id ? null : r.id); document.getElementById('menu')?.scrollIntoView({ behavior: 'smooth' }) }}>
                  <span className="restaurant-icon"><Store size={18}/></span>
                  <span className="restaurant-info"><strong>{r.name}</strong><small>{r.cuisine}</small><small><Star size={11} fill="currentColor"/> {r.rating} · {timeLabel(r.delivery_minutes)}</small></span>
                  <em>{r.is_open ? 'Open' : 'Closed'}</em>
                </button>
              ))}
            </div>
          </section>
        )}

        <section className="menu-section" id="menu">
          <div className="section-heading"><div><div className="eyebrow dark"><span className="eyebrow-dot"/> THE GOOD STUFF</div><h2>Find your <em>craving.</em></h2><p>Something delicious is just a few taps away.</p></div><div className="menu-tools"><label className="search-box"><Search size={17}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search dishes..."/>{query && <button onClick={() => setQuery('')} aria-label="Clear search"><X size={15}/></button>}</label><select className="sort-select" value={sort} onChange={e => setSort(e.target.value)} aria-label="Sort dishes"><option value="recommended">Recommended</option><option value="rating">Top rated</option><option value="fastest">Fastest delivery</option><option value="price-asc">Price: low to high</option><option value="price-desc">Price: high to low</option></select><button className="filter-btn" onClick={resetFilters}><SlidersHorizontal size={16}/> Reset</button></div></div>
          <div className="category-row">{categories.map(category => <button key={category} className={activeCategory === category ? 'category active' : 'category'} onClick={() => setActiveCategory(category)}>{categoryEmoji[category] ?? '🍽️'} <span>{category}</span></button>)}</div>

          {loadState === 'loading' && <div className="food-grid">{Array.from({ length: 8 }, (_, i) => <article className="food-card skeleton" key={i}><div className="food-photo"/><div className="food-info"><div className="sk-line"/><div className="sk-line short"/></div></article>)}</div>}
          {loadState === 'error' && <div className="empty-state"><span>🍽️</span><h3>We couldn’t load the menu</h3><p>Check your connection and try again.</p><button onClick={loadAll}>Try again</button></div>}

          {loadState === 'ready' && <div className="food-grid" id="popular">{visibleFoods.map(food => {
            const kitchen = restaurantById.get(food.restaurant_id)
            const closed = kitchen ? !kitchen.is_open : false
            const unavailable = !food.available || closed
            return <article className={unavailable ? 'food-card off' : 'food-card'} key={food.id}>
              <div className="food-photo"><img src={food.image} alt={food.name} loading="lazy" onError={e => { e.currentTarget.style.visibility = 'hidden' }}/>{food.tag && <span className="food-tag">{food.tag}</span>}<button className={favourites.includes(food.id) ? 'favourite selected' : 'favourite'} onClick={() => toggleFavourite(food.id)} aria-label="Toggle favourite"><Heart size={17} fill={favourites.includes(food.id) ? 'currentColor' : 'none'}/></button></div>
              <div className="food-info">
                <div className="food-title-row"><h3>{food.name}</h3><span className="rating"><Star size={12} fill="currentColor"/> {food.rating}</span></div>
                <p>{food.description}</p>
                {kitchen && <small className="kitchen-name">{kitchen.name}</small>}
                <div className="food-meta"><span><Clock3 size={13}/>{timeLabel(food.delivery_minutes)}</span><strong>{rupees(food.price_paise)}</strong></div>
                <div className="food-action">{unavailable ? <button className="add-btn" disabled>{closed ? 'Kitchen closed' : 'Unavailable'}</button> : cart[food.id] ? <div className="quantity-control"><button onClick={() => updateCart(food, -1)} aria-label="Remove one"><Minus size={14}/></button><b>{cart[food.id]}</b><button onClick={() => updateCart(food, 1)} aria-label="Add one"><Plus size={14}/></button></div> : <button className="add-btn" onClick={() => updateCart(food, 1)}><Plus size={15}/> Add to cart</button>}</div>
              </div>
            </article>
          })}</div>}
          {loadState === 'ready' && visibleFoods.length === 0 && <div className="empty-state"><span>🥑</span><h3>No bites found</h3><p>Try another search or category.</p><button onClick={resetFilters}>Show all dishes</button></div>}
        </section>

        <section className="promo-section" id="why-foodie"><div className="promo-icon">✳</div><div><span className="eyebrow">A LITTLE EXTRA LOVE</span><h2>Good things come<br/>to those who <em>eat.</em></h2><p>Freshly prepared, thoughtfully packed, and on the way to you.</p></div><div className="promo-side"><div className="promo-badge">FRESH<br/><strong>ALWAYS</strong></div><span>Hungry? Let's fix that.</span></div></section>
      </main>

      <footer><a className="brand footer-brand" href="#"><span className="brand-mark">f<span>.</span></span><span>Foodie<span className="brand-dot">.</span></span></a><span>Made for the love of good food.</span><span>© 2026 Foodie · Hyderabad</span></footer>

      {count > 0 && !cartOpen && <button className="mobile-cart" onClick={() => setCartOpen(true)}><ShoppingBag size={18}/> View your bag <b>{count} items · {rupees(subtotal)}</b><ArrowRight size={17}/></button>}

      {cartOpen && <div className="drawer-backdrop" onClick={() => setCartOpen(false)}><aside className="cart-drawer" onClick={e => e.stopPropagation()}><div className="drawer-head"><div><span className="eyebrow dark">YOUR ORDER</span><h2>Your bag <span>({count})</span></h2></div><button className="icon-btn" onClick={() => setCartOpen(false)} aria-label="Close cart"><X/></button></div>{cartItems.length === 0 ? <div className="empty-cart"><ShoppingBag size={34}/><h3>Your bag is waiting</h3><p>Add something delicious to get started.</p></div> : <><div className="cart-lines">{cartItems.map(food => <div className="cart-line" key={food.id}><img src={food.image} alt=""/><div className="cart-line-info"><strong>{food.name}</strong><small>{rupees(food.price_paise)} each</small><div className="quantity-control"><button onClick={() => updateCart(food, -1)} aria-label="Remove one"><Minus size={13}/></button><b>{cart[food.id]}</b><button onClick={() => updateCart(food, 1)} aria-label="Add one"><Plus size={13}/></button></div></div><strong>{rupees(food.price_paise * cart[food.id])}</strong></div>)}</div><div className="bill">{fee > 0 && <div className="free-hint">Add {rupees(freeAbove - subtotal)} more for free delivery</div>}<div><span>Subtotal</span><strong>{rupees(subtotal)}</strong></div><div><span>Delivery fee</span><strong>{fee === 0 ? 'Free' : rupees(fee)}</strong></div><div className="bill-total"><span>Total</span><strong>{rupees(subtotal + fee)}</strong></div><button className="checkout-btn" onClick={startCheckout}>{user ? 'Continue to checkout' : 'Sign in to checkout'} <ArrowRight size={17}/></button><small className="demo-note">Cash on delivery · pay when your food arrives</small></div></>}</aside></div>}

      {authMode && <AuthModal mode={authMode} reason={authReason} onMode={setAuthMode} onClose={() => { pendingCheckout.current = false; setAuthMode(null) }}
        onSignIn={async (email, password) => { await auth.signIn(email, password); finishAuth() }}
        onSignUp={async (name, email, password, verificationId, code) => { await auth.signUp(name, email, password, verificationId, code); finishAuth() }}
        onSendPhoneCode={auth.sendPhoneCode}
        onReset={auth.resetPassword}/>}

      {checkoutOpen && user && <CheckoutModal user={user} cart={cart} subtotal={subtotal} fee={fee} getToken={getToken}
        onClose={() => setCheckoutOpen(false)} onPlaced={() => setCart({})} onTrack={() => { setCheckoutOpen(false); setOrdersOpen(true) }} onSessionExpired={sessionExpired}/>}

      {ordersOpen && user && <OrdersDrawer getToken={getToken} onClose={() => setOrdersOpen(false)} onBrowse={() => { setOrdersOpen(false); document.getElementById('menu')?.scrollIntoView({ behavior: 'smooth' }) }}/>}

      {notice && <div className="toast"><Check size={17}/>{notice}<button onClick={() => setNotice('')}><X size={14}/></button></div>}
    </div>
  )
}

export default App
