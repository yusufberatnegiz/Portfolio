import type { Metadata } from "next";
import Link from "next/link";
import { cv } from "@/lib/cv";
import { projects } from "@/lib/content";
import { Header } from "@/components/site/Header";
import { ExternalGlyph } from "@/components/site/icons";
import { PageEnd } from "@/components/site/PageEnd";
import { CV_HREF, monthYear, monthYearLong } from "@/components/site/contact";
import ui from "@/components/site/ui.module.css";
import styles from "./about.module.css";

export const metadata: Metadata = {
  title: "About",
  description: `Education, internships, skills and contact details of ${cv.name}.`,
};

function Mark({ children }: { children: React.ReactNode }) {
  return <strong className={styles.mark}>{children}</strong>;
}

const article = (word: string) => (/^[AEIOU]/i.test(word) ? "an" : "a");
const span = (start: string, end: string | null) =>
  end
    ? `${monthYear(start)} to ${monthYear(end)}`
    : `${monthYear(start)} to present`;

/** How a skill is written in a project's stack, where the CV names it differently. */
const stackName: Record<string, string> = {
  "Vision LLMs (Claude)": "Claude",
  YOLO: "YOLOv8n",
};
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Each project whose stack names one of these skills as a whole name, with the skills it matched. */
function usedIn(items: string[]) {
  const names = items.map((i) => ({
    skill: i,
    re: new RegExp(
      `(^|[^a-z0-9+#])${esc(stackName[i] ?? i)}(?![a-z0-9+#])`,
      "i",
    ),
  }));
  return projects
    .map((p) => ({
      p,
      skills: names
        .filter((n) => p.tech.some((t) => n.re.test(t)))
        .map((n) => n.skill),
    }))
    .filter((m) => m.skills.length > 0);
}

/** A project named in a sentence: its CD ring, then its name. */
function ProjectLink({ p }: { p: (typeof projects)[number] }) {
  return (
    <Link
      href={`/projects/${p.slug}`}
      className={styles.usedLink}
      style={{ ["--band" as string]: `var(--band-${p.accent})` }}
    >
      {p.spineTitle}
    </Link>
  );
}

/** A project as a chip (the 404 shelf style): its CD ring and name on a 44 px pill. */
function ProjectChip({ p, note }: { p: (typeof projects)[number]; note?: string }) {
  return (
    <Link
      href={`/projects/${p.slug}`}
      className={styles.chip}
      style={{ ["--band" as string]: `var(--band-${p.accent})` }}
    >
      <span className={styles.chipDisc} aria-hidden="true" />
      {p.spineTitle}
      {note && <span className={styles.chipNote}>{note}</span>}
    </Link>
  );
}

/** "A, B and C". */
const list = (items: React.ReactNode[]) =>
  items.flatMap((item, i) => (i === 0 ? [item] : [i === items.length - 1 ? " and " : ", ", item]));

export default function AboutPage() {
  const edu = cv.education[0];
  const languages = cv.spokenLanguages;
  const live = projects.filter((p) => p.live);

  return (
    <>
      <Header />
      <main id="main" className={`${styles.main} ambient`}>
        {/* The display line says who; the rest of the story sits in the body grid's 2fr column. Sourced from cv. */}
        <section className={`${styles.hero} ribbon`} aria-labelledby="about-title">
          <p className={`${ui.label} ${styles.heroLabel}`}>About</p>
          {/* The header already shows the name: the title says what, the story opens with who. */}
          <h1
            id="about-title"
            className={`${ui.pageTitle} ${styles.heroTitle}`}
          >
            {cv.title} in {cv.location}
          </h1>
          <div className={styles.story}>
            {edu && (
              <p>
                I&apos;m {cv.name}. I study <Mark>{edu.degree}</Mark> at{" "}
                <span className={styles.keep}>{edu.school}</span> and graduate
                in {monthYearLong(edu.graduation)}.
              </p>
            )}
            {cv.experience
              .filter((e) => !e.end)
              .map((e) => (
                <p key={e.company}>
                  Since {monthYearLong(e.start)} I have been {article(e.role)}{" "}
                  <Mark>{e.role}</Mark> at{" "}
                  <span className={styles.keep}>{e.company}</span> (
                  {e.location.toLowerCase()}).
                </p>
              ))}
            {live.length > 0 && (
              <p>
                Live in production: {list(live.map((p) => <ProjectLink key={p.slug} p={p} />))}.
              </p>
            )}
            <p>
              I speak {languages.slice(0, -1).join(", ")} and{" "}
              {languages[languages.length - 1]}.
            </p>
            <p className={styles.storyActions}>
              <Link href="/projects" className={ui.pill}>
                See the projects
              </Link>
              <a href={CV_HREF} download className={ui.textLink}>
                Download CV (PDF)
              </a>
              <Link href="/contact" className={ui.textLink}>
                Contact
              </Link>
            </p>
          </div>
        </section>

        <section className={styles.block} aria-labelledby="experience">
          <h2 id="experience" className={styles.blockTitle}>
            Experience and education
          </h2>
          <div className={styles.jobs}>
            {cv.experience.map((e) => (
              <article key={e.company} className={styles.job}>
                <h3 className={styles.jobTitle}>
                  {e.role},{" "}
                  <span className={styles.keep}>{e.company}</span>
                </h3>
                <p className={styles.meta}>
                  {span(e.start, e.end)}, {e.location}
                  {e.link && (
                    <>
                      {", "}
                      <a
                        href={e.link}
                        className={styles.inline}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {new URL(e.link).hostname.replace(/^www\./, "")}
                        <ExternalGlyph />
                        <span className="visually-hidden">
                          {" "}
                          (opens in a new tab)
                        </span>
                      </a>
                    </>
                  )}
                </p>
                <ul className={styles.highlights} role="list">
                  {e.highlights.map((h) => (
                    <li key={h}>{h}</li>
                  ))}
                </ul>
              </article>
            ))}
            {edu && (
              <article className={styles.job}>
                <h3 className={styles.jobTitle}>
                  {edu.degree},{" "}
                  <span className={styles.keep}>{edu.school}</span>
                </h3>
                <p className={styles.meta}>
                  Graduating {monthYearLong(edu.graduation)}, {edu.location}
                </p>
              </article>
            )}
          </div>
        </section>

        <section className={styles.block} aria-labelledby="skills">
          <h2 id="skills" className={styles.blockTitle}>
            Skills
          </h2>
          {/* One row per group: the group, the skills in ink, then the projects that use them as chips. */}
          <dl className={styles.skills}>
            {Object.entries(cv.skills).map(([group, items]) => (
              <div key={group} className={styles.skillRow}>
                <dt>{group}</dt>
                <dd className={styles.skillNames}>{items.join(", ")}</dd>
                {usedIn(items).length > 0 && (
                  <dd>
                    <ul className={styles.chips} role="list" aria-label={`Projects using ${group}`}>
                      {usedIn(items).map(({ p }) => (
                        <li key={p.slug}>
                          <ProjectChip p={p} note={p.inProgress ? "planned" : undefined} />
                        </li>
                      ))}
                    </ul>
                  </dd>
                )}
              </div>
            ))}
          </dl>
        </section>
      </main>
      <PageEnd label="Next" title="Write to me" href="/contact" />
    </>
  );
}
