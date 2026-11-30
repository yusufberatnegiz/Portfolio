import { z } from "zod";
import projectsJson from "@/content/projects.json";

// No JIT: zod's `Function("")` probe is a CSP eval violation (vercel.json has no 'unsafe-eval').
z.config({ jitless: true });

// Content drafts mark unknowns with TODO(verify). Nothing marked that way may render as fact,
// so the loader removes those sentences / list items before the UI sees them.
const TODO = "TODO(verify)";

export function stripTodo(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  if (!value.includes(TODO)) return value.trim() || undefined;
  const kept = value
    .split(/(?<=[.;])\s+/)
    .filter((part) => !part.includes(TODO))
    .join(" ")
    .replace(/[;,]\s*$/, "")
    .trim();
  return kept || undefined;
}

const accents = ["amber", "clay", "grey", "sage", "steel", "stone", "sand", "lilac", "graphite"] as const;
export type Accent = (typeof accents)[number];

const rawProject = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string(),
  /** Shorter form of the name for the CD spine, when the full name cannot be read there. */
  spineTitle: z.string().optional(),
  oneLiner: z.string(),
  role: z.unknown(),
  contribution: z.unknown(),
  /** The same work as short scannable points (optional; the page falls back to the contribution paragraph). */
  highlights: z.array(z.string()).optional(),
  /** Heading for the image gallery (default "Screenshots"). */
  galleryTitle: z.string().optional(),
  /** Heading for the contribution (default "What I did"; "What I'm doing" for work in progress). */
  contributionLabel: z.string().optional(),
  /** The project's own footage: a short muted loop shown above the gallery. */
  footage: z
    .object({ file: z.string(), poster: z.string(), width: z.number(), height: z.number(), caption: z.string(), alt: z.string() })
    .optional(),
  /** Not built yet (designed or in progress): its stack is planned, not used. */
  inProgress: z.boolean().optional(),
  /** Label for the outcome (default "Result"; "Status" for work in progress). */
  resultLabel: z.string().optional(),
  /** Headline figures, each from resultText (optional). */
  stats: z.array(z.object({ value: z.string(), label: z.string() })).optional(),
  teamSize: z.number().int().positive().nullable(),
  year: z.union([z.number(), z.string()]).nullable(),
  duration: z.string().nullable(),
  tech: z.array(z.string()),
  live: z.string().url().nullable(),
  repo: z.union([z.literal("private"), z.string().url()]).nullable(),
  result: z.string().nullable(),
  problem: z.unknown(),
  approach: z.unknown(),
  resultText: z.unknown(),
  images: z.array(
    z.object({ file: z.string(), sourceUrl: z.string(), alt: z.string().optional(), caption: z.string().optional(), width: z.number().optional(), height: z.number().optional() }),
  ),
  order: z.number().int(),
  featured: z.boolean(),
  accent: z.enum(accents),
});

export type Project = {
  slug: string;
  title: string;
  spineTitle: string;
  oneLiner: string;
  role?: string;
  contribution?: string;
  highlights?: string[];
  galleryTitle?: string;
  contributionLabel?: string;
  inProgress?: boolean;
  footage?: { src: string; poster: string; width: number; height: number; caption: string; alt: string };
  resultLabel?: string;
  stats?: { value: string; label: string }[];
  teamSize?: number;
  year?: number;
  duration?: string;
  tech: string[];
  live?: string;
  repo?: string | "private";
  result?: string;
  problem?: string;
  approach?: string;
  resultText?: string;
  images: { src: string; alt: string; caption?: string; width?: number; height?: number }[];
  order: number;
  featured: boolean;
  accent: Accent;
};

function toProject(raw: z.infer<typeof rawProject>): Project {
  return {
    slug: raw.slug,
    title: raw.title,
    spineTitle: raw.spineTitle ?? raw.title,
    oneLiner: stripTodo(raw.oneLiner) ?? raw.title,
    role: stripTodo(raw.role),
    contribution: stripTodo(raw.contribution),
    highlights: raw.highlights,
    galleryTitle: raw.galleryTitle,
    contributionLabel: raw.contributionLabel,
    inProgress: raw.inProgress,
    footage: raw.footage && {
      ...raw.footage,
      src: `/projects/${raw.slug}/${raw.footage.file}`,
      poster: `/projects/${raw.slug}/${raw.footage.poster}`,
    },
    resultLabel: raw.resultLabel,
    stats: raw.stats,
    teamSize: raw.teamSize ?? undefined,
    year: typeof raw.year === "number" ? raw.year : undefined,
    duration: stripTodo(raw.duration),
    tech: raw.tech.filter((t) => !t.includes(TODO)),
    live: raw.live ?? undefined,
    repo: raw.repo ?? undefined,
    result: stripTodo(raw.result),
    problem: stripTodo(raw.problem),
    approach: stripTodo(raw.approach),
    resultText: stripTodo(raw.resultText),
    // Only images copied into public/projects/<slug>/ are served.
    images: raw.images
      .filter((i) => !/logo/i.test(i.file))
      .map((i) => ({
        src: `/projects/${raw.slug}/${i.file.split("/").pop()}`,
        alt: i.alt ?? `${raw.title} screenshot`,
        caption: i.caption,
        width: i.width,
        height: i.height,
      })),
    order: raw.order,
    featured: raw.featured,
    accent: raw.accent,
  };
}

export function parseProjects(data: unknown): Project[] {
  return z.array(rawProject).parse(data).map(toProject).sort((a, b) => a.order - b.order);
}

export const projects: Project[] = parseProjects(projectsJson);

export function getProject(slug: string): Project | undefined {
  return projects.find((p) => p.slug === slug);
}

export function nextProject(slug: string): Project {
  const i = projects.findIndex((p) => p.slug === slug);
  return projects[(i + 1) % projects.length];
}

