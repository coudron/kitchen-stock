import { ImageIcon } from "lucide-react";
import Image from "next/image";
import { cn } from "@/lib/utils";

/** Square item photo with a neutral placeholder when there is none yet. */
export function ItemPhoto({
  src,
  alt,
  sizes = "96px",
  className,
}: {
  src: string | null;
  alt: string;
  sizes?: string;
  className?: string;
}) {
  return (
    <div className={cn("relative size-16 shrink-0 overflow-hidden rounded-lg bg-muted", className)}>
      {src ? (
        <Image src={src} alt={alt} fill sizes={sizes} className="object-cover" />
      ) : (
        <div className="flex size-full items-center justify-center text-muted-foreground/60">
          <ImageIcon className="size-1/3" aria-hidden />
        </div>
      )}
    </div>
  );
}
