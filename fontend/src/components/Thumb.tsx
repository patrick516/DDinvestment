import { Wine } from "lucide-react";
import { imageUrl } from "@/lib/api";

// The small square photo of an item, or a glass icon when it has no photo
export default function Thumb({
  image,
  name,
  size = 56,
}: {
  image?: string;
  name: string;
  size?: number;
}) {
  return (
    <div
      style={{ width: size, height: size }}
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-secondary"
    >
      {image ? (
        <img
          src={imageUrl(image)}
          alt={name}
          className="h-full w-full object-cover"
        />
      ) : (
        <Wine size={size * 0.4} className="text-muted-foreground" />
      )}
    </div>
  );
}
