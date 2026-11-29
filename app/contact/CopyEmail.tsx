"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./contact.module.css";

type Label = "idle" | "copied" | "blocked";
const text: Record<Label, string> = {
  idle: "Copy address",
  copied: "Copied",
  blocked: "Select and copy",
};
const said: Record<Label, string> = {
  idle: "",
  copied: "Email address copied",
  blocked: "Copy was blocked: select the address to copy it",
};

/** Copies the address. The button keeps one width (all labels share a cell); the result is announced beside it. */
export function CopyEmail({ email }: { email: string }) {
  const [label, setLabel] = useState<Label>("idle");
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <>
      <button
        type="button"
        className={styles.copy}
        data-state={label === "copied" ? "copied" : undefined}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(email);
            setLabel("copied");
          } catch {
            setLabel("blocked");
          }
          window.clearTimeout(timer.current);
          timer.current = window.setTimeout(() => setLabel("idle"), 2400);
        }}
      >
        <span className={styles.copyLabels}>
          {(Object.keys(text) as Label[]).map((k) => (
            <span
              key={k}
              data-off={k !== label || undefined}
              aria-hidden={k !== label || undefined}
            >
              {/* The check lives in its own label cell, so every state keeps one width. */}
              {k === "copied" && (
                <svg
                  className={styles.copyCheck}
                  viewBox="0 0 12 12"
                  aria-hidden="true"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                >
                  <path d="M2 6.5l2.5 2.5L10 3.5" />
                </svg>
              )}
              {text[k]}
            </span>
          ))}
        </span>
      </button>
      <span className="visually-hidden" role="status">
        {said[label]}
      </span>
    </>
  );
}
