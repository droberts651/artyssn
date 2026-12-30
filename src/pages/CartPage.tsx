
import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ShoppingCart, Trash2, Plus, Minus, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { useCartStore } from "@/store/cartStore";
import { useRefreshCartPrices } from "@/hooks/useRefreshCartPrices";
import { useAuthStore } from "@/lib/auth";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/lib/supabaseClient";

const CartPage = () => {
  const navigate = useNavigate();
  const { items, removeItem, updateQuantity, clearCart, calculateTotal, dealSavings } = useCartStore();
  const { user } = useAuthStore();
  const [stockMap, setStockMap] = useState<Record<string, number>>({});
  useRefreshCartPrices();

  useEffect(() => {
    if (items.length === 0) return;
    supabase
      .from("items")
      .select("id, quantity, status")
      .in("id", items.map((i) => i.id))
      .then(({ data }) => {
        if (!data) return;
        const map: Record<string, number> = {};
        for (const row of data) {
          map[row.id] = row.status === "active" ? row.quantity : 0;
        }
        setStockMap(map);
      });
  }, [items.map((i) => i.id).join(",")]);

  const handleRemoveItem = (id: string) => {
    removeItem(id);
    toast({
      title: "Item removed",
      description: "Item was removed from your cart",
    });
  };

  const handleUpdateQuantity = (id: string, newQuantity: number) => {
    if (newQuantity < 1) return;
    const max = stockMap[id] ?? Infinity;
    if (newQuantity > max) return;
    updateQuantity(id, newQuantity);
  };

  const handleClearCart = () => {
    clearCart();
    toast({
      title: "Cart cleared",
      description: "All items have been removed from your cart",
    });
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-grow bg-gray-50 py-12">
        <div className="container-custom">
          <div className="flex justify-between items-center mb-8">
            <h1 className="text-2xl md:text-3xl font-bold text-craft-navy">Your Cart</h1>
            <Button
              variant="ghost"
              className="flex items-center gap-2"
              onClick={() => navigate(-1)}
            >
              <ArrowLeft size={16} />
              Continue Shopping
            </Button>
          </div>

          {items.length === 0 ? (
            <div className="bg-white rounded-lg p-12 text-center">
              <div className="mb-6 flex justify-center">
                <ShoppingCart size={64} className="text-gray-300" />
              </div>
              <h2 className="text-xl font-medium text-craft-navy mb-2">Your cart is empty</h2>
              <p className="text-gray-600 mb-8">
                Looks like you haven't added any items to your cart yet.
              </p>
              <Button
                className="bg-craft-slateblue hover:bg-craft-slateblue/90"
                onClick={() => navigate("/new-arrivals")}
              >
                Start Shopping
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              <div className="lg:col-span-2">
                <div className="bg-white rounded-lg shadow-sm overflow-hidden">
                  <div className="p-4 bg-craft-navy text-white flex justify-between items-center">
                    <h2 className="font-medium">Shopping Cart ({items.length} items)</h2>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-white hover:text-white hover:bg-white/10"
                      onClick={handleClearCart}
                    >
                      <Trash2 size={14} className="mr-2" />
                      Clear All
                    </Button>
                  </div>

                  <div className="divide-y">
                    {items.map((item) => (
                      <div key={item.id} className="p-4 flex flex-col sm:flex-row gap-4">
                        <Link to={`/product/${item.id}`} className="w-full sm:w-24 h-24 bg-gray-100 rounded overflow-hidden flex-shrink-0 hover:opacity-90 transition-opacity">
                          <img
                            src={item.image}
                            alt={item.name}
                            className="w-full h-full object-cover"
                          />
                        </Link>

                        <div className="flex-1">
                          <Link to={`/product/${item.id}`} className="font-medium hover:text-craft-slateblue transition-colors">
                            {item.name}
                          </Link>
                          <div className="text-craft-slateblue font-medium mt-1">
                            ${item.price.toFixed(2)}
                          </div>

                          <div className="flex flex-wrap items-center gap-4 mt-3">
                            <div className="flex flex-col items-start gap-1">
                              <div className="flex items-center border rounded">
                                <button
                                  className="px-3 py-1 hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed"
                                  onClick={() => handleUpdateQuantity(item.id, item.quantity - 1)}
                                  disabled={item.quantity <= 1}
                                >
                                  <Minus size={14} />
                                </button>
                                <span className="px-4 py-1 border-x">{item.quantity}</span>
                                <button
                                  className="px-3 py-1 hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed"
                                  onClick={() => handleUpdateQuantity(item.id, item.quantity + 1)}
                                  disabled={item.quantity >= (stockMap[item.id] ?? Infinity)}
                                >
                                  <Plus size={14} />
                                </button>
                              </div>
                              {stockMap[item.id] !== undefined && item.quantity >= stockMap[item.id] && (
                                <p className="text-xs text-amber-600">
                                  {stockMap[item.id] === 0 ? "Out of stock" : `Max available: ${stockMap[item.id]}`}
                                </p>
                              )}
                            </div>

                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-gray-500 hover:text-red-500"
                              onClick={() => handleRemoveItem(item.id)}
                            >
                              <Trash2 size={16} className="mr-2" />
                              Remove
                            </Button>
                          </div>
                        </div>

                        <div className="font-medium text-right">
                          ${(item.price * item.quantity).toFixed(2)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <div className="bg-white rounded-lg shadow-sm p-6 sticky top-6">
                  <h2 className="text-lg font-semibold mb-4 text-craft-navy">Order Summary</h2>

                  <div className="space-y-3 mb-6">
                    {dealSavings() > 0 && (
                      <div className="flex justify-between text-red-600">
                        <span>Buy one, get one savings</span>
                        <span>−${dealSavings().toFixed(2)}</span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span className="text-gray-600">Subtotal</span>
                      <span>${calculateTotal().toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-600">Shipping</span>
                      <span className="text-gray-600 italic">Calculated at checkout</span>
                    </div>
                    <div className="border-t pt-3 mt-3">
                      <div className="flex justify-between font-bold">
                        <span>Subtotal</span>
                        <span className="text-craft-navy">
                          ${calculateTotal().toFixed(2)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <Button
                    className="w-full bg-craft-slateblue hover:bg-craft-slateblue/90 mb-2 text-white"
                    onClick={() => {
                      if (!user) {
                        toast({
                          title: "Sign in to continue",
                          description: "Please sign in to complete your purchase.",
                        });
                        navigate("/auth?redirect=/checkout");
                        return;
                      }
                      navigate("/checkout");
                    }}
                  >
                    Proceed to Checkout
                  </Button>

                  <p className="text-xs text-center text-gray-600 mb-3">
                    Shipping calculated at next step.
                  </p>

                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={() => navigate(-1)}
                  >
                    Continue Shopping
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default CartPage;
