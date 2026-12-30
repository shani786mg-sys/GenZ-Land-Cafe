"use client";

import { Printer } from "lucide-react";
import { useEffect } from "react";
import { button } from "@/components/ui/button";

const PX_PER_MM = 96 / 25.4;

/** Sets the page to the length of this receipt, so a roll isn't fed for nothing. */
export function PrintButton() {
  useEffect(() => {
    const paper = document.querySelector<HTMLElement>(".paper");
    if (!paper) return;
    const style = document.createElement("style");
    const size = () => {
      const height = Math.ceil(paper.getBoundingClientRect().height / PX_PER_MM) + 6;
      style.textContent = `@page { size: 80mm ${height}mm; margin: 0 }`;
    };
    document.head.append(style);
    size();
    const observer = new ResizeObserver(size);
    observer.observe(paper);
    return () => {
      observer.disconnect();
      style.remove();
    };
  }, []);
  return (
    <button type="button" onClick={() => window.print()} className={button("primary", "md", "print:hidden")}>
      <Printer size={20} aria-hidden />
      Print
    </button>
  );
}
