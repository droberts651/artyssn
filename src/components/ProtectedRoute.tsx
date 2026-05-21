
import { ReactNode, useEffect, useRef } from "react";
import LoadingSpinner from "@/components/LoadingSpinner";
import { Navigate, useLocation } from "react-router-dom";
import { useAuthStore } from "@/lib/auth";
import { toast } from "@/components/ui/use-toast";

interface ProtectedRouteProps {
  children: ReactNode;
  allowedRoles?: Array<"admin" | "artist" | "customer">;
}

const ProtectedRoute = ({ children, allowedRoles = [] }: ProtectedRouteProps) => {
  const { user, profile, isLoading } = useAuthStore();
  const location = useLocation();
  const hasShownAuthToast = useRef(false);
  const hasShownRoleToast = useRef(false);

  const unauthenticated = !isLoading && !user;
  const unauthorized = !isLoading && !!user && allowedRoles.length > 0 && !!profile && !allowedRoles.includes(profile.role);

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

  return <>{children}</>;
};

export default ProtectedRoute;

