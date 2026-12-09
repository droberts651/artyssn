
import { useState, useEffect } from "react";
import { useNavigate, useLocation, Link } from "react-router-dom";
import { useAuthStore } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { ArrowRight, User, Lock, Mail, ShieldCheck, Loader2 } from "lucide-react";
import { FcGoogle } from "react-icons/fc";
import { supabase } from "@/lib/supabaseClient";
import { authQuotes } from "@/data/authQuotes";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { toast } from "@/hooks/use-toast";
import { getErrorMessage } from "@/lib/errorUtils";
import { filterToPublishedShops } from "@/lib/shopVisibility";
import { getPendingInviteCode, upgradeProfileToArtist } from "@/lib/artistInvite";
import { useArtistSignupMode } from "@/hooks/useArtistSignupMode";

// Backend (Supabase provider config, OAuth credentials, AuthCallback.tsx's
// invite-code handling) is fully built and stays in place — this only hides
// the UI entry point. Flip to true to re-enable the button below.
const GOOGLE_AUTH_ENABLED = false; // Re-enable once custom domain / branding decision is finalized — see Aug 2026 discussion

type PanelItem = {
  id: string;
  image_url: string;
  title: string | null;
  artist_id: string;
  artistName: string | null;
};

const AuthPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { mode: artistSignupMode, isLoading: artistSignupModeLoading } = useArtistSignupMode();
  const { login, signup, signInWithGoogle, profile, mfaPending, verifyMfaChallenge, cancelMfaChallenge, requestMfaReset, fetchProfile } = useAuthStore();
  const [mfaCode, setMfaCode] = useState("");
  const [isVerifyingMfa, setIsVerifyingMfa] = useState(false);
  const [isCancelingMfa, setIsCancelingMfa] = useState(false);
  const [isResettingMfa, setIsResettingMfa] = useState(false);
  const [mfaResetRequested, setMfaResetRequested] = useState(false);
  const urlRole = new URLSearchParams(location.search).get("role");
  const hasValidInvite =
    urlRole === "artist" &&
    !!sessionStorage.getItem("artyssn_invite_code");
  const [activeTab, setActiveTab] = useState<string>(urlRole === "artist" ? "signup" : "login");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [panelItem, setPanelItem] = useState<PanelItem | null>(null);
  const [quote] = useState(() => authQuotes[Math.floor(Math.random() * authQuotes.length)]);

  useEffect(() => {
    // Guards against StrictMode's dev-only double-invoke (mount → unmount → remount),
    // which would otherwise fire this fetch twice and flash two different random
    // images in quick succession as each pick resolves.
    let cancelled = false;
    const fetchImage = async () => {
      try {
        const { data } = await supabase
          .from("items")
          .select(`
            id,
            image_url,
            title,
            artist_id,
            profiles:artist_id ( full_name, artist_accounts ( store_name, hero_opt_out ) )
          `)
          .eq("status", "active")
          .eq("is_addon", false)
          .not("image_url", "is", null)
          .limit(50);
        if (cancelled) return;
        // Same public-shop gate used everywhere else an artist's items are shown to
        // someone who isn't them (ArtistsPage, browse/category pages, ...) — items.artist_id
        // has no FK to artist_accounts, so publish/break status isn't something the query
        // above can filter on directly.
        const published = await filterToPublishedShops((data || []) as any[]);
        if (cancelled) return;
        const eligible = published.filter((item: any) => {
          const acct = item.profiles?.artist_accounts;
          const heroOptOut = Array.isArray(acct) ? acct[0]?.hero_opt_out : acct?.hero_opt_out;
          return heroOptOut !== true;
        });
        if (eligible.length > 0) {
          const random = eligible[Math.floor(Math.random() * eligible.length)] as any;
          setPanelItem({
            id: random.id,
            image_url: random.image_url,
            title: random.title || null,
            artist_id: random.artist_id,
            artistName:
              random.profiles?.artist_accounts?.store_name ||
              random.profiles?.full_name ||
              null,
          });
        }
      } catch {
        // leave panelItem null — box stays as subtle placeholder
      }
    };
    fetchImage();
    return () => { cancelled = true; };
  }, []);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [signupEmail, setSignupEmail] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<"artist" | "customer">(hasValidInvite ? "artist" : "customer");

  useEffect(() => {
    if (urlRole !== "artist" || artistSignupModeLoading) return;
    setRole(hasValidInvite || artistSignupMode === "open" ? "artist" : "customer");
  }, [urlRole, hasValidInvite, artistSignupMode, artistSignupModeLoading]);

  // Only allow internal paths as redirect targets to prevent open-redirect.
  // Must be a single leading slash — "//evil.com" and "/\evil.com" both pass a
  // plain startsWith("/") check but browsers/react-router can resolve them as
  // protocol-relative URLs to an external host.
  const rawRedirect = new URLSearchParams(location.search).get("redirect");
  const redirectTo = rawRedirect && /^\/(?!\/|\\)/.test(rawRedirect) ? rawRedirect : null;

  // Redirect once profile is loaded after login/signup.
  // Honor ?redirect= first; fall back to role-based destination.
  useEffect(() => {
    if (profile) {
      if (profile.role === "customer" && urlRole === "artist" && artistSignupModeLoading) return;
      if (redirectTo) {
        navigate(redirectTo);
        return;
      }
      if (profile.role === "artist") {
        navigate("/artist/dashboard");
      } else if (profile.role === "admin") {
        navigate("/admin/dashboard");
      } else if (hasValidInvite || (artistSignupMode === "open" && urlRole === "artist")) {
        // Invitees and open-signup applicants both accept the artist agreement before conversion.
        navigate("/artist/agreement");
      } else {
        navigate("/");
      }
    }
  }, [profile, navigate, redirectTo, hasValidInvite, artistSignupMode, artistSignupModeLoading, urlRole]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await login(loginEmail, loginPassword);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyMfa = async () => {
    if (mfaCode.length !== 6) return;
    setIsVerifyingMfa(true);
    try {
      await verifyMfaChallenge(mfaCode);
      // Success: the store's onAuthStateChange listener picks up the
      // MFA_CHALLENGE_VERIFIED event and sets user/session/profile itself —
      // the redirect effect above fires once `profile` comes through.
    } catch (err) {
      toast({ title: "That code didn't work", description: getErrorMessage(err, "Double-check the code and try again."), variant: "destructive" });
      setMfaCode("");
    } finally {
      setIsVerifyingMfa(false);
    }
  };

  const handleCancelMfa = async () => {
    setIsCancelingMfa(true);
    try {
      await cancelMfaChallenge();
      setMfaCode("");
    } finally {
      setIsCancelingMfa(false);
    }
  };

  const handleLostAuthenticator = async () => {
    setIsResettingMfa(true);
    try {
      await requestMfaReset();
      // Doesn't complete sign-in — only emails a confirmation link. Swap to a
      // "check your email" state rather than treating this like a successful
      // login; the user still needs to click that link, then come back and
      // sign in again (with no MFA prompt, since the factor will be gone).
      setMfaResetRequested(true);
    } catch (err) {
      toast({ title: "Couldn't request two-factor reset", description: getErrorMessage(err, "Please try again."), variant: "destructive" });
    } finally {
      setIsResettingMfa(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();

    const pendingInviteCode = getPendingInviteCode();
    if (role === "artist" && !pendingInviteCode && artistSignupMode !== "open") {
      navigate("/artist/invite");
      return;
    }

    setIsSubmitting(true);
    try {
      // The role passed here is no longer trusted server-side (handle_new_user
      // always creates a customer, regardless of what's in signup metadata —
      // that metadata used to be exactly how a raw signUp() call could get a
      // fully-functional artist account with no invite code at all). Every
      // signup becomes a customer first; the block below is the only real
      // path to becoming an artist, same server-validated RPC used everywhere
      // else this can happen (ArtistAgreementPage, Google OAuth).
      const emailRedirectTo = role === "artist" && !pendingInviteCode && artistSignupMode === "open"
        ? `${window.location.origin}/auth/callback?artist_signup=open`
        : undefined;
      await signup(signupEmail, signupPassword, role, fullName, emailRedirectTo);

      if (role === "artist" && useAuthStore.getState().user && pendingInviteCode) {
        try {
          await upgradeProfileToArtist(pendingInviteCode);
          await fetchProfile();
        } catch (err) {
          toast({
            title: "Account created, but we couldn't apply your artist invite",
            description: getErrorMessage(err, "You're signed in as a customer for now — retry from your invite link, or contact support."),
            variant: "destructive",
          });
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setIsSubmitting(true);
    try {
      await signInWithGoogle();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-neutral-200 py-12">
        <div className="container-custom max-w-3xl mx-auto">
          <div className="bg-white rounded-lg shadow-lg overflow-hidden">
            <div className="grid md:grid-cols-2">
              {/* Login image side */}
              <div className="hidden md:block bg-[#1A4A5C] p-10 relative">
                <div className="relative z-10 h-full flex flex-col justify-between">
                  <div>
                    <h2 className="text-2xl font-bold text-white mb-2">Welcome to Artyssn</h2>
                    <p className="text-white/70 text-sm">
                      Join our community of artists and craft enthusiasts
                    </p>
                  </div>

                  {panelItem ? (
                    <Link
                      to={`/product/${panelItem.id}`}
                      className="my-6 rounded-xl overflow-hidden shadow-lg flex-1 min-h-[200px] max-h-64 block group relative"
                      tabIndex={-1}
                    >
                      <img
                        src={panelItem.image_url}
                        alt={panelItem.title || "Handmade craft"}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                      {/* Hover overlay — desktop only */}
                      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors duration-300 flex items-end">
                        <div className="w-full px-4 pb-4 translate-y-2 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 transition-all duration-300">
                          {panelItem.title && (
                            <p className="text-white text-sm font-medium truncate">{panelItem.title}</p>
                          )}
                          {panelItem.artistName && (
                            <p className="text-white/70 text-xs">by {panelItem.artistName}</p>
                          )}
                        </div>
                      </div>
                    </Link>
                  ) : (
                    <div className="my-6 rounded-xl overflow-hidden shadow-lg flex-1 min-h-[200px] max-h-64 bg-white/10 animate-pulse" />
                  )}

                  {/* Subtle always-visible link below image on desktop for discoverability */}
                  {panelItem && (
                    <p className="hidden md:block text-white/40 text-xs mb-4 -mt-4">
                      <Link to="/browse" className="hover:text-white/60 transition-colors">
                        Browse handmade goods →
                      </Link>
                    </p>
                  )}

                  <div className="border-l-2 border-white/30 pl-4">
                    <p className="text-white/80 text-sm italic leading-relaxed">
                      "{quote}"
                    </p>
                  </div>
                </div>
              </div>

              {/* Mobile fallback — the desktop image panel above is hidden below md, so show a text link instead */}
              {panelItem && (
                <div className="md:hidden px-8 pt-6 -mb-2">
                  <Link
                    to={`/product/${panelItem.id}`}
                    className="text-[#4A90A4] text-xs hover:underline"
                  >
                    Browse handmade goods →
                  </Link>
                </div>
              )}

              {/* Auth form side */}
              <div className="p-8 md:p-12">
                {mfaPending ? (
                  mfaResetRequested ? (
                  <div className="space-y-6">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-lg bg-[#EEF5F8] flex items-center justify-center flex-shrink-0">
                        <ShieldCheck size={18} className="text-[#4A90A4]" />
                      </div>
                      <div>
                        <h2 className="font-semibold text-gray-800">Check your email</h2>
                        <p className="text-sm text-gray-500 mt-0.5">
                          We sent a link to confirm turning off two-factor authentication. It's valid for 15 minutes — click it, then come back and sign in again.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setMfaResetRequested(false)}
                        className="text-sm text-gray-500 hover:text-gray-700 underline decoration-dotted"
                      >
                        Found your authenticator? Enter your code instead
                      </button>
                      <button
                        type="button"
                        onClick={handleCancelMfa}
                        disabled={isCancelingMfa}
                        className="text-sm text-gray-500 hover:text-gray-700"
                      >
                        {isCancelingMfa ? "Signing out…" : "Not you? Sign in with a different account"}
                      </button>
                    </div>
                  </div>
                  ) : (
                  <div className="space-y-6">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-lg bg-[#EEF5F8] flex items-center justify-center flex-shrink-0">
                        <ShieldCheck size={18} className="text-[#4A90A4]" />
                      </div>
                      <div>
                        <h2 className="font-semibold text-gray-800">Enter your authentication code</h2>
                        <p className="text-sm text-gray-500 mt-0.5">
                          Your password checked out — now enter the 6-digit code from your authenticator app to finish signing in.
                        </p>
                      </div>
                    </div>

                    <div className="flex justify-center">
                      <InputOTP maxLength={6} value={mfaCode} onChange={setMfaCode}>
                        <InputOTPGroup>
                          <InputOTPSlot index={0} />
                          <InputOTPSlot index={1} />
                          <InputOTPSlot index={2} />
                          <InputOTPSlot index={3} />
                          <InputOTPSlot index={4} />
                          <InputOTPSlot index={5} />
                        </InputOTPGroup>
                      </InputOTP>
                    </div>

                    <Button
                      onClick={handleVerifyMfa}
                      disabled={mfaCode.length !== 6 || isVerifyingMfa}
                      className="w-full bg-[#4A90A4] hover:bg-[#62A8BC] text-white"
                    >
                      {isVerifyingMfa ? <><Loader2 size={14} className="animate-spin mr-1.5" /> Verifying…</> : "Verify & Sign In"}
                    </Button>

                    <div className="flex flex-col items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCancelMfa}
                        disabled={isCancelingMfa || isResettingMfa}
                        className="text-sm text-gray-500 hover:text-gray-700"
                      >
                        {isCancelingMfa ? "Signing out…" : "Not you? Sign in with a different account"}
                      </button>
                      <button
                        type="button"
                        onClick={handleLostAuthenticator}
                        disabled={isResettingMfa || isCancelingMfa}
                        className="text-sm text-gray-500 hover:text-gray-700 underline decoration-dotted"
                      >
                        {isResettingMfa ? "Sending confirmation email…" : "Lost your authenticator?"}
                      </button>
                    </div>
                  </div>
                  )
                ) : (
                <>
                {hasValidInvite && (
                  <p className="text-xs text-center text-gray-500 mb-4">
                    Need to create an account?{" "}
                    <button
                      type="button"
                      onClick={() => setActiveTab("signup")}
                      className="text-[#4A90A4] hover:underline font-medium"
                    >
                      Sign up here
                    </button>
                    {" "}— your invite code is saved.
                  </p>
                )}
                <Tabs defaultValue="login" value={activeTab} onValueChange={setActiveTab}>
                  <TabsList className="grid w-full grid-cols-2 mb-8">
                    <TabsTrigger value="login">Login</TabsTrigger>
                    <TabsTrigger value="signup">Sign Up</TabsTrigger>
                  </TabsList>
                  
                  <TabsContent value="login">
                    <form onSubmit={handleLogin} className="space-y-6">
                      <div className="space-y-2">
                        <Label htmlFor="email">Email Address</Label>
                        <div className="relative">
                          <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-gray-400">
                            <Mail size={18} />
                          </div>
                          <Input
                            id="email"
                            type="email"
                            placeholder="your.email@example.com"
                            className="pl-10"
                            value={loginEmail}
                            onChange={(e) => setLoginEmail(e.target.value)}
                            required
                          />
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="flex justify-between">
                          <Label htmlFor="password">Password</Label>
                          <a href="#" className="text-sm text-[#4A90A4] hover:underline">
                            Forgot password?
                          </a>
                        </div>
                        <div className="relative">
                          <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-gray-400">
                            <Lock size={18} />
                          </div>
                          <Input
                            id="password"
                            type="password"
                            placeholder="Your password"
                            className="pl-10"
                            value={loginPassword}
                            onChange={(e) => setLoginPassword(e.target.value)}
                            required
                          />
                        </div>
                      </div>

                      <Button 
                        type="submit" 
                        className="w-full bg-[#4A90A4] hover:bg-[#62A8BC] text-white"
                        disabled={isSubmitting}
                      >
                        {isSubmitting ? "Signing In..." : "Sign In"}
                        {!isSubmitting && <ArrowRight className="ml-2" size={16} />}
                      </Button>
                    </form>
                  </TabsContent>
                  
                  <TabsContent value="signup">
                    <form onSubmit={handleSignup} className="space-y-6">
                      <div className="space-y-2">
                        <Label htmlFor="fullName">Full Name</Label>
                        <div className="relative">
                          <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-gray-400">
                            <User size={18} />
                          </div>
                          <Input
                            id="fullName"
                            type="text"
                            placeholder="John Doe"
                            className="pl-10"
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            required
                          />
                        </div>
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="signupEmail">Email Address</Label>
                        <div className="relative">
                          <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-gray-400">
                            <Mail size={18} />
                          </div>
                          <Input
                            id="signupEmail"
                            type="email"
                            placeholder="your.email@example.com"
                            className="pl-10"
                            value={signupEmail}
                            onChange={(e) => setSignupEmail(e.target.value)}
                            required
                          />
                        </div>
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="signupPassword">Password</Label>
                        <div className="relative">
                          <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-gray-400">
                            <Lock size={18} />
                          </div>
                          <Input
                            id="signupPassword"
                            type="password"
                            placeholder="Your password"
                            className="pl-10"
                            value={signupPassword}
                            onChange={(e) => setSignupPassword(e.target.value)}
                            required
                            minLength={6}
                          />
                        </div>
                      </div>

                      {hasValidInvite || artistSignupMode === "open" ? (
                        <div className="space-y-2">
                          <Label>Account Type</Label>
                          <RadioGroup value={role} onValueChange={(value) => setRole(value as "artist" | "customer")}>
                            <div className="flex items-center space-x-2 mb-2">
                              <RadioGroupItem value="customer" id="customer" />
                              <Label htmlFor="customer" className="cursor-pointer">
                                Customer - I want to purchase crafts
                              </Label>
                            </div>
                            <div className="flex items-center space-x-2">
                              <RadioGroupItem value="artist" id="artist" />
                              <Label htmlFor="artist" className="cursor-pointer">
                                Artist - I want to sell my crafts
                              </Label>
                            </div>
                          </RadioGroup>
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          <p className="text-sm text-gray-600">
                            Creating a customer account — browse and purchase from independent artists.
                          </p>
                          <p className="text-xs text-gray-600">
                            Selling on Artyssn?{" "}
                            <Link to="/artist/invite" className="text-[#4A90A4] hover:underline">
                              Apply for artist access →
                            </Link>
                          </p>
                        </div>
                      )}

                      <Button
                        type="submit"
                        className="w-full bg-[#4A90A4] hover:bg-[#62A8BC] text-white"
                        disabled={isSubmitting || ((urlRole === "artist" || role === "artist") && artistSignupModeLoading)}
                      >
                        {isSubmitting ? "Creating Account..." : "Create Account"}
                        {!isSubmitting && <ArrowRight className="ml-2" size={16} />}
                      </Button>
                    </form>

                    <p className="text-xs text-gray-600 text-center mt-4">
                      Want to sell on Artyssn?{" "}
                      <Link to={artistSignupMode === "open" ? "/auth?role=artist" : "/artist/invite"} className="text-[#4A90A4] hover:underline">
                        {artistSignupMode === "open" ? "Create an artist shop →" : "Apply for artist access →"}
                      </Link>
                    </p>
                  </TabsContent>
                </Tabs>

                {GOOGLE_AUTH_ENABLED && (
                  <>
                    <div className="relative my-6">
                      <div className="absolute inset-0 flex items-center">
                        <span className="w-full border-t border-gray-200" />
                      </div>
                      <div className="relative flex justify-center text-xs uppercase">
                        <span className="bg-white px-2 text-gray-400">Or continue with</span>
                      </div>
                    </div>

                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleGoogleSignIn}
                      disabled={isSubmitting}
                      className="w-full border-gray-300 text-gray-700 hover:bg-gray-50"
                    >
                      <FcGoogle size={18} className="mr-2" />
                      Sign in with Google
                    </Button>
                  </>
                )}
                </>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
      <Footer />
    </>
  );
};

export default AuthPage;

