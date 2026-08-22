
import { ReactNode, useEffect, useRef } from "react";
import LoadingSpinner from "@/components/LoadingSpinner";
import { Navigate, useLocation } from "react-router-dom";
import { useAuthStore } from "@/lib/auth";
import { toast } from "@/components/ui/use-toast";
import { CURRENT_TERMS_VERSION } from "@/lib/termsVersion";
import { useDocumentMeta } from "@/hooks/useDocumentMeta";

interface ProtectedRouteProps {
  children: ReactNode;
  allowedRoles?: Array<"admin" | "artist" | "customer">;
}

const ProtectedRoute = ({ children, allowedRoles = [] }: ProtectedRouteProps) => {
  const { user, profile, isLoading } = useAuthStore();
  const location = useLocation();
  const hasShownAuthToast = useRef(false);
  const hasShownRoleToast = useRef(false);

  // Every route this component gates requires a login, so none of them
  // belong in search results — a crawler can never reach the real content
  // anyway, it would only ever index the login redirect. One override here
  // covers every protected route (cart, checkout, dashboards, account
  // pages, admin, ...) without needing it repeated per page.
  useDocumentMeta({ robots: "noindex, nofollow" });

  const unauthenticated = !isLoading && !user;
  const unauthorized = !isLoading && !!user && allowedRoles.length > 0 && !!profile && !allowedRoles.includes(profile.role);
  const needsTermsReagreement = !isLoading && !!user && !!profile &&
    profile.role === 'artist' &&
    (profile.terms_version ?? 0) < CURRENT_TERMS_VERSION &&
    location.pathname !== '/artist/agreement';

  useEffect(() => {
    if (unauthenticated && !hasShownAuthToast.current) {
      toast({
        title: "Authentication Required",
        description: "Please log in to access this page",
      });
      hasShownAuthToast.current = true;
    }
    if (unauthorized && !hasShownRoleToast.current) {
      toast({
        title: "Access Denied",
        description: `You need ${allowedRoles.join(" or ")} privileges to access this page`,
        variant: "destructive",
      });
      hasShownRoleToast.current = true;
    }
  }, [unauthenticated, unauthorized]);

  if (isLoading) {
    return <LoadingSpinner fullScreen />;
  }

  if (unauthenticated) {
    return <Navigate to="/auth" state={{ from: location }} replace />;
  }

  if (unauthorized) {
    return <Navigate to="/unauthorized" replace />;
  }

  if (needsTermsReagreement) {
    return <Navigate to="/artist/agreement" replace />;
  }

  return <>{children}</>;
};

export default ProtectedRoute;

