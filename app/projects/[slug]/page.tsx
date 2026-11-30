import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getProject, nextProject, projects } from "@/lib/content";
import { Header } from "@/components/site/Header";
import { BackToShelf } from "@/components/site/BackToShelf";
import { ProjectView } from "@/components/site/ProjectView";
import styles from "./project.module.css";

export const dynamicParams = false;

export function generateStaticParams() {
  return projects.map((p) => ({ slug: p.slug }));
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const project = getProject((await params).slug);
  if (!project) return {};
  return { title: project.title, description: project.oneLiner };
}

export default async function ProjectPage({ params }: Props) {
  const { slug } = await params;
  const project = getProject(slug);
  if (!project) notFound();
  const next = nextProject(slug);

  return (
    <>
      <Header />
      <ProjectView
        project={project}
        next={next}
        back={<BackToShelf className={styles.back} />}
        end={<BackToShelf end className={styles.all} />}
      />
    </>
  );
}
