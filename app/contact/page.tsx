import type { Metadata } from "next";
import { cv } from "@/lib/cv";
import { Header } from "@/components/site/Header";
import { CV_HREF } from "@/components/site/contact";
import { ExternalGlyph } from "@/components/site/icons";
import ui from "@/components/site/ui.module.css";
import { PageEnd } from "@/components/site/PageEnd";
import { CopyEmail } from "./CopyEmail";
import styles from "./contact.module.css";

export const metadata: Metadata = {
  title: "Contact",
  description: `Email, LinkedIn, GitHub, Instagram and CV of ${cv.name}.`,
};

/** The last path segment of a profile URL: the handle people search for. */
const handle = (url: string) =>
  new URL(url).pathname.split("/").filter(Boolean).pop() ?? url;

/** Contact: the address first and large, then every other channel as one row each. */
export default function ContactPage() {
  const email = cv.links.email;
  const rows = [
    {
      label: "LinkedIn",
      value: cv.name,
      href: cv.links.linkedin,
      external: true,
    },
    {
      label: "GitHub",
      value: handle(cv.links.github),
      href: cv.links.github,
      external: true,
    },
    {
      label: "Instagram",
      value: `@${handle(cv.links.instagram)}`,
      href: cv.links.instagram,
      external: true,
    },
    { label: "CV", value: "PDF download", href: CV_HREF, download: true },
  ];

  return (
    <>
      <Header />
      <main id="main" className={`${styles.main} ambient`}>
        <div className={styles.intro}>
          <div>
            <p className={ui.label}>Contact</p>
            <h1 className={ui.pageTitle}>Write to me</h1>
            <p className={styles.lead}>Based in {cv.location}.</p>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/contact/memoji.png"
            alt="My Memoji making a call-me gesture"
            width={493}
            height={440}
            className={styles.memoji}
          />
        </div>

        <div className={styles.emailRow}>
          <a href={`mailto:${email}`} className={styles.email}>
            {/* Break only at the @ on narrow screens. */}
            {email.split("@")[0]}
            <wbr />@{email.split("@")[1]}
          </a>
          <CopyEmail email={email} />
        </div>

        <ul className={styles.rows} aria-label="Other channels" role="list">
          {rows.map((r) => (
            <li key={r.label}>
              <a
                href={r.href}
                className={styles.row}
                {...(r.external
                  ? { target: "_blank", rel: "noopener noreferrer" }
                  : {})}
                {...(r.download ? { download: true } : {})}
              >
                <span className={styles.rowLabel}>{r.label}</span>
                <span className={styles.rowValue}>
                  {r.value}
                  {r.external && <ExternalGlyph />}
                  {r.download && (
                    <svg
                      width="12"
                      height="12"
                      viewBox="0 0 12 12"
                      aria-hidden="true"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                    >
                      <path d="M6 1.5v7M2.5 5.5L6 9l3.5-3.5M2 11h8" />
                    </svg>
                  )}
                </span>
                {r.external && (
                  <span className="visually-hidden"> (opens in a new tab)</span>
                )}
              </a>
            </li>
          ))}
        </ul>
      </main>
      <PageEnd label="Next" title="The projects" href="/projects" />
    </>
  );
}
