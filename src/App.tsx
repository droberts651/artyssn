
import { lazy, Suspense, useEffect } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";

// Eagerly loaded — needed on first paint or structurally required
import Index from "./pages/Index";
import NotFound from "./pages/NotFound";

// Route-level code splitting — each page becomes its own chunk
const ArtistLogin              = lazy(() => import("./pages/ArtistLogin"));
const ArtistListings           = lazy(() => import("./pages/ArtistListings"));
const ArtistAddonsPage         = lazy(() => import("./pages/ArtistAddonsPage"));
const ArtistAnalytics          = lazy(() => import("./pages/ArtistAnalytics"));
const ArtistForum              = lazy(() => import("./pages/ArtistForum"));
const ArtistOrders             = lazy(() => import("./pages/ArtistOrders"));
const ArtistStoriesPage        = lazy(() => import("./pages/ArtistStoriesPage"));
const ArtistToolsPage          = lazy(() => import("./pages/ArtistToolsPage"));
const CategoryPage             = lazy(() => import("./pages/CategoryPage"));
const ArtistsPage              = lazy(() => import("./pages/ArtistsPage"));
const ArtistBioPage            = lazy(() => import("./pages/ArtistBioPage"));
const ArtistShopPage           = lazy(() => import("./pages/ArtistShopPage"));
const ArtistReviewsPage        = lazy(() => import("./pages/ArtistReviewsPage"));
const NewArrivalsPage          = lazy(() => import("./pages/NewArrivalsPage"));
const BrowsePage               = lazy(() => import("./pages/BrowsePage"));
const AboutUsPage              = lazy(() => import("./pages/AboutUsPage"));
const FAQPage                  = lazy(() => import("./pages/FAQPage"));
const ShippingPolicyPage       = lazy(() => import("./pages/ShippingPolicyPage"));
const PrivacyPolicyPage        = lazy(() => import("./pages/PrivacyPolicyPage"));
const ArtistSellPage           = lazy(() => import("./pages/ArtistSellPage"));
const ArtistResourcesPage      = lazy(() => import("./pages/ArtistResourcesPage"));
const ArtistResourceGuidePage  = lazy(() => import("./pages/ArtistResourceGuidePage"));
const ArtistProfilePage        = lazy(() => import("./pages/ArtistProfilePage"));
const ContactUsPage            = lazy(() => import("./pages/ContactUsPage"));
const ReturnsExchangesPage     = lazy(() => import("./pages/ReturnsExchangesPage"));
const TermsOfServicePage       = lazy(() => import("./pages/TermsOfServicePage"));
const MfaResetConfirmPage      = lazy(() => import("./pages/MfaResetConfirmPage"));
const ProductDetailsPage       = lazy(() => import("./pages/ProductDetailsPage"));
const CartPage                 = lazy(() => import("./pages/CartPage"));
const CheckoutPage             = lazy(() => import("./pages/CheckoutPage"));
const OrderConfirmationPage    = lazy(() => import("./pages/OrderConfirmationPage"));
const SearchResultsPage        = lazy(() => import("./pages/SearchResultsPage"));
const AuthPage                 = lazy(() => import("./pages/AuthPage"));
const AuthCallback             = lazy(() => import("./pages/AuthCallback"));
const UnauthorizedPage         = lazy(() => import("./pages/UnauthorizedPage"));
const AdminDashboard           = lazy(() => import("./pages/AdminDashboard"));
const ArtistDashboard          = lazy(() => import("./pages/ArtistDashboard"));
const ArtistFinancials         = lazy(() => import("./pages/ArtistFinancials"));
const StoryPage                = lazy(() => import("./pages/StoryPage"));
const CustomerOrdersPage       = lazy(() => import("./pages/CustomerOrdersPage"));
const SoldItemsPage            = lazy(() => import("./pages/SoldItemsPage"));
const MessagesPage             = lazy(() => import("./pages/MessagesPage"));
const ArtistMessagesPage       = lazy(() => import("./pages/ArtistMessagesPage"));
const ArtistFeedbackPage       = lazy(() => import("./pages/ArtistFeedbackPage"));
const ArtistAgreementPage      = lazy(() => import("./pages/ArtistAgreementPage"));
const AccountWishlistPage      = lazy(() => import("./pages/AccountWishlistPage"));
const AccountSecurityPage      = lazy(() => import("./pages/AccountSecurityPage"));
const ArtistInvitePage         = lazy(() => import("./pages/ArtistInvitePage"));
const ArtistApplyPage          = lazy(() => import("./pages/ArtistApplyPage"));
const ArtistApplicationReplyPage = lazy(() => import("./pages/ArtistApplicationReplyPage"));

