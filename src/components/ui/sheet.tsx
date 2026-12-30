"use client";

import { X } from "lucide-react";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { Announcer } from "@/components/ui/announcer";
import { iconButton } from "@/components/ui/button";

interface SheetProps {
  title: string;
  /** full: side panel. bottom: bottom sheet on phones, centred dialog on larger screens */
  side: "full" | "bottom";
  onClose: () => void;
  children: ReactNode;
  hideHeader?: boolean;
  width?: string;
}

/** Built on <dialog>, so focus trapping, Escape and inert background are native. */
export function Sheet({ title, side, onClose, children, hideHeader, width }: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.showModal();
    titleRef.current?.focus({ preventScroll: true });
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className="sheet"
      data-side={side}
      aria-label={title}
      style={width ? ({ "--sheet-w": width } as React.CSSProperties) : undefined}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        onClose();
      }}
      onClose={() => {
        if (!ref.current?.open) onClose();
      }}
    >
      <div
        className={
          hideHeader
            ? "absolute top-2 right-2 z-20 rounded-sm bg-background/85"
            : "flex shrink-0 items-center justify-between border-b border-border py-2 pr-2 pl-5"
        }
      >
        <h2
          ref={titleRef}
          tabIndex={-1}
          className={hideHeader ? "sr-only" : "font-display text-2xl font-bold uppercase outline-none"}
        >
          {title}
        </h2>
        <button type="button" className={iconButton} onClick={onClose} aria-label="Close">
          <X aria-hidden />
        </button>
      </div>
      {children}
      <Announcer />
    </dialog>
  );
}
