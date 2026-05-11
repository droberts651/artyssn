
import { createClient } from '@supabase/supabase-js';

// Use the values directly from our Supabase config
const supabaseUrl = "https://xxlqgljqtwmygexgwmny.supabase.co";
const supabaseAnonKey = "sb_publishable_nekxdS2hKT3BVoz3-JhY3g_5CKFoED2";

// Create and export the Supabase client
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: localStorage,
    persistSession: true,
    autoRefreshToken: true,
  }
});
