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
  // True once first-factor (password) auth succeeds for an account with a
  // verified TOTP factor, until the second factor is also verified. While
  // true, user/session/profile are deliberately withheld — see the
  // onAuthStateChange listener in initAuth() for why this can't live solely
  // in login() itself.
  mfaPending: boolean;
  mfaFactorId: string | null;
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
  verifyMfaChallenge: (code: string) => Promise<void>;
  cancelMfaChallenge: () => Promise<void>;
  resetMfaAndContinue: () => Promise<void>;
};

// Local, no-network check (reads claims off the current session) for whether
// the signed-in-at-aal1 user has a verified TOTP factor and therefore needs
// to complete a second-factor challenge before being treated as fully
// authenticated. Only hits the network (listFactors) in the rare case the
// gate is actually needed, to fetch which factor to challenge.
async function getMfaGateStatus(): Promise<{ needsChallenge: boolean; factorId: string | null }> {
  const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (error || !data) return { needsChallenge: false, factorId: null };
  if (data.currentLevel === "aal1" && data.nextLevel === "aal2") {
    const { data: factors } = await supabase.auth.mfa.listFactors();
    const verified = factors?.totp.find((f) => f.status === "verified");
    return { needsChallenge: true, factorId: verified?.id ?? null };
  }
  return { needsChallenge: false, factorId: null };
}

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
  mfaPending: false,
  mfaFactorId: null,

  login: async (email: string, password: string) => {
    try {
      set({ error: null });
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      // Deliberately not setting user/session/profile here even on success —
      // the onAuthStateChange listener (which fires as part of the call
      // above, before this line even runs) is the single source of truth for
      // that, since it also has to handle the MFA gate for every other event
      // type (page-load session restore, token refresh, Google OAuth). See
      // that listener for what happens next: either full sign-in proceeds,
      // or mfaPending flips on and this component's caller should render the
      // second-factor challenge.
    } catch (error) {
      console.error("[Auth] Login error:", error);
      set({ error: error instanceof Error ? error.message : "An unexpected error occurred" });
      toast({ title: "Login failed", description: getAuthErrorMessage(error, "login"), variant: "destructive" });
    }
  },

  verifyMfaChallenge: async (code: string) => {
    const factorId = get().mfaFactorId;
    if (!factorId) throw new Error("No pending two-factor challenge");
    const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({ factorId });
    if (challengeError) throw challengeError;
    const { error: verifyError } = await supabase.auth.mfa.verify({
      factorId,
      challengeId: challenge.id,
      code,
    });
    if (verifyError) throw verifyError;
    // The MFA_CHALLENGE_VERIFIED event from onAuthStateChange picks up from
    // here — session is now aal2, so the listener's gate check passes and it
    // sets user/session, fetches the profile, and syncs the cart itself,
    // exactly like a normal sign-in.
    toast({ title: "Login successful", description: "Welcome back!" });
  },

  cancelMfaChallenge: async () => {
    // A real (aal1) session already exists at this point — signing out
    // clears it so the user returns to a clean login form rather than being
    // stuck mid-challenge for an account that isn't theirs.
    await supabase.auth.signOut().catch(() => {});
    set({ mfaPending: false, mfaFactorId: null, user: null, session: null });
  },

  // Self-service recovery for "I have the right password but lost my
  // authenticator." Reaching this screen already proves password knowledge,
  // which is the same bar every other self-service account action is held
  // to — this isn't a lesser check, just a different one than the TOTP code.
  //
  // This has to go through an edge function rather than calling
  // supabase.auth.mfa.unenroll() directly — Supabase's Auth API rejects
  // unenrolling a *verified* factor from an aal1-only session with
  // "insufficient_aal", specifically to prevent this exact client-side
  // bypass. The removal has to happen server-side via the Admin API, gated
  // by this same aal1 JWT (see self-service-mfa-reset for the actual check).
  resetMfaAndContinue: async () => {
    const factorId = get().mfaFactorId;
    if (!factorId) throw new Error("No pending two-factor challenge");

    const { data, error } = await supabase.functions.invoke("self-service-mfa-reset", {
      body: { factorId },
    });
    if (error) {
      const body = await (error as { context?: { json?: () => Promise<{ error?: string }> } })?.context?.json?.().catch(() => null);
      throw new Error(body?.error || error.message);
    }
    if (data?.error) throw new Error(data.error);

    // The factor was removed server-side — this client's cached JWT still
    // has the old (pre-removal) claims baked in, so a plain getSession()
    // would still show nextLevel: aal2 and re-trigger the gate. Force a
    // refresh to get a JWT that actually reflects the change.
    const { data: { session } } = await supabase.auth.refreshSession();
    set({ mfaPending: false, mfaFactorId: null, user: session?.user ?? null, session });
    if (session?.user) {
      await get().fetchProfile();
      useCartStore.getState().syncForUser(session.user.id);
    }

    toast({
      title: "Two-factor authentication turned off",
      description: "You can set it up again anytime from Account → Security.",
    });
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
      set({ user: null, profile: null, session: null, mfaPending: false, mfaFactorId: null });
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
      // get_own_profile() is a SECURITY DEFINER RPC scoped to auth.uid() —
      // returns the full row for the caller's own profile only. Needed here
      // specifically for forum_banned/terms_version, which authenticated no
      // longer has table-level SELECT on for anyone but the row's owner.
      const { data, error } = await supabase
        .rpc('get_own_profile')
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

// Split out from the onAuthStateChange callback below on purpose — see the
// comment there. Anything that awaits a supabase.auth.* call must run here,
// never directly inside that callback.
async function handleAuthChange(event: string, session: Session | null): Promise<void> {
  const prevUserId = useAuthStore.getState().user?.id;

  // Gate on AAL before granting app-level "signed in" state. This runs for
  // every event type — password sign-in, Google OAuth, page-load session
  // restore, token refresh — so it's the single place this is enforced, not
  // just the password-login form. A session that's only aal1 for an account
  // with a verified TOTP factor must not proceed.
  if (session?.user) {
    const { needsChallenge, factorId } = await getMfaGateStatus();
    if (needsChallenge) {
      useAuthStore.setState({ mfaPending: true, mfaFactorId: factorId, user: null, session: null });
      return;
    }
  }

  useAuthStore.setState({ user: session?.user || null, session, mfaPending: false, mfaFactorId: null });

  if (session?.user) {
    // SIGNED_IN fires on every tab focus (supabase's _recoverAndRefresh re-notifies
    // subscribers even without an actual refresh). Only do work when the user
    // actually changed.
    const userChanged = session.user.id !== prevUserId;
    if (userChanged) {
      useAuthStore.getState().fetchProfile().catch(console.error);
      if (event === "SIGNED_IN" || event === "MFA_CHALLENGE_VERIFIED") {
        useCartStore.getState().syncForUser(session.user.id);
      }
    }
  } else if (event === "SIGNED_OUT") {
    useCartStore.getState().syncForUser(null);
  }
}

// Initialize auth state by subscribing to auth changes
// Fix: Make sure initAuth returns the cleanup function directly, not a Promise
export const initAuth = () => {
  const { data: { subscription } } = supabase.auth.onAuthStateChange(
    (event, session) => {
      // Supabase dispatches this callback while holding an internal auth
      // navigator lock (used to coordinate auth state across tabs) — awaiting
      // any further supabase.auth.* call directly inside it can deadlock for
      // up to 5 seconds, or hang outright. This bit us for real: the AAL
      // check below used to run inline here, and it silently broke sign-in
      // entirely (session would get dropped rather than granted or gated).
      // The fix is Supabase's own documented workaround — defer the actual
      // work with setTimeout(0) so it runs after this callback (and the
      // lock) has returned.
      setTimeout(() => { handleAuthChange(event, session).catch(console.error); }, 0);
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

      // Same AAL gate as the listener above — a persisted session from a
      // browser closed mid-challenge must not silently grant access on reload.
      const { needsChallenge, factorId } = session?.user
        ? await getMfaGateStatus()
        : { needsChallenge: false, factorId: null };

      if (needsChallenge) {
        useAuthStore.setState({ mfaPending: true, mfaFactorId: factorId, user: null, session: null, isLoading: false });
        return;
      }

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
