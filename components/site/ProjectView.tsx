import { ViewTransition } from "react";
import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import type { Project } from "@/lib/content";
import { site } from "@/lib/site";
import { CV_HREF } from "./contact";
import { Footage } from "./Footage";
import { ExternalGlyph } from "./icons";
import { Stage } from "./visuals/Stage";
import { scenes } from "./visuals/registry";
import styles from "@/app/projects/[slug]/project.module.css";

/** Keeps hyphenated words ("credit-based", "SegFormer-B0") and a number with its unit whole at line ends. */
function keepWhole(text: string): ReactNode {
  return text
    .replace(/(\d) (m|nm|mm)\b/g, "$1\u00a0$2")
    .replace(/USD (\d)/g, "USD\u00a0$1")
    .replace(/\b(Pi|Orin) (\d|Nano)\b/g, "$1\u00a0$2")
    .split(/(?<![\w.-])([\w.]{1,9}-[\w.]{1,9})(?![\w.-])/)
    .map((part, i) =>
      i % 2 ? (
        <span key={i} className={styles.nowrap}>
          {part}
        </span>
      ) : (
        part
      ),
    );
}

/** How many technologies the band's Stack fact names. */
const STACK_SHOWN = 5;

/** Three images: the narrowest (by aspect ratio) takes the right column beside the other two stacked. Column widths
 *  make both columns the same height: right/left = t * (1/a + 1/b), with a, b, t the aspect ratios. */
function galleryColumns(images: Project["images"]): CSSProperties | undefined {
  if (images.length !== 3) return undefined;
  const ar = images.map((i) =>
    i.width && i.height ? i.width / i.height : 1.5,
  );
  const t = Math.min(...ar);
  const [a, b] = ar.filter((_, i) => i !== ar.indexOf(t));
  return {
    ["--right" as string]: `${(t * (1 / a + 1 / b)).toFixed(3)}fr`,
  };
}

/** The project page body. Also drawn on the 3D TV screen, which must match the real page pixel for pixel:
 *  `preview` drops ids (the real page may be in the DOM at the same time) and the focus target.
 *  Order: first viewport = name, one line, role/team/year, what I did, links; then evidence. */
