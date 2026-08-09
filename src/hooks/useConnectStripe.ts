import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabaseClient";
import { useAuthStore } from "@/lib/auth";
import { toast } from "@/hooks/use-toast";
import { getErrorMessage } from "@/lib/errorUtils";

// supabase.functions.invoke() throws a generic "Edge Function returned a
// non-2xx status code" on any failure response — the actual { error: "..." }
// body the function sent back is only reachable via error.context. Without
// this, every failure from these three actions shows that same vague message
// no matter what actually went wrong server-side.
async function resolveInvokeError(error: unknown): Promise<Error> {
  try {
    const body = await (error as { context?: { json?: () => Promise<{ error?: string }> } })?.context?.json?.();
    if (typeof body?.error === "string") return new Error(body.error);
  } catch {
    // Body wasn't JSON or context is unavailable — fall through to the raw error.
  }
  return error instanceof Error ? error : new Error(String(error));
}

// Single source of truth for Stripe Connect status + the connect action
// itself, shared by ArtistDashboard and ArtistFinancials so both read the
// same payout_enabled/stripe_connect_id fields and invoke artist-onboarding
// the same way.
export const useConnectStripe = () => {
  const { user, profile } = useAuthStore();
  // Optimistic default true — avoids flashing the "connect Stripe" prompt
  // for an already-connected artist while the fetch is still in flight.
  const [payoutEnabled, setPayoutEnabled] = useState(true);
  const [storeName, setStoreName] = useState<string | null>(null);
  const [isLoadingStatus, setIsLoadingStatus] = useState(true);
  const [isConnectingStripe, setIsConnectingStripe] = useState(false);
  const [isDisconnectingStripe, setIsDisconnectingStripe] = useState(false);
  const [isOpeningStripeDashboard, setIsOpeningStripeDashboard] = useState(false);

  const fetchStatus = useCallback(async () => {
    if (!user) return;
    setIsLoadingStatus(true);
    const { data } = await supabase
      .from("artist_accounts")
      .select("store_name, payout_enabled, stripe_connect_id")
      .eq("user_id", user.id)
      .single();
    setStoreName(data?.store_name || null);
    setPayoutEnabled(data?.payout_enabled === true && !!data?.stripe_connect_id);
    setIsLoadingStatus(false);
  }, [user?.id]);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  // Directly checks Stripe's API and syncs payout_enabled to the DB.
  // Call this when the user returns from Stripe onboarding instead of
  // relying on the async webhook, which may not have arrived yet.
  const syncStripeStatus = useCallback(async () => {
    if (!user) return;
    setIsLoadingStatus(true);
    try {
      const { data } = await supabase.functions.invoke("check-stripe-status", {});
      if (data?.payout_enabled !== undefined) {
        setPayoutEnabled(data.payout_enabled === true);
        setIsLoadingStatus(false);
        return;
      }
    } catch {
      // fall through to DB read
    }
    await fetchStatus();
  }, [user?.id, fetchStatus]);

  const handleConnectStripe = async () => {
    if (!user) return;
    setIsConnectingStripe(true);
    try {
      const { data, error } = await supabase.functions.invoke("artist-onboarding", {
        body: {
          storeName: storeName || profile?.full_name || "My Shop",
          email: user.email,
          url: window.location.origin,
        },
      });
      if (error) throw await resolveInvokeError(error);
      if (data?.error) throw new Error(data.error);
      if (data?.url) window.location.href = data.url;
    } catch (err) {
      toast({ title: "Failed to connect Stripe", description: getErrorMessage(err, "Could not start the Stripe connection. Please try again."), variant: "destructive" });
    } finally {
      setIsConnectingStripe(false);
    }
  };

  const handleDisconnectStripe = async () => {
    if (!user) return;
    setIsDisconnectingStripe(true);
    try {
      const { data, error } = await supabase.functions.invoke("disconnect-stripe", {});
      if (error) throw await resolveInvokeError(error);
      if (data?.error) throw new Error(data.error);
      setPayoutEnabled(false);
      toast({ title: "Stripe account disconnected" });
    } catch (err) {
      toast({ title: "Failed to disconnect Stripe", description: getErrorMessage(err, "Please try again."), variant: "destructive" });
    } finally {
      setIsDisconnectingStripe(false);
    }
  };

  // Generates a fresh, single-use link into the artist's own Stripe Express
  // Dashboard and opens it in a new tab. Must be requested fresh every time —
  // these links can't be cached or reused.
  const handleOpenStripeDashboard = async () => {
    if (!user) return;
    setIsOpeningStripeDashboard(true);
    try {
      const { data, error } = await supabase.functions.invoke("stripe-dashboard-link", {});
      if (error) throw await resolveInvokeError(error);
      if (data?.error) throw new Error(data.error);
      if (data?.url) window.open(data.url, "_blank", "noopener,noreferrer");
    } catch (err) {
      toast({ title: "Couldn't open Stripe dashboard", description: getErrorMessage(err, "Please try again."), variant: "destructive" });
    } finally {
      setIsOpeningStripeDashboard(false);
    }
  };

  return { payoutEnabled, isLoadingStatus, isConnectingStripe, isDisconnectingStripe, isOpeningStripeDashboard, handleConnectStripe, handleDisconnectStripe, handleOpenStripeDashboard, refetchStripeStatus: fetchStatus, syncStripeStatus };
};
