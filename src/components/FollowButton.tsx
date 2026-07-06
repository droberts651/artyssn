import { Bell, BellOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useFollowArtist } from "@/hooks/useFollowArtist";
import { useAuthStore } from "@/lib/auth";

interface FollowButtonProps {
  artistId: string;
  artistName?: string;
  className?: string;
  size?: "default" | "sm" | "lg" | "icon";
}

export function FollowButton({ artistId, artistName, className, size }: FollowButtonProps) {
  const { user } = useAuthStore();
  const { isFollowing, toggleFollow } = useFollowArtist();

  // Don't render for the artist's own page
  if (user?.id === artistId) return null;

  const following = isFollowing(artistId);
  const iconSize = size === "sm" ? 14 : 16;

  return (
    <Button
      type="button"
      size={size}
      variant="outline"
      className={`${
        following
          ? "border-gray-300 text-gray-600 hover:border-red-300 hover:text-red-500 hover:bg-red-50"
          : "border-[#4A90A4] text-[#4A90A4] hover:bg-[#EEF5F8]"
      }${className ? ` ${className}` : ""}`}
      onClick={() => toggleFollow(artistId)}
    >
      {following ? (
        <>
          <BellOff size={iconSize} className="mr-2" />
          Following
        </>
      ) : (
        <>
          <Bell size={iconSize} className="mr-2" />
          Follow {artistName ?? "Artist"}
        </>
      )}
    </Button>
  );
}
