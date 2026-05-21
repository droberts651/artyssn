
import { ReactNode, useEffect, useRef } from "react";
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
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-[#4A90A4]"></div>
      </div>
    );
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

