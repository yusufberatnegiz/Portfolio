import Link from "next/link";
import styles from "./ui.module.css";

/** The closing block of About, Projects and Contact: one large next step, like the case studies' "Next up". */
export function PageEnd({
  label,
  title,
  href,
}: {
  label: string;
  title: string;
  href: string;
}) {
  return (
    <footer className={styles.end}>
      <nav aria-label="Next page">
        <Link href={href} prefetch={false} className={styles.endLink}>
          <span className={styles.endLabel}>{label}</span>
          <span className={styles.endRow}>
            {title}
            <svg
              className={styles.endArrow}
              viewBox="0 0 20 20"
              aria-hidden="true"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
            >
              <path d="M3 10h13M11 4l6 6-6 6" />
            </svg>
          </span>
        </Link>
      </nav>
    </footer>
  );
}
