import { Heart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useWishlist } from "@/hooks/useWishlist";
import { cn } from "@/lib/utils";

interface WishlistButtonProps {
  itemId: string;
  className?: string;
}

export function WishlistButton({ itemId, className }: WishlistButtonProps) {
  const { isWishlisted, toggleWishlist } = useWishlist();
  const saved = isWishlisted(itemId);

  return (
    <Button
      size="icon"
      variant="ghost"
      aria-label={saved ? "Remove from wishlist" : "Save to wishlist"}
      className={cn(
        "rounded-full transition-colors",
        saved
          ? "text-red-500 hover:text-red-600 hover:bg-red-50"
          : "text-gray-400 hover:text-red-500 hover:bg-red-50",
        className
      )}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleWishlist(itemId);
      }}
    >
      <Heart size={18} className={cn(saved && "fill-current")} />
    </Button>
  );
}
