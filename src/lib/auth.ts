import { supabase } from "./supabaseClient";
import { User, Session, Provider } from "@supabase/supabase-js";
import { create } from "zustand";
import { toast } from "@/components/ui/use-toast";
import { useCartStore } from "@/store/cartStore";

type UserRole = "admin" | "artist" | "customer";

export type UserProfile = {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  role: UserRole;
  is_bio_published: boolean;
  forum_banned: boolean;
  terms_version: number | null;
};

export type AuthState = {
  user: User | null;
  profile: UserProfile | null;
  session: Session | null;
  isLoading: boolean;
  error: string | null;
};

export type AuthActions = {
  login: (email: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signup: (email: string, password: string, role: UserRole, full_name: string) => Promise<void>;
  logout: () => Promise<void>;
  fetchProfile: () => Promise<void>;
  isAdmin: () => boolean;
  isArtist: () => boolean;
  isCustomer: () => boolean;
};

function getAuthErrorMessage(error: unknown, context: "login" | "signup" | "logout" | "google"): string {
  const msg = error instanceof Error ? error.message : "";
  if (msg.includes("fetch") || msg.includes("network") || msg.toLowerCase().includes("network")) {
    return "Network error. Please check your connection and try again.";
  }
  if (context === "login") {
    if (msg.includes("Invalid login credentials")) return "Invalid email or password. Please try again.";
    if (msg.includes("Email not confirmed")) return "Please confirm your email address before logging in.";
    if (msg.includes("Too many requests")) return "Too many login attempts. Please wait a moment and try again.";
  }
  if (context === "signup") {
    if (msg.includes("already registered") || msg.includes("already been registered")) return "An account with this email already exists.";
    if (msg.includes("Password should")) return "Password must be at least 6 characters.";
    if (msg.includes("valid email")) return "Please enter a valid email address.";
  }
  if (context === "google") {
    if (msg.includes("provider")) return "Google sign-in is not enabled. Please use email and password.";
  }
  return "An unexpected error occurred. Please try again.";
}

// Create store for auth state
export const useAuthStore = create<AuthState & AuthActions>((set, get) => ({
  user: null,
  profile: null,
  session: null,
  isLoading: true,
  error: null,

  login: async (email: string, password: string) => {
    try {
      set({ error: null });
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      set({ user: data.user, session: data.session });
      await get().fetchProfile();
      toast({ title: "Login successful", description: "Welcome back!" });
    } catch (error) {
      console.error("[Auth] Login error:", error);
      set({ error: error instanceof Error ? error.message : "An unexpected error occurred" });
      toast({ title: "Login failed", description: getAuthErrorMessage(error, "login"), variant: "destructive" });
    }
  },

  signInWithGoogle: async () => {
    try {
      set({ error: null });
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: `${window.location.origin}/auth/callback` },
      });
      if (error) throw error;
      toast({ title: "Redirecting to Google", description: "Please complete the authentication process." });
    } catch (error) {
      console.error("[Auth] Google sign-in error:", error);
      set({ error: error instanceof Error ? error.message : "An unexpected error occurred" });
      toast({ title: "Google login failed", description: getAuthErrorMessage(error, "google"), variant: "destructive" });
    }
  },

  signup: async (email: string, password: string, role: UserRole, full_name: string) => {
    try {
      set({ error: null });
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name,
            role,
          },
        },
      });

      if (error) throw error;
      set({ user: data.user, session: data.session });
      await get().fetchProfile();
      
      toast({
        title: "Registration successful",
        description: "Your account has been created successfully.",
      });
    } catch (error) {
      console.error("[Auth] Signup error:", error);
      set({ error: error instanceof Error ? error.message : "An unexpected error occurred" });
      toast({ title: "Registration failed", description: getAuthErrorMessage(error, "signup"), variant: "destructive" });
    }
  },

  logout: async () => {
    try {
      set({ error: null });
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      set({ user: null, profile: null, session: null });
      toast({ title: "Logout successful", description: "You have been logged out." });
    } catch (error) {
      console.error("[Auth] Logout error:", error);
      set({ error: error instanceof Error ? error.message : "An unexpected error occurred" });
      toast({ title: "Logout failed", description: getAuthErrorMessage(error, "logout"), variant: "destructive" });
    }
  },

  fetchProfile: async () => {
    const { user } = get();
    if (!user) return;

    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, avatar_url, role, is_bio_published, forum_banned, terms_version')
        .eq('id', user.id)
        .single();

      if (error) {
        console.error('Error fetching profile:', error);
        return;
      }

      if (data) {
        set({
          profile: {
            id: data.id,
            full_name: data.full_name,
            avatar_url: data.avatar_url,
            role: data.role,
            is_bio_published: data.is_bio_published ?? false,
            forum_banned: data.forum_banned ?? false,
            terms_version: data.terms_version ?? null,
          }
        });
      }
    } catch (error) {
      console.error('Profile fetch error:', error);
    }
  },

  isAdmin: () => {
    const { profile } = get();
    return profile?.role === 'admin';
  },

  isArtist: () => {
    const { profile } = get();
    return profile?.role === 'artist';
  },

  isCustomer: () => {
    const { profile } = get();
    return profile?.role === 'customer';
  }
}));

// Initialize auth state by subscribing to auth changes
// Fix: Make sure initAuth returns the cleanup function directly, not a Promise
export const initAuth = () => {
  const { data: { subscription } } = supabase.auth.onAuthStateChange(
    async (event, session) => {
      const prevUserId = useAuthStore.getState().user?.id;
      useAuthStore.setState({ user: session?.user || null, session });

      if (session?.user) {
        // SIGNED_IN fires on every tab focus (supabase's _recoverAndRefresh re-notifies
        // subscribers even without an actual refresh). The callback is awaited by supabase
        // while it holds the auth navigator lock, so any supabase request here would
        // deadlock for up to 5 seconds. Only do work when the user actually changed.
        const userChanged = session.user.id !== prevUserId;
        if (userChanged) {
          useAuthStore.getState().fetchProfile().catch(console.error);
          if (event === "SIGNED_IN") {
            useCartStore.getState().syncForUser(session.user.id);
          }
        }
      } else if (event === "SIGNED_OUT") {
        useCartStore.getState().syncForUser(null);
      }
    }
  );

  (async () => {
    try {
      // Race getSession() against a 10-second timeout. supabase-js awaits an
      // internal initializePromise that can hang indefinitely if a token-refresh
      // request is aborted or stalled — the race guarantees isLoading resolves.
      const timeout = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("getSession timeout")), 10000)
      );
      const { data: { session } } = await Promise.race([
        supabase.auth.getSession(),
        timeout,
      ]);

      useAuthStore.setState({
        user: session?.user || null,
        session,
        isLoading: false,
      });

      if (session?.user) {
        await useAuthStore.getState().fetchProfile();
        useCartStore.getState().syncForUser(session.user.id);
      }
    } catch {
      // Timeout or any other error — treat as logged-out so the UI unblocks.
      useAuthStore.setState({ user: null, session: null, isLoading: false });
    }
  })();

  return () => {
    subscription.unsubscribe();
  };
};
