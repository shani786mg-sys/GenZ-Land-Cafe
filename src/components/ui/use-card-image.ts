"use client";

import { useEffect, useState } from "react";

/** Next Image calls onLoad after decoding, including images cached before hydration. */
export function useCardImage(src: string | null) {
  const [settled, setSettled] = useState<{ src: string; failed: boolean } | null>(null);
  const [slow, setSlow] = useState<string | null>(null);
  const pending = !!src && settled?.src !== src;

  // An offscreen lazy photo or a stalled request must not lock up the menu.
  // Leave just the photo skeleton up until the image actually settles.
  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(() => setSlow(src), 2500);
    return () => clearTimeout(timer);
  }, [pending, src]);

  return {
    loading: pending && slow !== src,
    pending,
    failed: settled?.src === src && settled.failed,
    onLoad: () => src && setSettled({ src, failed: false }),
    onError: () => src && setSettled({ src, failed: true }),
  };
}
