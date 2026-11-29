"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { site as cv } from "@/lib/site";
import { CV_HREF, socialLinks } from "./contact";
import styles from "./Header.module.css";

export function Header() {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const home = path === "/";
  // The page you are on (a project page counts as Projects).
  const here = (href: string) =>
    path === href || path.startsWith(`${href}/`)
      ? ("page" as const)
      : undefined;
  const linksRef = useRef<HTMLDivElement>(null);

  // The Links menu closes on Esc (before the shelf's Esc rules) and on a press outside it.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      setOpen(false);
      linksRef.current?.querySelector("button")?.focus();
    };
    const onDown = (e: PointerEvent) => {
      if (!linksRef.current?.contains(e.target as Node)) setOpen(false);
    };
    // Tabbing out of the menu closes it.
    const onFocusOut = (e: FocusEvent) => {
      if (!linksRef.current?.contains(e.relatedTarget as Node | null))
        setOpen(false);
    };
    const box = linksRef.current;
    window.addEventListener("keydown", onKey, true); // capture: runs before the shelf's Esc rules
    document.addEventListener("pointerdown", onDown);
    box?.addEventListener("focusout", onFocusOut);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      document.removeEventListener("pointerdown", onDown);
      box?.removeEventListener("focusout", onFocusOut);
    };
  }, [open]);

  return (
    <header className={styles.header} data-home={home || undefined}>
      <a href="#main" className={styles.skip}>
        Skip to content
      </a>
      <Link href="/" prefetch={false} className={styles.wordmark}>
        {cv.name}
      </Link>
      <nav aria-label="Main" className={styles.nav}>
        <Link
          href="/projects"
          className={styles.link}
          aria-current={here("/projects")}
        >
          Projects
        </Link>
        <Link
          href="/about"
          className={styles.link}
          aria-current={here("/about")}
        >
          About
        </Link>
        <a href={CV_HREF} download className={styles.link}>
          CV
          <span className="visually-hidden"> (PDF download)</span>
        </a>
        <div className={styles.links} ref={linksRef}>
          <button
            type="button"
            className={styles.link}
            aria-expanded={open}
            aria-controls="header-links"
            onClick={() => setOpen((o) => !o)}
          >
            Links
            <svg
              className={styles.chevron}
              width="12"
              height="12"
              viewBox="0 0 12 12"
              aria-hidden="true"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
            >
              <path d="M3 4.5l3 3 3-3" />
            </svg>
          </button>
          <ul id="header-links" className={styles.menu} hidden={!open}>
            {socialLinks.map((l) => (
              <li key={l.label}>
                <a
                  href={l.href}
                  className={styles.link}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  {l.label}
                  <span className="visually-hidden"> (opens in a new tab)</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
        <Link
          href="/contact"
          prefetch={false}
          className={styles.link}
          aria-current={here("/contact")}
        >
          Contact
        </Link>
      </nav>
    </header>
  );
}
