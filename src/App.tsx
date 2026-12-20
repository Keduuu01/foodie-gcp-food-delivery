import { useMemo, useState } from 'react'
import { Apple, ArrowRight, Bike, Check, ChevronDown, Clock3, Heart, Leaf, MapPin, Minus, Plus, Search, ShoppingBag, SlidersHorizontal, Sparkles, Star, Trash2, X } from 'lucide-react'
import { categories, foods, type Food } from './data/menu'

type Cart = Record<number, number>

function App() {
  const [activeCategory, setActiveCategory] = useState('All')
  const [query, setQuery] = useState('')
  const [cart, setCart] = useState<Cart>({})
  const [favourites, setFavourites] = useState<number[]>([])
  const [cartOpen, setCartOpen] = useState(false)
  const [notice, setNotice] = useState('')

  const visibleFoods = useMemo(() => foods.filter(food =>
    (activeCategory === 'All' || food.category === activeCategory) &&
    (food.name.toLowerCase().includes(query.toLowerCase()) || food.description.toLowerCase().includes(query.toLowerCase()))
  ), [activeCategory, query])

  const cartItems = foods.filter(food => cart[food.id])
  const count = Object.values(cart).reduce((sum, qty) => sum + qty, 0)
  const subtotal = cartItems.reduce((sum, food) => sum + food.price * cart[food.id], 0)

  const updateCart = (food: Food, delta: number) => setCart(current => {
    const next = { ...current, [food.id]: (current[food.id] || 0) + delta }
    if (next[food.id] <= 0) delete next[food.id]
    return next
  })

  const toggleFavourite = (id: number) => setFavourites(current =>
    current.includes(id) ? current.filter(item => item !== id) : [...current, id]
  )

  const checkout = () => {
    setNotice('Checkout is a demo. Order APIs and payment integration are planned for the next phase.')
    setCartOpen(false)
    window.setTimeout(() => setNotice(''), 4500)
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" aria-label="Foodie home"><span className="brand-mark">f<span>.</span></span><span>Foodie<span className="brand-dot">.</span></span></a>
        <div className="delivery-location"><MapPin size={16}/><span><small>Delivering to</small><strong>Home · Hyderabad</strong></span><ChevronDown size={15}/></div>
        <nav className="desktop-nav"><a className="active" href="#discover">Discover</a><a href="#popular">Popular</a><a href="#why-foodie">Why Foodie</a></nav>
        <div className="header-actions"><button className="icon-btn account-btn" aria-label="Account">👤</button><button className="cart-button" onClick={() => setCartOpen(true)}><ShoppingBag size={17}/> <span>Cart</span><b>{count}</b></button></div>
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

        <section className="trust-strip"><div><strong>4.8<span>★</span></strong><small>Average food rating</small></div><div><strong>25<span>min</span></strong><small>Average delivery time</small></div><div><strong>100<span>%</span></strong><small>Good mood guaranteed</small></div><div className="trust-note">A little joy,<br/><em>in every bite.</em></div></section>

        <section className="menu-section" id="menu">
          <div className="section-heading"><div><div className="eyebrow dark"><span className="eyebrow-dot"/> THE GOOD STUFF</div><h2>Find your <em>craving.</em></h2><p>Something delicious is just a few taps away.</p></div><div className="menu-tools"><label className="search-box"><Search size={17}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search dishes..."/>{query && <button onClick={() => setQuery('')} aria-label="Clear search"><X size={15}/></button>}</label><button className="filter-btn" onClick={() => {setActiveCategory('All');setQuery('')}}><SlidersHorizontal size={16}/> Reset</button></div></div>
          <div className="category-row">{categories.map((category, index) => <button key={category} className={activeCategory === category ? 'category active' : 'category'} onClick={() => setActiveCategory(category)}>{index === 0 ? '✦' : ['','🍔','🍕','🥗','🍰','🥤'][index]} <span>{category}</span></button>)}</div>
          <div className="food-grid" id="popular">{visibleFoods.map(food => <article className="food-card" key={food.id}><div className="food-photo"><img src={food.image} alt={food.name} loading="lazy"/>{food.tag && <span className="food-tag">{food.tag}</span>}<button className={favourites.includes(food.id) ? 'favourite selected' : 'favourite'} onClick={() => toggleFavourite(food.id)} aria-label="Toggle favourite"><Heart size={17} fill={favourites.includes(food.id) ? 'currentColor' : 'none'}/></button></div><div className="food-info"><div className="food-title-row"><h3>{food.name}</h3><span className="rating"><Star size={12} fill="currentColor"/> {food.rating}</span></div><p>{food.description}</p><div className="food-meta"><span><Clock3 size={13}/>{food.time}</span><strong>₹{food.price}</strong></div><div className="food-action">{cart[food.id] ? <div className="quantity-control"><button onClick={() => updateCart(food, -1)} aria-label="Remove one"><Minus size={14}/></button><b>{cart[food.id]}</b><button onClick={() => updateCart(food, 1)} aria-label="Add one"><Plus size={14}/></button></div> : <button className="add-btn" onClick={() => updateCart(food, 1)}><Plus size={15}/> Add to cart</button>}</div></div></article>)}</div>
          {visibleFoods.length === 0 && <div className="empty-state"><span>🥑</span><h3>No bites found</h3><p>Try another search or category.</p><button onClick={() => {setQuery('');setActiveCategory('All')}}>Show all dishes</button></div>}
        </section>

        <section className="promo-section" id="why-foodie"><div className="promo-icon">✳</div><div><span className="eyebrow">A LITTLE EXTRA LOVE</span><h2>Good things come<br/>to those who <em>eat.</em></h2><p>Freshly prepared, thoughtfully packed, and on the way to you.</p></div><div className="promo-side"><div className="promo-badge">FRESH<br/><strong>ALWAYS</strong></div><span>Hungry? Let's fix that.</span></div></section>
      </main>

      <footer><a className="brand footer-brand" href="#"><span className="brand-mark">f<span>.</span></span><span>Foodie<span className="brand-dot">.</span></span></a><span>Made for the love of good food.</span><span>© 2026 Foodie. Demo experience.</span></footer>

      {count > 0 && !cartOpen && <button className="mobile-cart" onClick={() => setCartOpen(true)}><ShoppingBag size={18}/> View your bag <b>{count} items · ₹{subtotal}</b><ArrowRight size={17}/></button>}
      {cartOpen && <div className="drawer-backdrop" onClick={() => setCartOpen(false)}><aside className="cart-drawer" onClick={e => e.stopPropagation()}><div className="drawer-head"><div><span className="eyebrow dark">YOUR ORDER</span><h2>Your bag <span>({count})</span></h2></div><button className="icon-btn" onClick={() => setCartOpen(false)} aria-label="Close cart"><X/></button></div>{cartItems.length === 0 ? <div className="empty-cart"><ShoppingBag size={34}/><h3>Your bag is waiting</h3><p>Add something delicious to get started.</p></div> : <><div className="cart-lines">{cartItems.map(food => <div className="cart-line" key={food.id}><img src={food.image} alt=""/><div className="cart-line-info"><strong>{food.name}</strong><small>₹{food.price} each</small><div className="quantity-control"><button onClick={() => updateCart(food,-1)}><Minus size={13}/></button><b>{cart[food.id]}</b><button onClick={() => updateCart(food,1)}><Plus size={13}/></button></div></div><strong>₹{food.price * cart[food.id]}</strong></div>)}</div><div className="bill"><div><span>Subtotal</span><strong>₹{subtotal}</strong></div><div><span>Delivery fee</span><strong>₹29</strong></div><div className="bill-total"><span>Total</span><strong>₹{subtotal + 29}</strong></div><button className="checkout-btn" onClick={checkout}>Continue to checkout <ArrowRight size={17}/></button><small className="demo-note">Demo only · No payment will be taken</small></div></>}</aside></div>}
      {notice && <div className="toast"><Check size={17}/>{notice}<button onClick={() => setNotice('')}><X size={14}/></button></div>}
    </div>
  )
}

export default App
