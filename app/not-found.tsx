import type { Metadata } from "next";
import Link from "next/link";
import { projects } from "@/lib/content";
import { Header } from "@/components/site/Header";
import { PageEnd } from "@/components/site/PageEnd";
import ui from "@/components/site/ui.module.css";
import styles from "./not-found.module.css";

export const metadata: Metadata = { title: "Page not found" };

/** 404: the address is empty, so it shows what is on the shelf instead (each CD in its colour). */
export default function NotFound() {
  return (
    <>
      <Header />
      <main id="main" className={`${styles.main} ambient ribbon`}>
        <p className={ui.label}>Page not found</p>
        <h1 className={ui.pageTitle}>Nothing on this shelf.</h1>
        <p className={styles.lead}>
          There is no page at this address. Here is what is on the shelf:
        </p>
        <ul className={styles.shelf} role="list">
          {projects.map((p) => (
            <li key={p.slug}>
              <Link
                href={`/projects/${p.slug}`}
                className={styles.cd}
                style={{ ["--band" as string]: `var(--band-${p.accent})` }}
              >
                <span className={styles.disc} aria-hidden="true" />
                {p.spineTitle}
              </Link>
            </li>
          ))}
        </ul>
        <div className={styles.actions}>
          <Link href="/projects" className={ui.pill}>
            Projects as a list
          </Link>
          <Link href="/" prefetch={false} className={ui.textLink}>
            Back to the start
          </Link>
        </div>
      </main>
      <PageEnd label="Next" title="Write to me" href="/contact" />
    </>
  );
}
