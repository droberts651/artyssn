import { Search, ShoppingCart, User, Menu, X, LayoutDashboard, Package, BarChart2, MessageSquare, MessageCircle, LogOut, LogIn, BookOpen, ShoppingBag, Wrench, ExternalLink, Flag, Heart, ShieldCheck } from "lucide-react";
import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabaseClient";
import { Button } from "@/components/ui/button";
import { Link, useNavigate, useLocation } from "react-router-dom";
import SearchModal from "./SearchModal";
import CartDropdown from "./CartDropdown";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useCartStore } from "@/store/cartStore";
import { useAuthStore } from "@/lib/auth";

const Navbar = () => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const isHome = location.pathname === "/";
  const { itemCount } = useCartStore();
  const { user, profile, logout } = useAuthStore();
  const [unreadCount, setUnreadCount] = useState(0);

  const fetchUnreadCount = useCallback(async () => {
    if (!user || !profile) { setUnreadCount(0); return; }
    const field = profile.role === "artist" ? "artist_id" : "customer_id";
    const { data: convs } = await supabase.from("conversations").select("id").eq(field, user.id);
    if (!convs || convs.length === 0) { setUnreadCount(0); return; }
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const conversationIds = convs.map((c) => c.id).filter((id) => uuidPattern.test(id));
    if (conversationIds.length === 0) { setUnreadCount(0); return; }
    const { count } = await supabase
      .from("messages")
      .select("id", { count: "exact", head: true })
      .in("conversation_id", conversationIds)
      .neq("sender_id", user.id)
      .is("read_at", null);
    setUnreadCount(count || 0);
  }, [user, profile]);

  useEffect(() => {
    if (!user) { setUnreadCount(0); return; }
    fetchUnreadCount();
    const channel = supabase
      .channel("navbar-unread")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, fetchUnreadCount)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "messages" }, fetchUnreadCount)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user, profile, fetchUnreadCount]);

  const handleLogout = async () => {
    await logout();
    setIsUserMenuOpen(false);
    navigate("/");
  };

  const navLinkClass = "text-white/80 hover:text-white hover:bg-white/10 font-medium px-3 py-2 rounded-md transition-colors text-2xl";

  const getUserMenuItems = () => {
    if (!user || !profile) return null;

    if (profile.role === "artist") {
      return (
        <>
          <div className="px-3 py-2 border-b border-gray-100">
            <p className="text-sm font-semibold text-gray-800">{profile.full_name || "Artist"}</p>
            <p className="text-xs text-gray-500">Artist Account</p>
          </div>
          <Link to="/artist/dashboard" className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 rounded-md" onClick={() => setIsUserMenuOpen(false)}>
            <LayoutDashboard size={16} /> Dashboard
          </Link>
          <Link to="/artist/listings" className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 rounded-md" onClick={() => setIsUserMenuOpen(false)}>
            <Package size={16} /> My Listings
          </Link>
          <Link to="/artist/stories" className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 rounded-md" onClick={() => setIsUserMenuOpen(false)}>
            <BookOpen size={16} /> Story Library
          </Link>
          <Link to="/artist/orders" className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 rounded-md" onClick={() => setIsUserMenuOpen(false)}>
            <ShoppingBag size={16} /> Orders
          </Link>
          <Link to="/artist/analytics" className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 rounded-md" onClick={() => setIsUserMenuOpen(false)}>
            <BarChart2 size={16} /> Analytics
          </Link>
          <Link to="/artist/tools" className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 rounded-md" onClick={() => setIsUserMenuOpen(false)}>
            <Wrench size={16} /> Tools
          </Link>
          <Link to="/artist/profile" className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 rounded-md" onClick={() => setIsUserMenuOpen(false)}>
            <User size={16} /> Edit Profile
          </Link>
          <Link to="/account/security" className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 rounded-md" onClick={() => setIsUserMenuOpen(false)}>
            <ShieldCheck size={16} /> Security
          </Link>
          <Link to="/artist/messages" className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 rounded-md" onClick={() => setIsUserMenuOpen(false)}>
            <MessageCircle size={16} /> Messages
            {unreadCount > 0 && (
              <span className="ml-auto bg-red-500 text-white text-xs font-bold px-1.5 py-0.5 rounded-full leading-none">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </Link>
          <Link to="/artist/forum" className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 rounded-md" onClick={() => setIsUserMenuOpen(false)}>
            <MessageSquare size={16} /> Artist Forum
          </Link>
          <Link to="/artist/feedback" className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 rounded-md" onClick={() => setIsUserMenuOpen(false)}>
            <Flag size={16} /> Submit Feedback
          </Link>
          <Link to={`/artists/${user?.id}/shop`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 rounded-md" onClick={() => setIsUserMenuOpen(false)}>
            <ExternalLink size={16} /> Preview my shop
          </Link>
          <div className="border-t border-gray-100 mt-1 pt-1">
            <button onClick={handleLogout} className="flex items-center gap-2 px-3 py-2 text-sm text-red-500 hover:bg-red-50 rounded-md w-full text-left">
              <LogOut size={16} /> Logout
            </button>
          </div>
        </>
      );
    }

    if (profile.role === "admin") {
      return (
        <>
          <div className="px-3 py-2 border-b border-gray-100">
            <p className="text-sm font-semibold text-gray-800">{profile.full_name || "Admin"}</p>
            <p className="text-xs text-gray-500">Admin Account</p>
          </div>
          <Link to="/admin/dashboard" className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 rounded-md" onClick={() => setIsUserMenuOpen(false)}>
            <LayoutDashboard size={16} /> Admin Dashboard
          </Link>
          <Link to="/account/security" className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 rounded-md" onClick={() => setIsUserMenuOpen(false)}>
            <ShieldCheck size={16} /> Security
          </Link>
          <div className="border-t border-gray-100 mt-1 pt-1">
            <button onClick={handleLogout} className="flex items-center gap-2 px-3 py-2 text-sm text-red-500 hover:bg-red-50 rounded-md w-full text-left">
              <LogOut size={16} /> Logout
            </button>
          </div>
        </>
      );
    }

    return (
      <>
        <div className="px-3 py-2 border-b border-gray-100">
          <p className="text-sm font-semibold text-gray-800">{profile.full_name || "Customer"}</p>
          <p className="text-xs text-gray-500">Customer Account</p>
        </div>
        <Link to="/account/orders" className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 rounded-md" onClick={() => setIsUserMenuOpen(false)}>
          <Package size={16} /> My Orders
        </Link>
        <Link to="/account/wishlist" className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 rounded-md" onClick={() => setIsUserMenuOpen(false)}>
          <Heart size={16} /> My Saves
        </Link>
        <Link to="/account/security" className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 rounded-md" onClick={() => setIsUserMenuOpen(false)}>
          <ShieldCheck size={16} /> Security
        </Link>
        <Link to="/messages" className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 rounded-md" onClick={() => setIsUserMenuOpen(false)}>
          <MessageCircle size={16} /> Messages
          {unreadCount > 0 && (
            <span className="ml-auto bg-red-500 text-white text-xs font-bold px-1.5 py-0.5 rounded-full leading-none">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </Link>
        <Link to="/cart" className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 rounded-md" onClick={() => setIsUserMenuOpen(false)}>
          <ShoppingCart size={16} /> My Cart
        </Link>
        <div className="border-t border-gray-100 mt-1 pt-1">
          <button onClick={handleLogout} className="flex items-center gap-2 px-3 py-2 text-sm text-red-500 hover:bg-red-50 rounded-md w-full text-left">
            <LogOut size={16} /> Logout
          </button>
        </div>
      </>
    );
  };

  return (
    <nav className="bg-[#2C3E4C] shadow-sm">
      <div className="container-custom flex justify-between items-center py-3">

        {/* Logo */}
        <Link to="/" className="flex items-center">
          <img src="/images/logo.png" alt="Artyssn" className="h-[50px] w-auto" />
        </Link>

        {/* Desktop Navigation */}
        <div className="hidden md:flex items-center space-x-1">
          <Link to="/categories" className={navLinkClass}>Categories</Link>
          <Link to="/artists" className={navLinkClass}>Artists</Link>
          <Link to="/new-arrivals" className={navLinkClass}>New Arrivals</Link>
          <Link to="/about-us" className={navLinkClass}>About Us</Link>
        </div>

        {/* Desktop Actions */}
        <div className="hidden md:flex items-center space-x-3">
          <Button variant="ghost" className="text-white/80 hover:text-white hover:bg-white/10 w-10 h-10 p-0 [&_svg]:size-[27px]" onClick={() => setIsSearchOpen(true)}>
            <Search size={27} />
          </Button>

          {/* User Menu */}
          <Popover open={isUserMenuOpen} onOpenChange={setIsUserMenuOpen}>
            <PopoverTrigger asChild>
              <Button variant="ghost" className="text-white/80 hover:text-white hover:bg-white/10 w-10 h-10 p-0 [&_svg]:size-[27px] relative">
                {profile?.avatar_url ? (
                  <img src={profile.avatar_url} alt="Avatar" className="w-7 h-7 rounded-full" />
                ) : (
                  <User size={27} />
                )}
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 w-4 h-4 bg-red-500 rounded-full text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-52 p-2" align="end">
              {user ? getUserMenuItems() : (
                <Link to="/auth" className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 rounded-md" onClick={() => setIsUserMenuOpen(false)}>
                  <LogIn size={16} /> Login / Sign Up
                </Link>
              )}
            </PopoverContent>
          </Popover>

          {/* Cart */}
          <Popover open={isCartOpen} onOpenChange={setIsCartOpen}>
            <PopoverTrigger asChild>
              <Button variant="ghost" className="text-white/80 hover:text-white hover:bg-white/10 relative w-10 h-10 p-0 [&_svg]:size-[27px]">
                <ShoppingCart size={27} />
                {itemCount() > 0 && (
                  <span className="absolute -top-1 -right-1 bg-[#4A90A4] text-white text-xs w-5 h-5 rounded-full flex items-center justify-center">
                    {itemCount()}
                  </span>
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-80 p-0">
              <CartDropdown />
            </PopoverContent>
          </Popover>
        </div>

        {/* Mobile Controls */}
        <div className="md:hidden flex items-center gap-2">
          <Button variant="ghost" className="text-white/80 hover:text-white hover:bg-white/10 w-11 h-11 p-0 [&_svg]:size-[28px]" onClick={() => setIsSearchOpen(true)}>
            <Search size={28} />
          </Button>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="ghost" className="text-white/80 hover:text-white hover:bg-white/10 relative w-11 h-11 p-0 [&_svg]:size-[28px]">
                <ShoppingCart size={28} />
                {itemCount() > 0 && (
                  <span className="absolute -top-1 -right-1 bg-[#4A90A4] text-white text-xs w-5 h-5 rounded-full flex items-center justify-center">
                    {itemCount()}
                  </span>
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-72 p-0">
              <CartDropdown />
            </PopoverContent>
          </Popover>
          <Button variant="ghost" className="text-white/80 hover:text-white hover:bg-white/10 w-11 h-11 p-0 [&_svg]:size-[24px]" onClick={() => setIsMenuOpen(!isMenuOpen)}>
            {isMenuOpen ? <X size={24} /> : <Menu size={24} />}
          </Button>
        </div>
      </div>

      {/* Mobile Menu */}
      {isMenuOpen && (
        <div className="md:hidden bg-[#2C3E4C] border-t border-white/10 px-4 pt-3 pb-5">
          <div className="flex flex-col space-y-1">
            <Link to="/categories" className="text-white/80 hover:text-white hover:bg-white/10 font-medium py-2 px-3 rounded-md" onClick={() => setIsMenuOpen(false)}>Categories</Link>
            <Link to="/artists" className="text-white/80 hover:text-white hover:bg-white/10 font-medium py-2 px-3 rounded-md" onClick={() => setIsMenuOpen(false)}>Artists</Link>
            <Link to="/new-arrivals" className="text-white/80 hover:text-white hover:bg-white/10 font-medium py-2 px-3 rounded-md" onClick={() => setIsMenuOpen(false)}>New Arrivals</Link>
            <Link to="/about-us" className="text-white/80 hover:text-white hover:bg-white/10 font-medium py-2 px-3 rounded-md" onClick={() => setIsMenuOpen(false)}>About Us</Link>

            {user && profile && (
              <div className="border-t border-white/10 pt-3 mt-2 space-y-1">
                <p className="text-xs text-white/60 uppercase tracking-wider px-3 mb-1">My Account</p>
                {profile.role === "artist" && (
                  <>
                    <Link to="/artist/dashboard" className="flex items-center gap-2 text-white/80 hover:text-white hover:bg-white/10 font-medium py-2 px-3 rounded-md" onClick={() => setIsMenuOpen(false)}><LayoutDashboard size={16} /> Dashboard</Link>
                    <Link to="/artist/listings" className="flex items-center gap-2 text-white/80 hover:text-white hover:bg-white/10 font-medium py-2 px-3 rounded-md" onClick={() => setIsMenuOpen(false)}><Package size={16} /> My Listings</Link>
                    <Link to="/artist/analytics" className="flex items-center gap-2 text-white/80 hover:text-white hover:bg-white/10 font-medium py-2 px-3 rounded-md" onClick={() => setIsMenuOpen(false)}><BarChart2 size={16} /> Analytics</Link>
                    <Link to="/artist/forum" className="flex items-center gap-2 text-white/80 hover:text-white hover:bg-white/10 font-medium py-2 px-3 rounded-md" onClick={() => setIsMenuOpen(false)}><MessageSquare size={16} /> Artist Forum</Link>
                    <Link to="/artist/feedback" className="flex items-center gap-2 text-white/80 hover:text-white hover:bg-white/10 font-medium py-2 px-3 rounded-md" onClick={() => setIsMenuOpen(false)}><Flag size={16} /> Submit Feedback</Link>
                  </>
                )}
                {profile.role === "admin" && (
                  <Link to="/admin/dashboard" className="flex items-center gap-2 text-white/80 hover:text-white hover:bg-white/10 font-medium py-2 px-3 rounded-md" onClick={() => setIsMenuOpen(false)}><LayoutDashboard size={16} /> Admin Dashboard</Link>
                )}
                <button onClick={handleLogout} className="flex items-center gap-2 text-red-300 hover:text-red-200 hover:bg-white/10 font-medium py-2 px-3 rounded-md w-full text-left">
                  <LogOut size={16} /> Logout
                </button>
              </div>
            )}

            {!user && (
              <div className="border-t border-white/10 pt-3 mt-2">
                <Link to="/auth" className="flex items-center gap-2 text-white/80 hover:text-white hover:bg-white/10 font-medium py-2 px-3 rounded-md" onClick={() => setIsMenuOpen(false)}>
                  <LogIn size={16} /> Login / Sign Up
                </Link>
              </div>
            )}
          </div>
        </div>
      )}

      <SearchModal isOpen={isSearchOpen} onClose={() => setIsSearchOpen(false)} />
    </nav>
  );
};

export default Navbar;
