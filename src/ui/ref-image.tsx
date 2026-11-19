"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

interface RefImageProps {
  /** Preferred (thumbnail) source. */
  src: string;
  /** Full-size source used if the thumbnail fails. */
  fallbackSrc?: string;
  alt: string;
  className?: string;
  eager?: boolean;
}

/**
 * Reference image that fades in once decoded and falls back to the original
 * file when the WebP thumbnail is missing.
 */
export function RefImage({ src, fallbackSrc, alt, className, eager }: RefImageProps) {
  const ref = useRef<HTMLImageElement>(null);
  const [current, setCurrent] = useState(src);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setCurrent(src);
    setLoaded(false);
  }, [src]);

  // An image can finish loading before hydration, when React's onLoad never fires.
  useEffect(() => {
    const img = ref.current;
    if (img?.complete && img.naturalWidth > 0) setLoaded(true);
  }, [current]);

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={ref}
      src={current}
      alt={alt}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      draggable={false}
      data-loaded={loaded}
      onLoad={() => setLoaded(true)}
      onError={() => {
        if (fallbackSrc && current !== fallbackSrc) setCurrent(fallbackSrc);
      }}
      className={cn("dd-img", className)}
    />
  );
}
