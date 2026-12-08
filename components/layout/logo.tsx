import Link from "next/link";
import { cn } from "@/lib/utils";

/** Three rising bars: one per level. */
export function LogoMark({ className, inverted }: { className?: string; inverted?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={cn("size-6", className)} aria-hidden="true">
      <rect x="2" y="14" width="5.5" height="8" rx="1" className={inverted ? "fill-white/60" : "fill-brand-300"} />
      <rect x="9.25" y="8" width="5.5" height="14" rx="1" className={inverted ? "fill-white/80" : "fill-brand-500"} />
      <rect x="16.5" y="2" width="5.5" height="20" rx="1" className={inverted ? "fill-white" : "fill-brand-600"} />
    </svg>
  );
}

export function Logo({ className, inverted }: { className?: string; inverted?: boolean }) {
  return (
    <Link
      href="/"
      className={cn(
        "inline-flex items-center gap-2 text-[17px] font-semibold tracking-tight",
        inverted ? "text-white" : "text-neutral-950",
        className,
      )}
    >
      <LogoMark inverted={inverted} />
      LearnPath
    </Link>
  );
}
