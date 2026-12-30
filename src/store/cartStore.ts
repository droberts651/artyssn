
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { supabase } from '@/lib/supabaseClient';
import { currentPrice } from '@/lib/sale';
import { priceCart } from '@/lib/deal';

/** Pricing facts for a cart line, reloaded from the database (not persisted). */
type DealInfo = { artistId: string; listPrice: number; percent: number | null };

const priceWithDeals = (items: CartItem[], info: Record<string, DealInfo>) =>
  priceCart(items.map((item) => ({
    id: item.id,
    artistId: info[item.id]?.artistId ?? '',
    quantity: item.quantity,
    listCents: Math.round((info[item.id]?.listPrice ?? item.price) * 100),
    priceCents: Math.round(item.price * 100),
    percent: info[item.id]?.percent,
  })));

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
  dealInfo: Record<string, DealInfo>;
  addItem: (item: CartItem) => void;
  removeItem: (id: string) => void;
  updateQuantity: (id: string, quantity: number) => void;
  clearCart: () => void;
  syncForUser: (userId: string | null) => Promise<void>;
  refreshPrices: () => Promise<void>;
  itemCount: () => number;
  calculateTotal: () => number;
  dealSavings: () => number;
};

// Fire-and-forget DB helpers — mutations update local state immediately,
// then sync to Supabase in the background.
const dbUpsert = (userId: string, item: CartItem) => {
  supabase.from('carts').upsert(
    { user_id: userId, item_id: item.id, name: item.name, price: item.price, quantity: item.quantity, image: item.image, updated_at: new Date().toISOString() },
    { onConflict: 'user_id,item_id' }
  ).then(({ error }) => { if (error) console.error('[cart] upsert failed', error); });
};

const dbDelete = (userId: string, itemId: string) => {
  supabase.from('carts').delete().eq('user_id', userId).eq('item_id', itemId)
    .then(({ error }) => { if (error) console.error('[cart] delete failed', error); });
};

const dbClear = (userId: string) => {
  supabase.from('carts').delete().eq('user_id', userId)
    .then(({ error }) => { if (error) console.error('[cart] clear failed', error); });
};

export const useCartStore = create<CartStore>()(
  persist(
    (set, get) => ({
      items: [],
      _userId: null,
      dealInfo: {},

      addItem: (item: CartItem) => {
        set((state) => {
          const existing = state.items.find((i) => i.id === item.id);
          if (existing) {
            return { items: state.items.map((i) => i.id === item.id ? { ...i, quantity: i.quantity + item.quantity } : i) };
          }
          return { items: [...state.items, item] };
        });
        const { _userId, items } = get();
        if (_userId) {
          const updated = items.find((i) => i.id === item.id);
          if (updated) dbUpsert(_userId, updated);
        }
      },

      removeItem: (id: string) => {
        set((state) => ({ items: state.items.filter((i) => i.id !== id) }));
        const { _userId } = get();
        if (_userId) dbDelete(_userId, id);
      },

      updateQuantity: (id: string, quantity: number) => {
        set((state) => ({ items: state.items.map((i) => i.id === id ? { ...i, quantity } : i) }));
        const { _userId, items } = get();
        if (_userId) {
          const updated = items.find((i) => i.id === id);
          if (updated) dbUpsert(_userId, updated);
        }
      },

      clearCart: () => {
        const { _userId } = get();
        set({ items: [] });
        if (_userId) dbClear(_userId);
      },

      syncForUser: async (userId: string | null) => {
        const { items, _userId } = get();

        if (userId) {
          // Always fetch from DB — this is what makes cross-device sync work.
          const { data: dbRows } = await supabase
            .from('carts')
            .select('item_id, name, price, quantity, image')
            .eq('user_id', userId);

          const dbItems: CartItem[] = (dbRows || []).map((r) => ({
            id: r.item_id,
            name: r.name,
            price: Number(r.price),
            quantity: r.quantity,
            image: r.image || '',
          }));

          if (!_userId && items.length > 0) {
            // Anonymous session had items — merge into the user's DB cart.
            const merged = [...dbItems];
            for (const anonItem of items) {
              const existing = merged.find((i) => i.id === anonItem.id);
              if (existing) {
                existing.quantity += anonItem.quantity;
                dbUpsert(userId, existing);
              } else {
                merged.push(anonItem);
                dbUpsert(userId, anonItem);
              }
            }
            set({ items: merged, _userId: userId });
          } else {
            set({ items: dbItems, _userId: userId });
          }
        } else {
          // Signing out — clear local cart; DB copy is preserved for next login.
          set({ items: [], _userId: null });
        }
      },

      refreshPrices: async () => {
        const ids = get().items.map((i) => i.id);
        if (ids.length === 0) return;
        const { data } = await supabase.from('items').select('id, artist_id, price, sale_price, bogo_percent').in('id', ids);
        if (!data) return;
        set({
          dealInfo: Object.fromEntries(data.map((row) => [
            row.id,
            { artistId: row.artist_id, listPrice: Number(row.price), percent: row.bogo_percent },
          ])),
        });
        const prices = new Map(data.map((row) => [row.id, currentPrice(row)]));
        const changed = get().items
          .filter((i) => prices.has(i.id) && prices.get(i.id) !== i.price)
          .map((i) => ({ ...i, price: prices.get(i.id)! }));
        if (changed.length === 0) return;
        set((state) => ({ items: state.items.map((i) => changed.find((c) => c.id === i.id) ?? i) }));
        const { _userId } = get();
        if (_userId) changed.forEach((item) => dbUpsert(_userId, item));
      },

      itemCount: () => get().items.reduce((total, item) => total + item.quantity, 0),
      calculateTotal: () => priceWithDeals(get().items, get().dealInfo).totalCents / 100,
      dealSavings: () => priceWithDeals(get().items, get().dealInfo).savingsCents / 100,
    }),
    {
      name: 'Artyssn-cart',
      partialize: (state) => ({ items: state.items, _userId: state._userId }),
    }
  )
);
