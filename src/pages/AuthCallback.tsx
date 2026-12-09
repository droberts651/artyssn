
import { useEffect } from "react";
import LoadingSpinner from "@/components/LoadingSpinner";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/lib/supabaseClient";
import { useAuthStore } from "@/lib/auth";
import { toast } from "@/components/ui/use-toast";
import { getErrorMessage } from "@/lib/errorUtils";
import { applyPendingArtistInvite } from "@/lib/artistInvite";

const AuthCallback = () => {
  const navigate = useNavigate();
  const { fetchProfile } = useAuthStore();
  const artistSignupIntent = new URLSearchParams(window.location.search).get("artist_signup") === "open";

  useEffect(() => {
    // Handle the OAuth callback
    const handleAuthCallback = async () => {
      try {
        // Get the session - Supabase will automatically exchange the code for a session
        const { data: { session }, error } = await supabase.auth.getSession();
        
        if (error) {
          console.error("Error with auth callback:", error);
          toast({
            title: "Authentication Error",
            description: getErrorMessage(error, "Authentication failed. Please try again."),
            variant: "destructive"
          });
          navigate("/auth");
          return;
        }
        
        if (session) {
          // Fetch the user profile
          await fetchProfile();
          
          // Redirect based on profile role
          if (session.user) {
            // get_own_profile() is scoped to auth.uid() server-side — safe here
            // since the OAuth session is already established by this point.
            const { data: profile } = await supabase
              .rpc('get_own_profile')
              .single();
              
            if (profile) {
              // Redeem any pending artist invite before showing the user
              // anything else — Google sign-in always creates/keeps a plain
              // customer profile (there's no way to carry a role through the
              // OAuth round trip the way the manual signup form does), so
              // this is the only place that conversion can happen for this
              // path. See src/lib/artistInvite.ts.
              let effectiveRole = profile.role;
              const inviteResult = await applyPendingArtistInvite(profile.role);

              if (inviteResult.applied) {
                effectiveRole = "artist";
                await fetchProfile(); // refresh the store's cached profile to match
                toast({
                  title: "Welcome to Artyssn!",
                  description: "Your artist invite has been applied — let's finish setting up your shop.",
                });
              } else if (inviteResult.attempted) {
                // Upgrade was attempted but failed — the invite code is
                // untouched (safe to retry) and the person stays a
                // customer. Say so explicitly rather than silently
                // dropping them into the customer experience with no
                // explanation.
                toast({
                  title: "We couldn't apply your artist invite",
                  description: inviteResult.error,
                  variant: "destructive",
                });
              } else {
                toast({
                  title: "Login Successful",
                  description: `Welcome back!`,
                });
              }

              if (effectiveRole === "customer" && artistSignupIntent) {
                navigate("/artist/agreement");
                return;
              }

              // Redirect based on user role
              switch(effectiveRole) {
                case 'admin':
                  navigate("/admin/dashboard");
                  break;
                case 'artist':
                  navigate("/artist/listings");
                  break;
                case 'customer':
                  navigate("/");
                  break;
                default:
                  navigate("/");
              }
            } else {
              toast({
                title: "Login Successful",
                description: "Welcome to Artyssn!",
              });
              navigate("/");
            }
          } else {
            navigate("/");
          }
        } else {
          toast({
            title: "Authentication Error",
            description: "No session found",
            variant: "destructive"
          });
          navigate("/auth");
        }
      } catch (error) {
        console.error("Error in auth callback:", error);
        toast({
          title: "Authentication Error",
          description: "An unexpected error occurred",
          variant: "destructive"
        });
        navigate("/auth");
      }
    };

    handleAuthCallback();
  }, [navigate, fetchProfile, artistSignupIntent]);

  return <LoadingSpinner fullScreen />;
};

export default AuthCallback;

