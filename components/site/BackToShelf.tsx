"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { onShelfEntry, useStore } from "@/lib/store";
import { EjectGlyph } from "./icons";

// The entry Start pushed → Eject = history.back() (never push "/"). Opened from the list → back to the list.
// Otherwise a link to "/". `end`: the page's last row, where the fallback is the list link.
export function BackToShelf({ className, end = false }: { className?: string; end?: boolean }) {
  const entry = useStore((s) => s.shelfEntry);
  const fromPath = useStore((s) => s.fromPath);
  const pathname = usePathname();
  if (entry && onShelfEntry(pathname)) {
    return (
      <button type="button" className={className} onClick={() => window.history.back()}>
        <EjectGlyph /> Eject
      </button>
    );
  }
  if (end) {
    return (
      <Link href="/projects" className={className}>
        All projects
      </Link>
    );
  }
  if (fromPath === "/projects") {
    return (
      <button type="button" className={className} onClick={() => window.history.back()}>
        Back to projects
      </button>
    );
  }
  return (
    <Link href="/" prefetch={false} className={className}>
      Back to shelf
    </Link>
  );
}
