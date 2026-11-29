"use client";

import { useEffect, useRef } from "react";

/** A muted, looping clip of the project's own footage. It starts by itself only when motion is allowed (the site's
 *  own choice on <html data-motion>, else the OS setting); the controls are always there, so it can be paused. */
export function Footage({
  src,
  poster,
  width,
  height,
  label,
  className,
}: {
  src: string;
  poster: string;
  width: number;
  height: number;
  label: string;
  className?: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const choice = document.documentElement.dataset.motion;
    const reduced =
      choice === "reduced" ||
      (choice !== "full" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    if (!reduced) video.play().catch(() => {});
  }, []);

  return (
    <video
      ref={ref}
      className={className}
      poster={poster}
      width={width}
      height={height}
      muted
      loop
      playsInline
      controls
      preload="metadata"
      aria-label={label}
    >
      <source src={src} type="video/mp4" />
    </video>
  );
}
