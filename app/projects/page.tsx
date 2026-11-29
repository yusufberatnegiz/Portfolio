import { ViewTransition } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { projects } from "@/lib/content";
import { Header } from "@/components/site/Header";
import { ExternalGlyph } from "@/components/site/icons";
import ui from "@/components/site/ui.module.css";
import { keepWhole } from "@/components/site/KeepWhole";
import { PageEnd } from "@/components/site/PageEnd";
import styles from "./projects.module.css";

export const metadata: Metadata = {
  title: "Projects",
  description:
    "All projects as a list: what each one does, the proof, my role and the main technologies.",
};

const words = [
  "No",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
];
const count = (n: number) => words[n] ?? String(n);

/** The proof line for the list: a result when the project has one, otherwise where the work lives (a link).
 *  Sourced fields only. */
function proof(
  p: (typeof projects)[number],
): { text: string; href?: string } | undefined {
  if (p.result)
    return {
      text: p.resultLabel
        ? `${p.resultLabel}: ${p.result.replace(/^([A-Z])(?=[a-z])/, (c) => c.toLowerCase())}`
        : p.result,
    };
  if (p.live)
    return {
      text: `Live at ${new URL(p.live).hostname.replace(/^www\./, "")}`,
      href: p.live,
    };
  if (p.repo && p.repo !== "private")
    return { text: "Code on GitHub", href: p.repo };
  return undefined;
}

/** The recruiter's list (the shelf's plain alternative): each row carries its project's colour, which fills the row on
 *  hover the way the case-study band fills its page. */
export default function ProjectsPage() {
  return (
    <>
      <Header />
      <main id="main" className={`${styles.main} ambient`}>
        <p className={ui.label}>Work</p>
        <h1 className={ui.pageTitle}>Projects</h1>
        <p className={styles.count}>
          {count(projects.length)} projects: what each one does, the proof, my
          role and the stack.
        </p>
        <ul className={styles.list} role="list">
          {projects.map((p) => {
            const line = proof(p);
            return (
              <ViewTransition
                key={p.slug}
                name={`band-${p.slug}`}
                share="band-morph"
                default="none"
              >
                <li
                  className={styles.row}
                  style={{
                    ["--band" as string]: `var(--band-${p.accent})`,
                    ["--motif" as string]: `url(/bg/motif/${p.slug}.svg)`,
                  }}
                >
                  {/* The project's own icon from its case-study band: the row is a small copy of that band. */}
                  <span className={styles.motif} aria-hidden="true" />
                  <h2 className={styles.name}>
                    <span className={styles.swatch} aria-hidden="true" />
                    <Link href={`/projects/${p.slug}`} className={styles.link}>
                      {p.spineTitle}
                    </Link>
                  </h2>
                  <div className={styles.what}>
                    <p className={styles.sentence}>{keepWhole(p.oneLiner)}</p>
                    {line && (
                    <p className={styles.proof}>
                      {line.href ? (
                        <a
                          href={line.href}
                          className={styles.proofLink}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {line.text}
                          <ExternalGlyph />
                          <span className="visually-hidden">
                            {" "}
                            (opens in a new tab)
                          </span>
                        </a>
                      ) : (
                        line.text
                      )}
                    </p>
                  )}
                  </div>
                  <p className={styles.meta}>
                    {p.role && (
                      <span className={styles.role}>{keepWhole(p.role)}</span>
                    )}
                    {p.role && " · "}
                    {p.tech.slice(0, 3).join(", ")}
                  </p>
                  <svg
                    className={styles.open}
                    width="20"
                    height="20"
                    viewBox="0 0 20 20"
                    aria-hidden="true"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                  >
                    <path d="M4 10h11M11 5l5 5-5 5" />
                  </svg>
                </li>
              </ViewTransition>
            );
          })}
        </ul>
      </main>
      <PageEnd label="Next" title="Write to me" href="/contact" />
    </>
  );
}