export function ProjectView({
  project,
  next,
  back,
  end,
  preview = false,
}: {
  project: Project;
  next: Project;
  back: ReactNode;
  /** The last row's right-hand link (default: All projects). */
  end?: ReactNode;
  preview?: boolean;
}) {
  const id = (s: string) => (preview ? undefined : s);
  const scene = scenes[project.slug];
  // A project without a scene shows its own footage in the band's stage column instead.
  const heroFootage = scene ? undefined : project.footage;

  const f = project.footage;
  const footage = f && (
    <figure className={styles.footage}>
      {preview ? (
        // The TV preview shows the poster frame only.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={f.poster}
          alt={f.alt}
          width={f.width}
          height={f.height}
          className={styles.footageMedia}
        />
      ) : (
        <Footage
          src={f.src}
          poster={f.poster}
          width={f.width}
          height={f.height}
          label={f.alt}
          className={styles.footageMedia}
        />
      )}
      <figcaption className={styles.caption}>
        {f.caption}
      </figcaption>
    </figure>
  );

  const facts = [
    { label: "Role", value: project.role },
    {
      label: "Team",
      value:
        project.teamSize &&
        (project.teamSize === 1 ? "Solo" : `${project.teamSize} people`),
    },
    {
      label: "Year",
      value: [project.year, project.duration].filter(Boolean).join(", "),
    },
    // The stack in the first screen: the keywords a recruiter scans for; the rest right under it.
    { label: "Stack", value: project.tech.slice(0, STACK_SHOWN).join(", ") },
    {
      label: project.inProgress ? "Also planned" : "Also used",
      value: project.tech.slice(STACK_SHOWN).join(", "),
    },
  ].filter((f) => f.value);

  const sections = [
    { title: "Problem", text: project.problem },
    { title: "Approach", text: project.approach },
  ].filter((s) => s.text);
  const result = project.resultText ?? project.result;
  const cut = result ? result.indexOf(". ") : -1;
  const lead = cut > 0 ? result!.slice(0, cut + 1) : result;
  const rest = cut > 0 ? result!.slice(cut + 2) : undefined;
  // The outcome leads in the band, unless it only restates the one-liner (Talkd: "Working iOS prototype.").
  const words = (t: string) =>
    t
      .toLowerCase()
      .replace(/[^a-z0-9 ]/g, "")
      .split(" ")
      .filter((w) => w.length > 3);
  const bandLead =
    lead && !words(lead).every((w) => words(project.oneLiner).includes(w))
      ? lead
      : undefined;
  const mail = (subject: string) =>
    `mailto:${site.links.email}?subject=${encodeURIComponent(subject)}`;

  return (
    <main id={id("main")} className={styles.main}>
      <article
        className={`${styles.panel}${project.title.length > 24 ? " long-title" : ""}`}
        style={{ ["--band" as string]: `var(--band-${project.accent})` }}
      >
        {/* The list row of this project shares the name, so it grows into this band (not in the TV preview). */}
        <ViewTransition
          name={preview ? undefined : `band-${project.slug}`}
          share="band-morph"
          default="none"
        >
          <header
            className={styles.band}
            style={{
              backgroundColor: `var(--band-${project.accent})`,
              ["--motif" as string]: `url(/bg/motif/${project.slug}.svg)`,
            }}
          >
            <div className={styles.bandTop}>
              <h1
                id={id("project-title")}
                tabIndex={preview ? undefined : -1}
                className={styles.title}
                data-long={project.title.length > 24 || undefined}
              >
                {project.title}
              </h1>
              {back}
            </div>
            <div className={scene || heroFootage ? styles.sceneGrid : styles.bandFlow}>
              <div className={styles.intro}>
                <p className={styles.oneLiner}>{keepWhole(project.oneLiner)}</p>
                {bandLead && (
                  <p className={styles.bandResult}>
                    <span className="visually-hidden">
                      {project.resultLabel ?? "Result"}:{" "}
                    </span>
                    {keepWhole(bandLead)}
                  </p>
                )}
                {!project.live && !project.repo && (
                  <div className={styles.links}>
                    <a
                      href={mail(`About: ${project.title}`)}
                      className={styles.bandPill}
                    >
                      Ask about this project
                    </a>
                  </div>
                )}
                {(project.live || project.repo) && (
                  <div className={styles.links}>
                    {project.live && (
                      <a
                        href={project.live}
                        className={styles.bandPill}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Live <ExternalGlyph />
                        <span className="visually-hidden">
                          {" "}
                          (opens in a new tab)
                        </span>
                      </a>
                    )}
                    {project.repo === "private" ? (
                      <>
                        <p className={styles.private}>Private repository</p>
                        <a
                          href={mail(`Code sample: ${project.title}`)}
                          className={styles.bandPill}
                        >
                          Ask for a code sample
                        </a>
                      </>
                    ) : (
                      project.repo && (
                        <a
                          href={project.repo}
                          className={styles.bandPill}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          GitHub <ExternalGlyph />
                          <span className="visually-hidden">
                            {" "}
                            (opens in a new tab)
                          </span>
                        </a>
                      )
                    )}
                  </div>
                )}
                {facts.length > 0 && (
                  <dl className={styles.facts}>
                    {facts.map((f) => (
                      <div
                        key={f.label}
                        data-wide={f.label === "Stack" || f.label.startsWith("Also") || undefined}
                      >
                        <dt>{f.label}</dt>
                        <dd>{keepWhole(String(f.value))}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>
              {heroFootage && <div className={styles.bandStage}>{footage}</div>}
              {scene && (
                <div className={styles.bandStage}>
                  <Stage
                    timing={scene.timing}
                    title={scene.title}
                    description={scene.description}
                    note={scene.note}
                    still={preview}
                  >
                    <scene.Art />
                  </Stage>
                </div>
              )}
              <div className={styles.bandMain}>
                {project.contribution && (
                  <div className={styles.did}>
                    <h2 className={styles.didLabel}>
                      {project.contributionLabel ?? "What I did"}
                    </h2>
                    {project.highlights?.length ? (
                      <ul className={styles.didList}>
                        {project.highlights.map((h) => (
                          <li key={h}>{keepWhole(h)}</li>
                        ))}
                      </ul>
                    ) : (
                      <p>{keepWhole(project.contribution)}</p>
                    )}
                  </div>
                )}
              </div>
            </div>
          </header>
        </ViewTransition>

        <div className={styles.body}>
          {result && !(bandLead && !rest && !project.stats) && (
            <section className={styles.result} aria-labelledby={id("h-result")}>
              <h2 id={id("h-result")} className={styles.sectionTitle}>
                {project.resultLabel ?? "Result"}
              </h2>
              <div>
                {/* The band already shows (and labels) the lead; here only when the band does not. */}
                {!bandLead && lead && (
                  <p className={styles.resultText}>{keepWhole(lead)}</p>
                )}
                {project.stats && (
                  <dl
                    className={styles.stats}
                    style={{ ["--n" as string]: project.stats.length }}
                  >
                    {project.stats.map((s) => (
                      <div key={s.label}>
                        <dt>{s.label}</dt>
                        <dd>{s.value}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                {rest && <p className={styles.resultMore}>{keepWhole(rest)}</p>}
              </div>
            </section>
          )}

          {project.footage && !heroFootage && (
            <section
              className={styles.section}
              aria-labelledby={id("h-footage")}
            >
              <h2 id={id("h-footage")} className={styles.sectionTitle}>
                Footage
              </h2>
              {footage}
            </section>
          )}

          {project.images.length > 0 && (
            <section
              className={styles.section}
              aria-labelledby={id("h-gallery")}
            >
              <h2 id={id("h-gallery")} className={styles.sectionTitle}>
                {project.galleryTitle ?? "Screenshots"}
              </h2>
              <div
                className={styles.gallery}
                data-count={project.images.length}
                data-shots={
                  project.images.every((i) => i.width && i.height && i.width / i.height < 0.7) || undefined
                }
                style={galleryColumns(project.images)}
              >
                {project.images.map((img) => (
                  <figure
                    key={img.src}
                    className={styles.figure}
                    data-tall={
                      project.images.length === 3 &&
                      img ===
                        project.images.reduce((m, x) =>
                          (x.width ?? 1) / (x.height ?? 1) <
                          (m.width ?? 1) / (m.height ?? 1)
                            ? x
                            : m,
                        )
                        ? true
                        : undefined
                    }
                    style={(() => {
                      const ar =
                        img.width && img.height ? img.width / img.height : 1.5;
                      return {
                        flex: `${ar} 1 ${(ar * 12).toFixed(2)}rem`,
                        maxWidth: `${(ar * 30).toFixed(2)}rem`,
                      };
                    })()}
                  >
                    <a
                      href={img.src}
                      target="_blank"
                      rel="noopener"
                      className={styles.imageLink}
                    >
                      {/* Static export with unoptimized images. */}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={img.src}
                        alt={img.alt}
                        width={img.width}
                        height={img.height}
                        loading="lazy"
                        className={styles.image}
                        style={
                          img.width && img.height
                            ? { aspectRatio: `${img.width} / ${img.height}` }
                            : undefined
                        }
                      />
                      <span className="visually-hidden">
                        {" "}
                        (full size, opens in a new tab)
                      </span>
                    </a>
                    {img.caption && (
                      <figcaption className={styles.caption}>
                        {img.caption}
                      </figcaption>
                    )}
                  </figure>
                ))}
              </div>
            </section>
          )}

          {/* Problem and approach in one section: the problem as the page's statement, the approach under it. */}
          {sections.length > 0 && (
            <section className={styles.section} aria-labelledby={id("h-story")}>
              <h2 id={id("h-story")} className={styles.sectionTitle}>
                {sections.map((s) => s.title).join(" and ")}
              </h2>
              <div className={styles.story}>
                {sections.map((s, i) => (
                  <div key={s.title}>
                    {i > 0 && <h3 className={styles.storyLabel}>{s.title}</h3>}
                    {/* A blank line in the content starts a new paragraph. */}
                    {s.text!.split("\n\n").map((para) => (
                      <p
                        key={para}
                        className={
                          // A short problem reads as the page's thesis; a long one stays body text.
                          s.title === "Problem" && s.text!.length < 170
                            ? styles.problem
                            : styles.prose
                        }
                      >
                        {keepWhole(para)}
                      </p>
                    ))}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        <section className={styles.talk} aria-labelledby={id("h-talk")}>
          <h2 id={id("h-talk")} className={styles.talkTitle}>
            Want to talk about {project.title}?
          </h2>
          <div className={styles.talkLinks}>
            <a
              href={mail(`About: ${project.title}`)}
              className={styles.talkPill}
            >
              Email me
            </a>
            <a href={CV_HREF} download className={styles.talkPill}>
              Download CV (PDF)
            </a>
          </div>
        </section>

        <nav className={styles.more} aria-label="More projects">
          <Link
            href={`/projects/${next.slug}`}
            className={styles.next}
            style={{ ["--next-band" as string]: `var(--band-${next.accent})` }}
          >
            <span className={styles.nextLabel}>Next up</span>
            {next.title}
          </Link>
          {end ?? (
            <Link href="/projects" className={styles.all}>
              All projects
            </Link>
          )}
        </nav>
      </article>
    </main>
  );
}

/** What the TV shows for the back control: the page's state right after a 3D arrival. */
export const previewBackClass = styles.back;
