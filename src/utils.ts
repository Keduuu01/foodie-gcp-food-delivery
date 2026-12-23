export const rupees = (paise: number) => {
  const value = paise / 100
  return '₹' + (Number.isInteger(value) ? value.toLocaleString('en-IN') : value.toFixed(2))
}

export const categoryEmoji: Record<string, string> = {
  All: '✦', Burgers: '🍔', Pizza: '🍕', Healthy: '🥗', Desserts: '🍰', Drinks: '🥤', Biryani: '🍛', Indian: '🍲',
}

export const PHONE_RE = /^[6-9]\d{9}$/
export const PINCODE_RE = /^\d{6}$/
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
