
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type CartItem = {
  id: string;
  name: string;
  price: number;
  quantity: number;
  image: string;
};

type CartStore = {
  items: CartItem[];
  _userId: string | null;
  addItem: (item: CartItem) => void;
  removeItem: (id: string) => void;
  updateQuantity: (id: string, quantity: number) => void;
  clearCart: () => void;
  syncForUser: (userId: string | null) => void;
  itemCount: () => number;
  calculateTotal: () => number;
};

const USER_CART_KEY = (id: string) => `Artyssn-cart-user-${id}`;

export const useCartStore = create<CartStore>()(
  persist(
    (set, get) => ({
      items: [],
      _userId: null,

      addItem: (item: CartItem) => set((state) => {
        const existingItem = state.items.find((i) => i.id === item.id);
        if (existingItem) {
          return {
            items: state.items.map((i) =>
              i.id === item.id
                ? { ...i, quantity: i.quantity + item.quantity }
                : i
            ),
          };
        }
        return { items: [...state.items, item] };
      }),

      removeItem: (id: string) => set((state) => ({
        items: state.items.filter((item) => item.id !== id),
      })),

      updateQuantity: (id: string, quantity: number) => set((state) => ({
        items: state.items.map((item) =>
          item.id === id ? { ...item, quantity } : item
        ),
      })),

      clearCart: () => set({ items: [] }),

      syncForUser: (userId: string | null) => {
        const { items, _userId } = get();

        if (userId) {
          // Same user (e.g. page refresh) — nothing to do
          if (_userId === userId) return;

          // A different authenticated user was previously tracked — save their cart
          if (_userId) {
            localStorage.setItem(USER_CART_KEY(_userId), JSON.stringify(items));
          }

          const saved = localStorage.getItem(USER_CART_KEY(userId));
          const savedItems: CartItem[] = saved ? (JSON.parse(saved) as CartItem[]) : [];

          if (!_userId && items.length > 0) {
            // Anonymous session had items — merge into the user's saved cart
            const merged = [...savedItems];
            for (const anonItem of items) {
              const existing = merged.find((i) => i.id === anonItem.id);
              if (existing) {
                existing.quantity += anonItem.quantity;
              } else {
                merged.push(anonItem);
              }
            }
            set({ items: merged, _userId: userId });
          } else {
            set({ items: savedItems, _userId: userId });
          }
        } else {
          // Signing out — save this user's cart then clear
          if (_userId) {
            localStorage.setItem(USER_CART_KEY(_userId), JSON.stringify(items));
          }
          set({ items: [], _userId: null });
        }
      },

      itemCount: () => get().items.reduce((total, item) => total + item.quantity, 0),

      calculateTotal: () =>
        get().items.reduce((total, item) => total + item.price * item.quantity, 0),
    }),
    {
      name: 'Artyssn-cart',
      partialize: (state) => ({ items: state.items, _userId: state._userId }),
    }
  )
);
