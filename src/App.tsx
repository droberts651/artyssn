
import { useEffect } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";

// Pages
import Index from "./pages/Index";
import NotFound from "./pages/NotFound";
import ArtistLogin from "./pages/ArtistLogin";
import ArtistListings from "./pages/ArtistListings";
import ArtistAnalytics from "./pages/ArtistAnalytics";
import ArtistForum from "./pages/ArtistForum";
import ArtistOrders from "./pages/ArtistOrders";
import ArtistStoriesPage from "./pages/ArtistStoriesPage";
import ArtistToolsPage from "./pages/ArtistToolsPage";
import CategoryPage from "./pages/CategoryPage";
import ArtistsPage from "./pages/ArtistsPage";
import ArtistShopPage from "./pages/ArtistShopPage";
import NewArrivalsPage from "./pages/NewArrivalsPage";
import AboutUsPage from "./pages/AboutUsPage";
import FAQPage from "./pages/FAQPage";
import ShippingPolicyPage from "./pages/ShippingPolicyPage";
import PrivacyPolicyPage from "./pages/PrivacyPolicyPage";
import ArtistSellPage from "./pages/ArtistSellPage";
import ArtistResourcesPage from "./pages/ArtistResourcesPage";
import ArtistResourceGuidePage from "./pages/ArtistResourceGuidePage";
// import ArtistSuccessStoriesPage from "./pages/ArtistSuccessStoriesPage";
import ArtistProfilePage from "./pages/ArtistProfilePage";
import ContactUsPage from "./pages/ContactUsPage";
import ReturnsExchangesPage from "./pages/ReturnsExchangesPage";
import ProductDetailsPage from "./pages/ProductDetailsPage";
import CartPage from "./pages/CartPage";
import CheckoutPage from "./pages/CheckoutPage";
import OrderConfirmationPage from "./pages/OrderConfirmationPage";
import SearchResultsPage from "./pages/SearchResultsPage";
import AuthPage from "./pages/AuthPage";
import AuthCallback from "./pages/AuthCallback";
import UnauthorizedPage from "./pages/UnauthorizedPage";
import AdminDashboard from "./pages/AdminDashboard";
import ArtistDashboard from "./pages/ArtistDashboard";
import ArtistFinancials from "./pages/ArtistFinancials";
import StoryPage from "./pages/StoryPage";
import CustomerOrdersPage from "./pages/CustomerOrdersPage";
import SoldItemsPage from "./pages/SoldItemsPage";
import MessagesPage from "./pages/MessagesPage";
import ArtistMessagesPage from "./pages/ArtistMessagesPage";
import ArtistFeedbackPage from "./pages/ArtistFeedbackPage";
import ArtistAgreementPage from "./pages/ArtistAgreementPage";
import AccountWishlistPage from "./pages/AccountWishlistPage";


// Components
import ProtectedRoute from "./components/ProtectedRoute";
import ScrollToTop from "./components/ScrollToTop";
import ErrorBoundary from "./components/ErrorBoundary";
import PWAInstallBanner from "./components/PWAInstallBanner";

// Auth
import { initAuth } from "./lib/auth";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 3,
      retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 30000),
      staleTime: 5 * 60 * 1000,
      gcTime: 10 * 60 * 1000,
    },
    mutations: {
      retry: 1,
    },
  },
});

