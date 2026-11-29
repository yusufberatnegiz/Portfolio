"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { onShelfEntry, useStore } from "@/lib/store";
import { EjectGlyph } from "./icons";

// The entry Start pushed → Eject = history.back() (never push "/"); otherwise link to "/".
export function BackToShelf({ className }: { className?: string }) {
  const entry = useStore((s) => s.shelfEntry);
  const pathname = usePathname();
  if (entry && onShelfEntry(pathname)) {
    return (
      <button type="button" className={className} onClick={() => window.history.back()}>
        <EjectGlyph /> Eject
      </button>
    );
  }
  return (
    <Link href="/" prefetch={false} className={className}>
      Back to shelf
    </Link>
  );
}
