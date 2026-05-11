import { useState, useEffect } from "react";
import { useParams } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { ArrowLeft, ShoppingCart, Heart } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useCartStore, CartItem } from "@/store/cartStore";
import { toast } from "@/hooks/use-toast";
import CategoryList from "@/components/CategoryList"; // âœ… New import

// Same categories used in FeaturedCategories
const categories = [
  {
    id: 1,
    name: "Painting",
    color: "bg-[#D1E8E2]",
    hoverColor: "hover:bg-[#A9D6E5]"
  },
  {
    id: 2,
    name: "Jewelry",
    color: "bg-[#F1F8E9]",
    hoverColor: "hover:bg-[#C5E1A5]"
  },
  {
    id: 3,
    name: "Textiles",
    color: "bg-[#E0F7FA]",
    hoverColor: "hover:bg-[#80DEEA]"
  },
  {
    id: 4,
    name: "Ceramics",
    color: "bg-[#E8F5E9]",
    hoverColor: "hover:bg-[#A5D6A7]"
  },
  {
    id: 5,
    name: "Apparel",
    color: "bg-[#E3F2FD]",
    hoverColor: "hover:bg-[#90CAF9]"
  },
  {
    id: 6,
    name: "Woodwork",
    color: "bg-[#FFF8E1]",
    hoverColor: "hover:bg-[#FFE082]"
  },
  {
    id: 7,
    name: "Illustration",
    color: "bg-[#F3E5F5]",
    hoverColor: "hover:bg-[#CE93D8]"
  },
  {
    id: 8,
    name: "Bookbinding",
    color: "bg-[#FFEBEE]",
    hoverColor: "hover:bg-[#FFCDD2]"
  },
];

// Mock item data
const mockItems = {
  "Painting": [ /* ... items ... */ ],
  "Jewelry": [ /* ... items ... */ ],
  "Textiles": [ /* ... items ... */ ],
  "Ceramics": [ /* ... items ... */ ],
  "Apparel": [ /* ... items ... */ ],
  "Woodwork": [ /* ... items ... */ ],
  "Illustration": [ /* ... items ... */ ],
  "Bookbinding": [ /* ... items ... */ ]
};

interface Item {
  id: number;
  name: string;
  artist: string;
  price: number;
  image: string;
  category: string;
}

const CategoryPage = () => {
  const { categoryName } = useParams<{ categoryName: string }>();
  const [randomItems, setRandomItems] = useState<Item[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(categoryName || null);
  const navigate = useNavigate();
  const { addItem } = useCartStore();

  const getRandomItem = (categoryName: string): Item | null => {
    const items = mockItems[categoryName as keyof typeof mockItems];
    if (!items || items.length === 0) return null;
    return items[Math.floor(Math.random() * items.length)];
  };

  useEffect(() => {
    setSelectedCategory(categoryName || null);
  }, [categoryName]);

  useEffect(() => {
    if (selectedCategory) {
      localStorage.setItem("lastVisitedCategory", `/categories/${selectedCategory}`);
      const categoryItems = mockItems[selectedCategory as keyof typeof mockItems];
      setRandomItems(categoryItems || []);
    } else {
      const items = categories.map(cat => getRandomItem(cat.name)).filter(Boolean) as Item[];
      setRandomItems(items);
      localStorage.setItem("lastVisitedCategory", "/categories");
    }
  }, [selectedCategory]);

  const handleAddToCart = (item: Item) => {
    const cartItem: CartItem = {
      id: item.id,
      name: item.name,
      price: item.price,
      quantity: 1,
      image: item.image
    };

    addItem(cartItem);
    toast({
      title: "Added to cart",
      description: `${item.name} has been added to your cart.`
    });
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-grow bg-neutral-200">
        <div className="container-custom py-12">
          <div className="flex justify-between items-center mb-8">
            <h1 className="text-3xl md:text-4xl font-bold text-[#19747E]">
              {selectedCategory ? `${selectedCategory} Collection` : "Browse All Categories"}
            </h1>
            {selectedCategory && (
              <Button 
                variant="outline" 
                onClick={() => navigate("/categories")}
                className="flex items-center gap-2"
              >
                <ArrowLeft size={16} />
                Back to All Categories
              </Button>
            )}
          </div>

          {/* âœ… Use reusable CategoryList */}
          {!selectedCategory && <CategoryList />}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
            {randomItems.map((item) => (
              <Card key={item.id} className="overflow-hidden card-hover">
                <div className="relative h-64 overflow-hidden group">
                  <Link to={`/product/${item.id}`}>
                    <img
                      src={item.image}
                      alt={item.name}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                    />
                  </Link>
                  <div className="absolute inset-0 bg-black bg-opacity-20 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center pointer-events-none">
                    <div className="flex gap-3 pointer-events-auto">
                      <Button size="icon" variant="secondary" className="rounded-full bg-white text-[#19747E] hover:bg-white/90">
                        <Heart size={18} />
                      </Button>
                      <Button 
                        size="icon" 
                        variant="secondary" 
                        className="rounded-full bg-[#19747E] text-white hover:bg-[#19747E]/90"
                        onClick={() => handleAddToCart(item)}
                      >
                        <ShoppingCart size={18} />
                      </Button>
                    </div>
                  </div>
                </div>
                <CardContent className="p-5">
                  <h3 className="text-lg font-semibold text-[#19747E] hover:text-[#A9D6E5] transition-colors duration-300">
                    <Link to={`/product/${item.id}`}>{item.name}</Link>
                  </h3>
                  <p className="text-gray-600 text-sm">by {item.artist}</p>
                </CardContent>
                <CardFooter className="px-5 pb-5 pt-0 flex justify-between items-center">
                  <span className="text-[#19747E] font-semibold">${item.price.toFixed(2)}</span>
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className="text-[#19747E] hover:text-[#A9D6E5]"
                    onClick={() => navigate(`/product/${item.id}`)}
                  >
                    View Details
                  </Button>
                </CardFooter>
              </Card>
            ))}
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default CategoryPage;
