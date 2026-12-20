export type Food = {
  id: number
  name: string
  description: string
  category: string
  price: number
  rating: number
  time: string
  image: string
  tag?: string
}

export const categories = ['All', 'Burgers', 'Pizza', 'Healthy', 'Desserts', 'Drinks']

export const foods: Food[] = [
  { id: 1, name: 'Classic Smash Burger', description: 'Double patty, cheddar, house sauce', category: 'Burgers', price: 189, rating: 4.8, time: '20–25 min', image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=800', tag: 'Bestseller' },
  { id: 2, name: 'Margherita Pizza', description: 'Fresh basil, mozzarella, tomato', category: 'Pizza', price: 249, rating: 4.7, time: '25–30 min', image: 'https://images.unsplash.com/photo-1579751626657-72bc17010498?w=800' },
  { id: 3, name: 'Rainbow Buddha Bowl', description: 'Avocado, greens, grains, tahini', category: 'Healthy', price: 219, rating: 4.9, time: '15–20 min', image: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=800', tag: 'Fresh pick' },
  { id: 4, name: 'Crispy Chicken Burger', description: 'Crispy chicken, slaw, spicy mayo', category: 'Burgers', price: 209, rating: 4.6, time: '20–25 min', image: 'https://images.unsplash.com/photo-1606755962773-d324e0a13086?w=800' },
  { id: 5, name: 'Chocolate Lava Cake', description: 'Warm chocolate centre, vanilla cream', category: 'Desserts', price: 149, rating: 4.9, time: '15–20 min', image: 'https://images.unsplash.com/photo-1578985545062-69928b1d9587?w=800' },
  { id: 6, name: 'Berry Smoothie', description: 'Strawberry, blueberry, banana', category: 'Drinks', price: 129, rating: 4.5, time: '10–15 min', image: 'https://images.unsplash.com/photo-1502741224143-90386d7f8c82?w=800' },
  { id: 7, name: 'Farmhouse Pizza', description: 'Peppers, onion, olives, mushrooms', category: 'Pizza', price: 289, rating: 4.7, time: '25–30 min', image: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=800', tag: 'Popular' },
  { id: 8, name: 'Paneer Power Bowl', description: 'Tandoori paneer, rice, mint yogurt', category: 'Healthy', price: 199, rating: 4.8, time: '20–25 min', image: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=800' },
]
