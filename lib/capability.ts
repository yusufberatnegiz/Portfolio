// Capability and fallback layers. Pure decisions on top, browser probes below.
// Light on purpose (detect-gpu is loaded with import()): SceneHost imports the notice copy and retry flag.

export type Quality = "full" | "mobile";
export type Capability = { ok: true; quality: Quality; isMobile: boolean } | { ok: false; reason: string };

export type ProbeResult = {
  webgl2: boolean;
  /** detect-gpu tier 0-3; null when the check was skipped (force3d / retry). */
  tier: number | null;
  isMobile: boolean;
};

/** Tier 0 → list; tier 1 or a phone → mobile materials; otherwise full. */
export function decideCapability(p: ProbeResult): Capability {
  if (!p.webgl2) return { ok: false, reason: "webgl2" };
  if (p.tier === 0) return { ok: false, reason: "gpu" };
  const quality: Quality = p.isMobile || p.tier === 1 ? "mobile" : "full";
  return { ok: true, quality, isMobile: p.isMobile };
}

export const FPS_DROP = 24;
export const FPS_FALLBACK = 20;

/** First low sample drops quality; after that only < 20 FPS falls back to the list. */
export function decideFps(avg: number, qualityDropped: boolean): "ok" | "drop" | "fallback" {
  if (avg >= FPS_DROP) return "ok";
  if (!qualityDropped) return "drop";
  return avg < FPS_FALLBACK ? "fallback" : "ok";
}

export const FPS_WARMUP_MS = 2000;
export const FPS_WINDOW_MS = 3000;

export const FALLBACK_TEXT = "3D is running slowly on this device. Switched to the list.";
export const LOAD_FAILED_TEXT = "3D could not load. Switched to the list.";

/** "Try 3D again" skips the GPU tier and FPS checks (the visitor asked for 3D); WebGL2 is still required. */
export const retry3D = { forced: false };

export function hasWebGL2(): boolean {
  try {
    return !!document.createElement("canvas").getContext("webgl2");
  } catch {
    return false;
  }
}

/** Test-only override: `?force3d=1` skips the GPU tier and FPS checks (headless Playwright). */
export function forced3D(): boolean {
  try {
    return new URLSearchParams(window.location.search).get("force3d") === "1";
  } catch {
    return false;
  }
}

export async function probe(skipGpuCheck: boolean): Promise<Capability> {
  const webgl2 = hasWebGL2();
  const isMobile = window.matchMedia("(pointer: coarse)").matches;
  if (!webgl2 || skipGpuCheck) return decideCapability({ webgl2, tier: null, isMobile });
  try {
    const { getGPUTier } = await import("detect-gpu");
    // Benchmarks are self-hosted (copied from node_modules/detect-gpu/dist/benchmarks).
    const gpu = await getGPUTier({ benchmarksURL: "/detect-gpu" });
    return decideCapability({ webgl2, tier: gpu.tier, isMobile: gpu.isMobile ?? isMobile });
  } catch {
    // Unknown GPU: let the FPS sample decide.
    return decideCapability({ webgl2, tier: null, isMobile });
  }
}