// Components
import ProtectedRoute from "./components/ProtectedRoute";
import ScrollToTop from "./components/ScrollToTop";
import PageviewTracker from "./components/PageviewTracker";
import ErrorBoundary from "./components/ErrorBoundary";
import PWAInstallBanner from "./components/PWAInstallBanner";
import SiteGate from "./components/SiteGate";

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
  useEffect(() => {
    const cleanup = initAuth();
    return cleanup;
  }, []);

  return (
    <ErrorBoundary>
    <SiteGate>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <ScrollToTop />
          <PageviewTracker />
          <Suspense fallback={null}>
            <Routes>
              {/* Public routes */}
              <Route path="/" element={<Index />} />
              <Route path="/auth" element={<AuthPage />} />
              <Route path="/stories/:slug" element={<StoryPage />} />
              <Route path="/auth/callback" element={<AuthCallback />} />
              {/* No ProtectedRoute — reached from an emailed link with no active
                  session; the token in the URL is the proof, not a login. */}
              <Route path="/account/mfa-reset" element={<MfaResetConfirmPage />} />
              <Route path="/artist/login" element={<ArtistLogin />} />
              <Route path="/artist/invite" element={<ArtistInvitePage />} />
              <Route path="/artist/apply" element={<ArtistApplyPage />} />
              <Route path="/artist/apply/reply" element={<ArtistApplicationReplyPage />} />
              <Route path="/artist/profile" element={
                <ProtectedRoute allowedRoles={["artist", "admin"]}>
                  <ArtistProfilePage />
                </ProtectedRoute>
              } />
              <Route path="/unauthorized" element={<UnauthorizedPage />} />
              <Route path="/categories" element={<CategoryPage />} />
              <Route path="/categories/:categoryName" element={<CategoryPage />} />
              <Route path="/artists" element={<ArtistsPage />} />
              <Route path="/artists/:id" element={<ArtistBioPage />} />
              <Route path="/artists/:id/shop" element={<ArtistShopPage />} />
              <Route path="/artists/:id/reviews" element={<ArtistReviewsPage />} />
              <Route path="/new-arrivals" element={<NewArrivalsPage />} />
              <Route path="/browse" element={<BrowsePage />} />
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
              <Route path="/contact-us" element={<ContactUsPage />} />
              <Route path="/returns-policy" element={<ReturnsExchangesPage />} />
              <Route path="/terms-of-service" element={<TermsOfServicePage />} />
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
              <Route path="/account/security" element={
                <ProtectedRoute allowedRoles={["customer", "artist", "admin"]}>
                  <AccountSecurityPage />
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
              } />
              <Route path="/artist/listings" element={
                <ProtectedRoute allowedRoles={["artist", "admin"]}>
                  <ArtistListings />
                </ProtectedRoute>
              } />
              <Route path="/artist/listings/addons" element={
                <ProtectedRoute allowedRoles={["artist", "admin"]}>
                  <ArtistAddonsPage />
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
          </Suspense>
        </BrowserRouter>
      </TooltipProvider>
      <PWAInstallBanner />
    </QueryClientProvider>
    </SiteGate>
    </ErrorBoundary>
  );
};

export default App;