const App = () => {
  // Initialize authentication - Fixed to properly handle the cleanup function
  useEffect(() => {
    const cleanup = initAuth();
    return cleanup;
  }, []);

  return (
    <ErrorBoundary>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <ScrollToTop />
          <Routes>
            {/* Public routes */}
            <Route path="/" element={<Index />} />
            <Route path="/auth" element={<AuthPage />} />
            <Route path="/stories/:slug" element={<StoryPage />} />
            <Route path="/auth/callback" element={<AuthCallback />} />
            <Route path="/artist/login" element={<ArtistLogin />} />
            <Route path="/artist/profile" element={
  <ProtectedRoute allowedRoles={["artist", "admin"]}>
    <ArtistProfilePage />
  </ProtectedRoute>
} />
            <Route path="/unauthorized" element={<UnauthorizedPage />} />
            <Route path="/categories" element={<CategoryPage />} />
            <Route path="/categories/:categoryName" element={<CategoryPage />} />
            <Route path="/artists" element={<ArtistsPage />} />
            <Route path="/artists/:id" element={<ArtistShopPage />} />
            <Route path="/new-arrivals" element={<NewArrivalsPage />} />
            <Route path="/about-us" element={<AboutUsPage />} />
            <Route path="/faq" element={<FAQPage />} />
            <Route path="/shipping-policy" element={<ShippingPolicyPage />} />
            <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
            <Route path="/artist/sell" element={<ArtistSellPage />} />
            <Route path="/artist/resources" element={
              <ProtectedRoute allowedRoles={["artist", "admin"]}>
                <ArtistResourcesPage />
              </ProtectedRoute>
            } />
            <Route path="/artist/resources/:topic" element={
              <ProtectedRoute allowedRoles={["artist", "admin"]}>
                <ArtistResourceGuidePage />
              </ProtectedRoute>
            } />
            {/* <Route path="/artist/success-stories" element={<ArtistSuccessStoriesPage />} /> */}
            <Route path="/contact-us" element={<ContactUsPage />} />
            <Route path="/returns-policy" element={<ReturnsExchangesPage />} />
            <Route path="/artist/agreement" element={
              <ProtectedRoute allowedRoles={["artist", "admin", "customer"]}>
                <ArtistAgreementPage />
              </ProtectedRoute>
            } />
            <Route path="/product/:productId" element={<ProductDetailsPage />} />
            
            {/* Protected customer routes */}
            <Route path="/cart" element={
              <ProtectedRoute allowedRoles={["customer", "artist", "admin"]}>
                <CartPage />
              </ProtectedRoute>
            } />
            <Route path="/artist/orders" element={
  <ProtectedRoute allowedRoles={["artist", "admin"]}>
    <ArtistOrders />
  </ProtectedRoute>
} />
<Route path="/artist/tools" element={
  <ProtectedRoute allowedRoles={["artist", "admin"]}>
    <ArtistToolsPage />
  </ProtectedRoute>
} />
            <Route path="/checkout" element={
              <ProtectedRoute allowedRoles={["customer", "artist", "admin"]}>
                <CheckoutPage />
              </ProtectedRoute>
            } />
            <Route path="/order-confirmation" element={
              <ProtectedRoute allowedRoles={["customer", "artist", "admin"]}>
                <OrderConfirmationPage />
              </ProtectedRoute>
            } />
            <Route path="/account/orders" element={
              <ProtectedRoute allowedRoles={["customer", "artist", "admin"]}>
                <CustomerOrdersPage />
              </ProtectedRoute>
            } />
            <Route path="/account/wishlist" element={
              <ProtectedRoute allowedRoles={["customer", "artist", "admin"]}>
                <AccountWishlistPage />
              </ProtectedRoute>
            } />
            <Route path="/messages" element={
              <ProtectedRoute allowedRoles={["customer", "artist", "admin"]}>
                <MessagesPage />
              </ProtectedRoute>
            } />
            <Route path="/artist/messages" element={
              <ProtectedRoute allowedRoles={["artist", "admin"]}>
                <ArtistMessagesPage />
              </ProtectedRoute>
            } />
            <Route path="/artist/feedback" element={
              <ProtectedRoute allowedRoles={["artist", "admin"]}>
                <ArtistFeedbackPage />
              </ProtectedRoute>
            } />
            
            {/* Protected artist routes */}
            <Route path="/artist/dashboard" element={
  <ProtectedRoute allowedRoles={["artist", "admin"]}>
    <ArtistDashboard />
  </ProtectedRoute>
} />
            <Route path="/artist/stories" element={
  <ProtectedRoute allowedRoles={["artist", "admin"]}>
    <ArtistStoriesPage />
  </ProtectedRoute>
} /><Route path="/artist/listings" element={
              <ProtectedRoute allowedRoles={["artist", "admin"]}>
                <ArtistListings />
              </ProtectedRoute>
            } />
            <Route path="/artist/analytics" element={
              <ProtectedRoute allowedRoles={["artist", "admin"]}>
                <ArtistAnalytics />
              </ProtectedRoute>
            } />
            <Route path="/artist/financials" element={
              <ProtectedRoute allowedRoles={["artist", "admin"]}>
                <ArtistFinancials />
              </ProtectedRoute>
            } />
            <Route path="/artist/forum" element={
              <ProtectedRoute allowedRoles={["artist", "admin"]}>
                <ArtistForum />
              </ProtectedRoute>
            } />
            
            {/* Protected admin routes */}
            <Route path="/admin/dashboard" element={
              <ProtectedRoute allowedRoles={["admin"]}>
                <AdminDashboard />
              </ProtectedRoute>
            } />
            
            {/* Search results */}
            <Route path="/search" element={<SearchResultsPage />} />

            {/* Recently sold */}
            <Route path="/sold" element={<SoldItemsPage />} />
            
            {/* Catch-all route */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </TooltipProvider>
      <PWAInstallBanner />
    </QueryClientProvider>
    </ErrorBoundary>
  );
};

export default App;
