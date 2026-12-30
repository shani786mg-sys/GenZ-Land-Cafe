import Image from "next/image";
import logo from "@/assets/brand/logo.png";
import { site } from "@/config/site";

export function Logo({ className, eager = false }: { className?: string; eager?: boolean }) {
  return (
    <Image
      src={logo}
      alt={site.name}
      sizes="180px"
      loading={eager ? "eager" : "lazy"}
      className={`w-auto ${className ?? ""}`}
    />
  );
}
