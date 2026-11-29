import type { Metadata } from "next";
import "./globals.css";
import { site as cv } from "@/lib/site";
import { SceneHost } from "@/components/scene/SceneHost";

export const metadata: Metadata = {
  title: { default: `${cv.name}, software developer`, template: `%s · ${cv.name}` },
  description: "Projects, CV and contact of a software developer. Each project is a CD on a shelf.",
};

const MOTION = `try{var m=JSON.parse(localStorage.getItem("portfolio.prefs.v1")||"{}").motion;if(m)document.documentElement.dataset.motion=m}catch(e){}`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        {/* The site's own motion choice (set in the 3D scene) for CSS: <html data-motion="reduced"|"full">. */}
        <script dangerouslySetInnerHTML={{ __html: MOTION }} />
        {/* Persistent 3D host: mounts the lazy scene only on "/". */}
        <SceneHost />
        {children}
      </body>
    </html>
  );
}
