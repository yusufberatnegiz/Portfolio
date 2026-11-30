"use client";

// Scene pieces. Each piece is its own component so the choreography (which only reads/writes `rig`)
// doesn't care whether the meshes come from the Blender GLB or the gray-box primitives.
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { ContactShadows, RoundedBox, Sparkles, Text, useGLTF, useTexture } from "@react-three/drei";
import {
  Box3,
  CanvasTexture,
  Color,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  AdditiveBlending,
  RepeatWrapping,
  SRGBColorSpace,
  Vector2,
  Vector3,
  type BufferGeometry,
  type Group,
  type Mesh,
  type Object3D,
  Object3D as Object3DClass,
  type DirectionalLight,
  type PointLight,
  type RectAreaLight,
  type SpotLight,
} from "three";
import { RectAreaLightUniformsLib } from "three/examples/jsm/lights/RectAreaLightUniformsLib.js";

RectAreaLightUniformsLib.init();
import type { Project } from "@/lib/content";
import type { Quality } from "@/lib/capability";
import { BOARD, CASE, UPRIGHT, DISC_R, DISC_T, GLB_SCALE as S, PLAYER, TRAY, TRAY_OUT, TV, rig, type Layout } from "./rig";

/** false = gray-box primitives (no GLB fetch). The one switch for the model swap. */
export const USE_GLB = true;
const PARTS_URL = "/models/parts.glb";
// Draco/Meshopt off: drei's Draco decoder path is a CDN, and the file is plain.
if (USE_GLB) useGLTF.preload(PARTS_URL, false, false);
/** Drops a failed (or loaded) GLB from the loader cache so a retry fetches it again. */
export const clearModels = () => USE_GLB && useGLTF.clear(PARTS_URL);

// troika cannot parse woff2; spines use the static Schibsted Grotesk woff (OFL, @fontsource/schibsted-grotesk).
export const SPINE_FONT = "/fonts/schibsted-grotesk-latin-500-normal.woff";
export const DISPLAY_FONT = "/fonts/doto-latin-700-normal.woff";
const INK = "#eee9e0";
const AMBER = "#f2a93b";
const PULL = 0.4;

/** Project band colour from the CSS tokens in app/globals.css (one source of truth). */
export const accentHex = (a: Project["accent"]) =>
  getComputedStyle(document.documentElement).getPropertyValue(`--band-${a}`).trim() || INK;

function useParts() {
  const { nodes } = useGLTF(PARTS_URL, false, false);
  return {
    geo: (name: string) => (nodes[name] as Mesh).geometry as BufferGeometry,
    pos: (name: string) => (nodes[name] as Object3D).position.clone().multiplyScalar(S),
  };
}

// Materials authored here (the GLB's are placeholders). Module scope: shared by every instance.
const M = {
  caseTray: new MeshStandardMaterial({ color: "#0e0d0c", roughness: 0.5 }),
  body: new MeshStandardMaterial({ color: "#26231f", roughness: 0.4, metalness: 0.6, envMapIntensity: 0.7 }),
  lid: new MeshPhysicalMaterial({
    color: "#070605",
    roughness: 0.05,
    transparent: true,
    opacity: 0.35,
    clearcoat: 1,
    depthWrite: false,
  }),
  // Brushed metal keys: bright enough that the bevel catches the softbox.
  button: new MeshStandardMaterial({ color: "#6a655d", roughness: 0.24, metalness: 0.85, envMapIntensity: 1.3 }),
  // Warm dark lacquer: a value step above the wall, below the cream text.
  // Fallback walnut (the shelves use the Blender-baked textures; see Shelf).
  shelf: new MeshStandardMaterial({ color: "#3a2a1e", roughness: 0.62, metalness: 0.02, envMapIntensity: 0.3 }),
  // Satin anodised frame: its rounded edges pick up the key light and the top strip in the environment.
  tvFrame: new MeshStandardMaterial({ color: "#1a1918", roughness: 0.22, metalness: 0.7, envMapIntensity: 1.3 }),
  booklet: new MeshStandardMaterial({ color: "#0d0c0b", roughness: 0.55 }),
  face: new MeshStandardMaterial({ color: "#56514a", roughness: 0.36, metalness: 0.85 }),
  trim: new MeshStandardMaterial({ color: "#060505", roughness: 0.8 }),
  led: new MeshStandardMaterial({ color: "#000000", emissive: AMBER, emissiveIntensity: 2.5 }),
  discFull: null as MeshPhysicalMaterial | null,
  discLow: null as MeshStandardMaterial | null,
};

function canvasTex(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void, srgb = false) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  draw(c.getContext("2d")!, size);
  const t = new CanvasTexture(c);
  if (srgb) t.colorSpace = SRGBColorSpace;
  return t;
}

/** Full tier: real thin-film iridescence. The film thickness sweeps around the disc (conic map) so the hues
 *  shift with angle and spin, and a radial anisotropy map stretches highlights into the CD's light streaks. */
function discFull() {
  if (M.discFull) return M.discFull;
  const thickness = canvasTex(256, (g, s) => {
    const cone = g.createConicGradient(0, s / 2, s / 2);
    [0, 0.85, 0.2, 1, 0.35, 0.7, 0].forEach((v, i, a) => cone.addColorStop(i / (a.length - 1), `rgb(0,${Math.round(v * 255)},0)`));
    g.fillStyle = cone;
    g.fillRect(0, 0, s, s);
  });
  const aniso = canvasTex(128, (g, s) => {
    const img = g.createImageData(s, s);
    for (let y = 0; y < s; y++)
      for (let x = 0; x < s; x++) {
        const dx = x - s / 2 + 0.5;
        const dy = s / 2 - y - 0.5; // canvas rows run down, UV v runs up
        const r = Math.hypot(dx, dy) || 1;
        const i = (y * s + x) * 4;
        img.data.set([127.5 + (127.5 * dx) / r, 127.5 + (127.5 * dy) / r, 255, 255], i);
      }
    g.putImageData(img, 0, 0);
  });
  M.discFull = new MeshPhysicalMaterial({
    color: "#e4e4e8",
    metalness: 0.85,
    roughness: 0.18,
    iridescence: 0.9,
    iridescenceIOR: 1.8,
    iridescenceThicknessMinimum: 180,
    iridescenceThicknessMaximum: 820,
    iridescenceThicknessMap: thickness,
    anisotropy: 0.8,
    anisotropyMap: aniso,
    envMapIntensity: 1.0,
  });
  return M.discFull;
}

/** Hub print: neutral ring, the title set round it, one short amber tick (makes the spin readable). */
function labelTexture(title: string) {
  return canvasTex(
    512,
    (g, s) => {
      g.setTransform(-1, 0, 0, 1, s, 0); // UV u runs opposite to the top view: mirror so the print reads right
      const c = s / 2;
      const r1 = c;
      const r0 = c * (18 / 34);
      g.fillStyle = "#d6d0c4";
      g.beginPath();
      g.arc(c, c, r1, 0, Math.PI * 2);
      g.arc(c, c, r0, 0, Math.PI * 2, true);
      g.fill();
      g.strokeStyle = "rgba(27,26,24,0.35)";
      g.lineWidth = 2;
      g.beginPath();
      g.arc(c, c, r0 + 10, 0, Math.PI * 2);
      g.stroke();
      g.strokeStyle = AMBER;
      g.lineWidth = 14;
      g.beginPath();
      g.arc(c, c, r1 - 16, -0.15, 0.35);
      g.stroke();
      g.fillStyle = "#1b1a18";
      g.font = `500 30px "Schibsted Grotesk Variable", Arial, sans-serif`;
      g.textBaseline = "middle";
      const text = title.toUpperCase();
      const rt = (r0 + r1) / 2 + 2;
      const step = 0.085;
      let a = Math.PI + 0.6 - (text.length * step) / 2;
      for (const ch of text) {
        g.save();
        g.translate(c + Math.cos(a) * rt, c + Math.sin(a) * rt);
        g.rotate(a + Math.PI / 2);
        g.fillText(ch, -g.measureText(ch).width / 2, 0);
        g.restore();
        a += step;
      }
    },
    true,
  );
}

/** Low tier: a fixed rainbow sheen painted into the map instead of real iridescence. */
function discLow() {
  if (M.discLow) return M.discLow;
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const cone = g.createConicGradient(0, 128, 128);
  const cols = ["#e6e2ea", "#f3c9d8", "#e9e1b8", "#bfe6d4", "#c2d4f0", "#e6e2ea", "#f3c9d8", "#e9e1b8", "#bfe6d4", "#e6e2ea"];
  cols.forEach((col, i) => cone.addColorStop(i / (cols.length - 1), col));
  g.fillStyle = cone;
  g.fillRect(0, 0, 256, 256);
  const map = new CanvasTexture(c);
  map.colorSpace = SRGBColorSpace;
  M.discLow = new MeshStandardMaterial({ map, metalness: 0.45, roughness: 0.3 });
  return M.discLow;
}

let poolMat: MeshBasicMaterial | null = null;

/** Warm floor glow under an object: the key light's pool, faded to nothing so the stage edge stays #100F0E. */
function Pool({ w, d }: { w: number; d: number }) {
  poolMat ??= new MeshBasicMaterial({
    map: canvasTex(128, (g, s) => {
      const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      r.addColorStop(0, "rgba(74,66,56,0.55)");
      r.addColorStop(0.45, "rgba(58,52,45,0.25)");
      r.addColorStop(1, "rgba(40,36,32,0)");
      g.fillStyle = r;
      g.fillRect(0, 0, s, s);
    }, true),
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  return (
    <mesh material={poolMat} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.0005, 0]} scale={[w, d, 1]} renderOrder={-1}>
      <planeGeometry />
    </mesh>
  );
}

// Module constant: ContactShadows rebuilds its render targets whenever `scale` changes identity.
// drei never disposes them; they live as long as the Canvas, whose unmount forces a context loss.
const PLAYER_SHADOW: [number, number] = [PLAYER.w * 1.3, PLAYER.d * 1.3];

/** The two equal wall shelves, plus the hit area that opens the CD picker. */
let shadowTex: CanvasTexture | null = null;
const rowShadowMat = new MeshBasicMaterial({ map: radialGlow(), color: "#000000", transparent: true, opacity: 0.55, depthWrite: false });

/** Soft contact shadow on the wall behind a wall-mounted object (a blurred rectangle, no shadow maps):
 *  what makes the TV and shelves read as hung on the wall rather than floating. */
function WallShadow({ x, y, z, w, h }: { x: number; y: number; z: number; w: number; h: number }) {
  shadowTex ??= (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d")!;
    // Draw the rectangle off-canvas and keep only its blurred shadow (canvas `filter` is missing in older Safari).
    g.shadowColor = "rgba(0,0,0,0.85)";
    g.shadowBlur = 22;
    g.shadowOffsetX = 1000;
    g.fillRect(28 - 1000, 30, 72, 72);
    return new CanvasTexture(c);
  })();
  const mat = useMemo(() => new MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.85 }), []);
  useEffect(() => () => mat.dispose(), [mat]);
  // Slightly below the object (the key light comes from above): a soft drop and a tight contact core.
  return (
    <>
      <mesh material={mat} position={[x, y - 0.12, z - TV.depth - 0.005]} scale={[w * 1.5, h * 1.5, 1]} renderOrder={-1}>
        <planeGeometry />
      </mesh>
      <mesh material={mat} position={[x, y - 0.04, z - TV.depth - 0.004]} scale={[w * 1.12, h * 1.12, 1]} renderOrder={-1}>
        <planeGeometry />
      </mesh>
    </>
  );
}

const SHELF_AO = ["/models/shelf_u_low_ao.webp", "/models/shelf_u_high_ao.webp"];
// Walnut baked from a procedural shader in Blender (blender/bake_wood.py): colour, roughness, normal.
const WALNUT = ["/models/walnut_albedo.webp", "/models/walnut_rough.webp", "/models/walnut_normal.webp"];

export function Shelf({ L, count }: { L: Layout; count: number }) {
  const { geo } = useParts();
  // Baked self-occlusion (Blender, blender/export_parts.py): darker corners and joints, on the second UV set.
  const ao = useTexture(SHELF_AO, (ts) => {
    for (const t of [ts].flat()) {
      t.channel = 1;
      t.flipY = false;
    }
  });
  const wood = useTexture(WALNUT, (ts) => {
    [ts].flat().forEach((t, i) => {
      t.flipY = false;
      t.wrapS = t.wrapT = RepeatWrapping;
      t.repeat.set(2, 2); // finer, believable grain density on 30 cm boards
      t.anisotropy = 8; // no moire on boards seen at a glancing angle
      if (i === 0) t.colorSpace = SRGBColorSpace;
    });
  });
  const mats = useMemo(
    () =>
      ao.map(
        (t) =>
          new MeshStandardMaterial({
            map: wood[0],
            roughnessMap: wood[1],
            normalMap: wood[2],
            normalScale: new Vector2(0.4, 0.4),
            aoMap: t,
            aoMapIntensity: 1,
            metalness: 0.02,
            envMapIntensity: 0.5,
          }),
      ),
    [ao, wood],
  );
  useEffect(() => () => mats.forEach((m) => m.dispose()), [mats]);
  const first = L.caseHome(0);
  const last = L.caseHome(count - 1);
  return (
    <>
      {/* U-shaped wall shelves (Blender: board + two uprights, one mesh each). */}
      {L.boards.map((b, i) => (
        <mesh
          key={i}
          geometry={geo(i ? "shelf_u_high" : "shelf_u_low")}
          material={mats[i]}
          position={[b.x, b.y, b.z]}
          scale={S}
        />
      ))}
      <mesh
        material={rowShadowMat}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[(first.x + last.x) / 2 + 0.1, L.boards[1].y + 0.003, first.z]}
        scale={[last.x - first.x + 0.9, CASE.d + 0.5, 1]}
        renderOrder={-1}
      >
        <planeGeometry />
      </mesh>
      {L.boards.map((b, i) => (
        <WallShadow key={`s${i}`} x={b.x} y={b.y + UPRIGHT.h[i] / 2 - BOARD.t} z={L.tv.z} w={BOARD.w + 0.5} h={UPRIGHT.h[i] + 0.5} />
      ))}
      {/* Picker button anchor: the CD row. Never drawn. */}
      <mesh
        ref={(el) => void (rig.anchors.shelf = el)}
        position={[(first.x + last.x) / 2, first.y, first.z]}
        visible={false}
        onClick={() => rig.buttons.shelf?.click()}
      >
        <boxGeometry args={[last.x - first.x + CASE.h * 0.3, CASE.h, CASE.d]} />
      </mesh>
    </>
  );
}

/** Front cover: the project colour, the name set large, a printed motif and the year on a band. */
function coverTexture(project: Project) {
  const W = 512;
  const H = Math.round((W * CASE.h) / CASE.d);
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  const draw = () => {
    const g = c.getContext("2d")!;
    g.fillStyle = accentHex(project.accent);
    g.fillRect(0, 0, W, H);
    // Printed artwork, one of three motifs picked from the slug (stable per project): fine groove rings, a halftone
    // field or a track-list of bars, in a deeper tint of the colour, always in the lower right, clear of the name.
    const ink = "rgba(16,15,14,";
    let h = 0;
    for (const ch of project.slug) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const motif = h % 3;
    g.save();
    g.beginPath();
    g.rect(0, H * 0.42, W, H * 0.58 - 92);
    g.clip();
    if (motif === 0) {
      g.lineWidth = 2;
      for (let r = 40, i = 0; r < 330; r += 9, i++) {
        g.strokeStyle = `${ink}${i % 4 === 0 ? 0.26 : 0.12})`;
        g.beginPath();
        g.arc(W - 70, H - 60, r, 0, Math.PI * 2);
        g.stroke();
      }
    } else if (motif === 1) {
      for (let y = H * 0.42 + 10; y < H - 92; y += 18)
        for (let x = 22; x < W; x += 18) {
          const k = Math.min(1, Math.max(0, (x / W + (y - H * 0.42) / (H * 0.58)) * 0.75 - 0.2));
          g.fillStyle = `${ink}0.2)`;
          g.beginPath();
          g.arc(x, y, 0.8 + k * 7, 0, Math.PI * 2);
          g.fill();
        }
    } else {
      for (let y = H * 0.45, i = 0; y < H - 100; y += 14, i++) {
        const len = W * (0.25 + 0.6 * ((h >> (i % 16)) & 7) / 7);
        g.fillStyle = `${ink}${i % 3 === 0 ? 0.24 : 0.13})`;
        g.fillRect(W - 36 - len, y, len, 6);
      }
    }
    g.restore();
    g.fillStyle = "rgba(16,15,14,0.12)";
    g.fillRect(0, H - 92, W, 92);
    g.fillStyle = "#100f0e";
    g.textBaseline = "top";
    let size = 64;
    const font = (px: number) => `700 ${px}px "Schibsted Grotesk Variable", Arial, sans-serif`;
    // Wrap at spaces into at most three lines that fit; shrink until they do.
    let lines: string[] = [];
    for (; size >= 28; size -= 4) {
      g.font = font(size);
      lines = [];
      let line = "";
      for (const w of project.title.split(" ")) {
        const t = line ? `${line} ${w}` : w;
        if (g.measureText(t).width > W - 72 && line) {
          lines.push(line);
          line = w;
        } else line = t;
      }
      lines.push(line);
      if (lines.length <= 3 && lines.every((l) => g.measureText(l).width <= W - 72)) break;
    }
    lines.forEach((l, i) => g.fillText(l, 36, 40 + i * size * 1.1));
    g.font = font(36);
    g.fillStyle = "#100f0e";
    if (project.year) g.fillText(String(project.year), 36, H - 66);
    tex.needsUpdate = true;
  };
  draw();
  void document.fonts?.ready.then(draw); // the canvas falls back to Arial until the web font is in
  return tex;
}

const rimMat = new MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.32, blending: AdditiveBlending, depthWrite: false });

/** Spine ink: a deep shade of the project colour (linear 0.06, about 4.5:1 or better on every pastel as rendered). */
function inkFor(accent: Project["accent"]) {
  return "#" + new Color(accentHex(accent)).multiplyScalar(0.06).getHexString();
}

/** Printed digipak spine: the project colour, the name is drawn over it. */
function spineTexture(project: Project) {
  const W = 64;
  const H = Math.round((W * CASE.h) / CASE.thick);
  return canvasTexDims(W, H, (g) => {
    g.fillStyle = accentHex(project.accent);
    g.fillRect(0, 0, W, H);
  });
}

function canvasTexDims(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** A digipak (matte card, rounded edges, no plastic shell), spine to the room, cover to +x. */
export function CdCase({ project, index, L }: { project: Project; index: number; L: Layout }) {
  const g = useRef<Group>(null);
  const spineMesh = useRef<Mesh>(null);
  const coverMesh = useRef<Mesh>(null);
  const contact = useRef<Mesh>(null);
  const contactMat = useMemo(() => new MeshBasicMaterial({ map: radialGlow(), color: "#000000", transparent: true, opacity: 0, depthWrite: false }), []);
  useEffect(() => () => contactMat.dispose(), [contactMat]);
  const home = L.caseHome(index);
  const cover = useMemo(() => {
    const map = coverTexture(project);
    return new MeshStandardMaterial({ map, emissiveMap: map, emissive: "#ffffff", emissiveIntensity: 0.6, roughness: 0.9 });
  }, [project]);
  const inlay = useMemo(() => new MeshStandardMaterial({ color: new Color(accentHex(project.accent)).multiplyScalar(0.7), roughness: 0.7 }), [project]);
  useEffect(() => () => inlay.dispose(), [inlay]);
  // The spine glows a little on hover: the printed paper itself as the emissive map.
  const spine = useMemo(() => {
    const map = spineTexture(project);
    return new MeshStandardMaterial({ map, emissiveMap: map, emissive: "#ffffff", emissiveIntensity: 0, roughness: 0.3 }); // glossy printed insert
  }, [project]);
  useEffect(
    () => () => {
      for (const m of [cover, spine]) {
        m.map?.dispose();
        m.dispose();
      }
    },
    [cover, spine],
  );
  useFrame(() => {
    const c = rig.cases[project.slug];
    if (!g.current || !c) return;
    // Shelf pose: nudged out for the disc, or forward on hover; then (lay) carried over to lie on the player.
    const O = L.caseOnPlayer;
    const l = c.lay * c.lay * (3 - 2 * c.lay);
    // Cases right of a CD that left the shelf slide over by one slot (no empty, unlabelled gap).
    let shift = 0;
    for (const [j, other] of Object.values(rig.cases).entries()) if (j < index) shift += other.lay * CASE.spacing;
    const hx = home.x - shift;
    const sx = hx + (O.x - hx) * l;
    const sy = home.y + 0.1 * c.hover + (O.y - home.y) * l + Math.sin(Math.PI * c.lay) * 0.5;
    const sz = home.z + PULL * c.pull + 0.26 * c.hover + (O.z - home.z - PULL * c.pull) * l;
    // Picker pose (phones): front covers side by side facing the camera, the current one centred.
    const P = L.picker;
    const px = P.x + (index - rig.picker.index) * P.step;
    const k = c.pick;
    const e = k * k * (3 - 2 * k);
    g.current.position.set(sx + (px - sx) * e, sy + (P.y - sy) * e + Math.sin(Math.PI * k) * 0.6, sz + (P.z - sz) * e);
    // A leaning case straightens as it leaves the shelf.
    // Lying on the player: front cover up (z quarter turn), a little askew so it looks put down by hand.
    // It always has a neighbour to rest on now: the row closes up behind a CD that left.
    const lean = (home.rz * (1 - Math.max(c.pull, c.hover * 0.5)) * (1 - l) + (Math.PI / 2) * l) * (1 - e);
    g.current.rotation.set((-0.14 * c.pull - 0.05 * c.hover) * (1 - l) * (1 - e), (-Math.PI / 2) * e + 0.06 * l * (1 - e), lean);
    g.current.scale.setScalar(1 + (P.scale - 1) * e);
    // Contact shadow on the player top, in as the case settles there.
    if (contact.current) {
      const on = Math.max(0, (c.lay - 0.85) / 0.15) * (1 - e);
      contact.current.visible = on > 0;
      (contact.current.material as MeshBasicMaterial).opacity = 0.75 * on;
    }
    const sm = spineMesh.current?.material as MeshStandardMaterial | undefined;
    if (sm) sm.emissiveIntensity = 0.35 * c.hover;
    // The printed cover glows a little in the room, but goes down with the house lights during Play.
    const cm = coverMesh.current?.material as MeshStandardMaterial | undefined;
    if (cm) cm.emissiveIntensity = (c.pick > 0.5 ? 0.15 : 0.6) * (1 - 0.9 * rig.tv.on);
  });
  // Long names shrink to fit the spine on one line.
  const spineLen = CASE.h - 0.2;
  const name = project.spineTitle;
  // As large as the spine allows; a longer name shrinks just enough to keep clear of the ends.
  const fontSize = Math.min(0.13, CASE.thick * 0.62, (CASE.h - 0.3) / (name.length * 0.56));
  const t = CASE.thick;
  return (
    <>
      <mesh
        ref={contact}
        material={contactMat}
        visible={false}
        renderOrder={1}
        position={[L.caseOnPlayer.x, L.player.y + PLAYER.h + 0.003, L.caseOnPlayer.z]}
        rotation={[-Math.PI / 2, 0, 0.06]}
      >
        <planeGeometry args={[CASE.h * 1.35, CASE.d * 1.35]} />
      </mesh>
      <group ref={g} position={[home.x, home.y, home.z]}>
      {/* Card body, its printed spine (+z) and cover (+x). */}
      <RoundedBox args={[t, CASE.h, CASE.d]} radius={0.018} smoothness={3}>
        <meshStandardMaterial color={accentHex(project.accent)} roughness={0.85} />
      </RoundedBox>
      <mesh ref={spineMesh} position={[0, 0, CASE.d / 2 + 0.001]} material={spine}>
        <planeGeometry args={[t * 0.86, CASE.h - 0.04]} />
      </mesh>
      {/* Spine name (name only). */}
      <Text
        font={SPINE_FONT}
        position={[0, 0, CASE.d / 2 + 0.003]}
        rotation={[0, 0, -Math.PI / 2]}
        fontSize={fontSize}
        maxWidth={spineLen}
        sdfGlyphSize={64}
        lineHeight={1.05}
        textAlign="center"
        anchorX="center"
        anchorY="middle"
        color={inkFor(project.accent)}
        renderOrder={2}
      >
        {name}
      </Text>
      <mesh position={[-t / 2 - 0.001, 0, 0]} rotation={[0, -Math.PI / 2, 0]} material={inlay}>
        <planeGeometry args={[CASE.d - 0.04, CASE.h - 0.04]} />
      </mesh>
      <mesh ref={coverMesh} position={[t / 2 + 0.001, 0, 0]} rotation={[0, Math.PI / 2, 0]} material={cover}>
        <planeGeometry args={[CASE.d + 0.008, CASE.h]} />
      </mesh>
      {/* Hit-area anchors, never drawn. Shelf (desktop): the slot pitch on the spine, so neighbours tile.
          Picker (phones): the front cover. A tap on either acts as its button. */}
      <mesh
        ref={(el) => void (rig.anchors[`cd:${project.slug}`] = el)}
        position={[0, 0, CASE.d / 2]}
        visible={false}
        onClick={() => (rig.buttons[`cd:${project.slug}`] ?? rig.buttons.shelf)?.click()}
      >
        <planeGeometry args={[CASE.spacing, CASE.h]} />
      </mesh>
      <mesh
        ref={(el) => void (rig.anchors[`pick:${project.slug}`] = el)}
        position={[CASE.thick / 2, 0, 0]}
        rotation={[0, Math.PI / 2, 0]}
        visible={false}
        onClick={() => rig.buttons[`pick:${project.slug}`]?.click()}
      >
        <planeGeometry args={[CASE.d, CASE.h]} />
      </mesh>
      </group>
    </>
  );
}

const backdropMat = new MeshBasicMaterial({ color: "#100f0e", transparent: true, opacity: 0, depthWrite: false, toneMapped: false });

/** Dims the room behind the picker row. */
export function PickerBackdrop({ L }: { L: Layout }) {
  const m = useRef<Mesh>(null);
  useFrame(() => {
    backdropMat.opacity = rig.picker.open;
    if (m.current) m.current.visible = rig.picker.open > 0.001;
  });
  return (
    <mesh ref={m} material={backdropMat} position={[L.picker.x, L.picker.y, L.picker.z - 0.6]} renderOrder={5} visible={false}>
      <planeGeometry args={[400, 400]} />
    </mesh>
  );
}

const tmp = new Vector3();
const tmp2 = new Vector3();

function GlbDisc({ project, quality }: { project: Project; quality: Quality }) {
  const { geo } = useParts();
  const label = useMemo(() => new MeshStandardMaterial({ map: labelTexture(project.title), roughness: 0.75 }), [project.title]);
  useEffect(
    () => () => {
      label.map?.dispose();
      label.dispose();
    },
    [label],
  );
  return (
    <group scale={S}>
      <mesh geometry={geo("disc_data")} material={quality === "full" ? discFull() : discLow()} />
      <mesh geometry={geo("disc_label")} material={label} />
    </group>
  );
}

export function Disc({ project, index, L, quality }: { project: Project; index: number; L: Layout; quality: Quality }) {
  const outer = useRef<Group>(null);
  const inner = useRef<Group>(null);
  const home = L.caseHome(index);
  useFrame((_, dt) => {
    const d = rig.discs[project.slug];
    const c = rig.cases[project.slug];
    if (!outer.current || !inner.current || !d || !c) return;
    const tray = L.trayDisc(rig.tray.out);
    // Slide forward out of the case until clear of the neighbours' fronts, then travel and lay down on the tray.
    // (A vertical lift needs a full disc height of headroom above the shelf and leaves the frame.)
    const slide = Math.min(1, d.t / 0.35);
    const k = Math.max(0, (d.t - 0.35) / 0.65);
    const z0 = home.z + PULL * c.pull;
    tmp.set(home.x, home.y, z0 + slide * (home.z + CASE.d / 2 + DISC_R + 0.05 - z0));
    tmp.lerp(tmp2.set(tray.x, tray.y, tray.z), k);
    tmp.y += Math.sin(Math.PI * k) * 0.15;
    outer.current.position.copy(tmp);
    outer.current.rotation.z = (1 - k) * (Math.PI / 2);
    d.angle += d.spin * 28 * Math.min(dt, 0.05);
    inner.current.rotation.y = d.angle;
    outer.current.visible = d.t > 0.001 || c.pull > 0.001;
  });
  return (
    <group ref={outer} visible={false}>
      <group ref={inner}>
        {USE_GLB ? (
          <GlbDisc project={project} quality={quality} />
        ) : (
          <>
            <mesh material={quality === "full" ? discFull() : discLow()}>
              <cylinderGeometry args={[DISC_R, DISC_R, DISC_T, 64]} />
            </mesh>
            {/* Label arc: makes the spin readable and carries the project colour. */}
            <mesh position={[0, DISC_T / 2 + 0.001, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.18, 0.34, 32, 1, 0, (3 * Math.PI) / 2]} />
              <meshStandardMaterial color={accentHex(project.accent)} roughness={0.6} />
            </mesh>
          </>
        )}
      </group>
    </group>
  );
}

const flashColor = new Color("#3a2608");
const baseColor = new Color("#0b0a09");

function GlbPlayer({ L, line1, line2 }: { L: Layout; line1: string; line2: string }) {
  const { geo, pos } = useParts();
  const tray = useRef<Group>(null);
  const start = useRef<Mesh>(null);
  const screen = useRef<MeshStandardMaterial>(null);
  const startMat = useRef<MeshStandardMaterial>(null);
  const startAt = pos("btn_start");
  const ejectAt = pos("btn_eject");
  const disp = pos("player_display");
  useFrame(() => {
    if (tray.current) tray.current.position.z = TRAY.z + rig.tray.out * TRAY_OUT;
    if (start.current) start.current.position.z = startAt.z - 0.02 * rig.press;
    if (screen.current) screen.current.color.copy(baseColor).lerp(flashColor, Math.max(rig.flash, rig.glow * 0.6));
    if (startMat.current) startMat.current.emissiveIntensity = rig.pulse + rig.press + 0.55 * rig.ready;
  });
  const front = disp.z + 0.01;
  return (
    <group position={[L.player.x, L.player.y, L.player.z]}>
      <group scale={S}>
        <mesh geometry={geo("player_body")} material={M.body} />
        <mesh geometry={geo("player_lid")} material={M.lid} renderOrder={1} />
        <mesh geometry={geo("player_face")} material={M.face} />
        <mesh geometry={geo("player_trim")} material={M.trim} />
      </group>
      <group ref={tray} position={[TRAY.x, TRAY.y, TRAY.z]} scale={S}>
        <mesh geometry={geo("player_tray_body")} material={M.caseTray} />
        <mesh geometry={geo("player_tray_face")} material={M.body} />
      </group>
      <mesh geometry={geo("player_display")} position={disp} scale={S}>
        {/* Matte, no env: a glossy LCD caught the softbox as a grey haze over its text. */}
        <meshStandardMaterial ref={screen} color="#0b0a09" roughness={0.95} envMapIntensity={0} />
      </mesh>
      <Text
        font={DISPLAY_FONT}
        position={[disp.x - 0.44, disp.y + 0.12, front]}
        fontSize={Math.min(0.115, 0.9 / (line1.length * 0.62))} // a long name shrinks to one line instead of wrapping into line 2
        whiteSpace="nowrap"
        anchorX="left"
        anchorY="top"
        color={AMBER}
        outlineWidth={0.006}
        outlineBlur={0.02}
        outlineColor={AMBER}
        outlineOpacity={0.4}
        material-toneMapped={false} // lit segments: full amber, not tone-mapped down to brown
      >
        {line1}
      </Text>
      <Text font={DISPLAY_FONT} position={[disp.x - 0.44, disp.y - 0.12, front]} fontSize={0.115} anchorX="left" anchorY="bottom" color={AMBER} outlineWidth={0.006} outlineBlur={0.02} outlineColor={AMBER} outlineOpacity={0.4} material-toneMapped={false}>
        {line2}
      </Text>
      <mesh
        ref={(el) => {
          start.current = el;
          rig.anchors.start = el;
        }}
        geometry={geo("btn_start")}
        position={startAt}
        scale={S}
      >
        <meshStandardMaterial ref={startMat} color="#2b2926" roughness={0.4} metalness={0.3} emissive={AMBER} emissiveIntensity={0} />
      </mesh>
      <mesh ref={(el) => void (rig.anchors.eject = el)} geometry={geo("btn_eject")} material={M.button} position={ejectAt} scale={S} />
      {!L.stacked && (
        <>
          {/* Solid face, untone-mapped cream: the dotted LCD face greyed out at this size (AA). */}
          <Text font={SPINE_FONT} position={[startAt.x, startAt.y + 0.16, front]} fontSize={0.105} color={INK} material-toneMapped={false}>
            PLAY
          </Text>
          <Text font={SPINE_FONT} position={[ejectAt.x, ejectAt.y + 0.16, front]} fontSize={0.105} color={INK} material-toneMapped={false}>
            EJECT
          </Text>
        </>
      )}
      <Pool w={PLAYER.w * 1.6} d={PLAYER.d * 1.7} />
      <ContactShadows frames={1} scale={PLAYER_SHADOW} far={0.8} blur={2.4} opacity={0.85} resolution={256} />
    </group>
  );
}

function GrayPlayer({ L, line1, line2 }: { L: Layout; line1: string; line2: string }) {
  const tray = useRef<Mesh>(null);
  const start = useRef<Mesh>(null);
  const screen = useRef<MeshStandardMaterial>(null);
  const startMat = useRef<MeshStandardMaterial>(null);
  const front = PLAYER.d / 2;
  const bay = 0.58; // tray bay under a smoked lid, as in the GLB
  useFrame(() => {
    if (tray.current) tray.current.position.z = TRAY.z + rig.tray.out * TRAY_OUT;
    if (start.current) start.current.position.z = front + 0.02 - 0.018 * rig.press;
    if (screen.current) screen.current.color.copy(baseColor).lerp(flashColor, Math.max(rig.flash, rig.glow * 0.6));
    if (startMat.current) startMat.current.emissiveIntensity = rig.pulse + rig.press + 0.55 * rig.ready;
  });
  return (
    <group position={[L.player.x, L.player.y, L.player.z]}>
      <mesh position={[0, bay / 2, 0]}>
        <boxGeometry args={[PLAYER.w, bay, PLAYER.d]} />
        <meshStandardMaterial color="#5a554e" roughness={0.45} metalness={0.3} />
      </mesh>
      <mesh ref={tray} position={[TRAY.x, TRAY.y - 0.04, TRAY.z]}>
        <boxGeometry args={[1.4, 0.08, 1.35]} />
        <meshStandardMaterial color="#1e1c1a" roughness={0.6} />
      </mesh>
      <mesh position={[0, (bay + PLAYER.h) / 2, 0]}>
        <boxGeometry args={[PLAYER.w, PLAYER.h - bay, PLAYER.d]} />
        <meshStandardMaterial color="#1a1816" transparent opacity={0.28} roughness={0.1} depthWrite={false} />
      </mesh>
      <mesh position={[-0.55, bay / 2, front + 0.002]}>
        <planeGeometry args={[1.1, 0.34]} />
        <meshStandardMaterial ref={screen} color="#0b0a09" roughness={0.3} />
      </mesh>
      <Text
        font={DISPLAY_FONT}
        position={[-1.06, bay / 2 + 0.13, front + 0.004]}
        fontSize={0.075}
        maxWidth={1.0}
        lineHeight={1.1}
        anchorX="left"
        anchorY="top"
        color={AMBER}
      >
        {line1}
      </Text>
      <Text font={DISPLAY_FONT} position={[-1.06, bay / 2 - 0.13, front + 0.004]} fontSize={0.075} anchorX="left" anchorY="bottom" color={AMBER}>
        {line2}
      </Text>
      <mesh
        ref={(el) => {
          start.current = el;
          rig.anchors.start = el;
        }}
        position={[0.45, bay / 2, front + 0.02]}
      >
        <boxGeometry args={[0.34, 0.16, 0.04]} />
        <meshStandardMaterial ref={startMat} color="#2b2926" emissive={AMBER} emissiveIntensity={0} />
      </mesh>
      <mesh ref={(el) => void (rig.anchors.eject = el)} position={[0.86, bay / 2, front + 0.02]}>
        <boxGeometry args={[0.34, 0.16, 0.04]} />
        <meshStandardMaterial color="#2b2926" />
      </mesh>
    </group>
  );
}

export const Player = USE_GLB ? GlbPlayer : GrayPlayer;

/** Applies rig.cam plus idle breathing and the tray-close shake. */
export function CameraRig({ ambience }: { ambience: boolean }) {
  useFrame(({ camera, clock }) => {
    const t = clock.elapsedTime;
    const b = ambience ? 1 : 0;
    const c = rig.cam;
    camera.position.set(c.x + Math.sin(t * 0.4) * 0.04 * b, c.y + Math.sin(t * 0.55) * 0.03 * b + rig.shake, c.z);
    camera.lookAt(c.lx, c.ly, c.lz);
  });
  return null;
}

const box = new Box3();
const corner = new Vector3();

type Rect = { el: HTMLElement; cx: number; cy: number; w: number; h: number };

function place({ el, cx, cy, w, h }: Rect, size: { width: number; height: number }) {
  el.style.transform = `translate(${cx - w / 2}px, ${cy - h / 2}px)`;
  el.style.width = `${w}px`;
  el.style.height = `${h}px`;
  el.style.visibility = cx < 0 || cy < 0 || cx > size.width || cy > size.height ? "hidden" : "visible";
}

/** Lays each HTML button over its 3D object (projected bounding box, at least 44px). Mounted last, so poses are current. */
/** Each CD's hit area at rest (no hover), reused while it is hovered. */
const restRect = new Map<string, { cx: number; cy: number; w: number; h: number }>();

export function OverlaySync() {
  useFrame(({ camera, size }) => {
    camera.updateMatrixWorld();
    // Layout reads before this frame's style writes (no forced reflow).
    const label = Object.values(rig.labels).find((l) => l && !l.hidden) ?? null;
    // The hover card clears the role line and the Shelf/List toggle (the block's two children).
    const role = label ? rig.topBlockEl?.firstElementChild?.getBoundingClientRect() : undefined;
    const toggle = label ? rig.topBlockEl?.lastElementChild?.getBoundingClientRect() : undefined;
    const labelW = label?.offsetWidth ?? 0;
    const labelH = label?.offsetHeight ?? 0;
    const player: Record<string, Rect> = {};
    let row0: { x0: number; x1: number; y0: number } | null = null;
    for (const key of Object.keys(rig.buttons)) {
      const el = rig.buttons[key];
      const obj = rig.anchors[key];
      if (!el || !obj) continue;
      obj.updateWorldMatrix(true, false);
      box.setFromObject(obj);
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; // prettier-ignore
      for (let i = 0; i < 8; i++) {
        corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z);
        corner.project(camera);
        const sx = ((corner.x + 1) / 2) * size.width;
        const sy = ((1 - corner.y) / 2) * size.height;
        x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy); // prettier-ignore
      }
      // Picker covers overlap: the one nearest the centre is on top.
      if (key.startsWith("cd:")) {
        // A raised camera skews the tall spine plane sideways; take its width at mid-height so neighbours tile.
        const midY = (box.min.y + box.max.y) / 2;
        x0 = ((corner.set(box.min.x, midY, box.max.z).project(camera).x + 1) / 2) * size.width;
        x1 = ((corner.set(box.max.x, midY, box.max.z).project(camera).x + 1) / 2) * size.width;
        if (label && rig.labels[key.slice(3)] === label) {
          // Above the shelf over the empty wall, starting at the CD: never over the TV, the spines, the booklet
          // or the tagline block.
          const m = 16;
          let lx = Math.min(Math.max(m, x0 - 24), size.width - labelW - m);
          const ly = Math.max((role?.bottom ?? m) + 12, y0 - labelH - 40);
          if (toggle && ly < toggle.bottom + 8) lx = Math.max(lx, Math.min(toggle.right + 16, size.width - labelW - m));
          label.style.transform = `translate(${lx}px, ${ly}px)`;
        }
      }
      if (key.startsWith("cd:")) row0 = row0 ? { x0: Math.min(row0.x0, x0), x1: Math.max(row0.x1, x1), y0: Math.min(row0.y0, y0) } : { x0, x1, y0 };
      // CD spines tile edge to edge at the slot pitch, never overlapping (13 mm digipaks: about 16 px at 1440, under
      // WCAG 2.5.8's 24 px, a deliberate trade-off: the List view is the full-size route); everything else 44 px.
      const r = { el, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: key.startsWith("cd:") ? x1 - x0 : Math.max(44, x1 - x0), h: Math.max(44, y1 - y0) };
      // A hovered spine slides forward; its hit area stays where it rested, or at this pitch it would slide onto the
      // neighbour and flicker the hover on and off.
      const c = key.startsWith("cd:") ? rig.cases[key.slice(3)] : undefined;
      if (c) {
        const still = c.pull < 0.001 && c.lay < 0.001 && c.pick < 0.001;
        if (still && c.hover < 0.001) restRect.set(key, { cx: r.cx, cy: r.cy, w: r.w, h: r.h });
        const rest = restRect.get(key);
        if (still && c.hover >= 0.001 && rest) Object.assign(r, rest);
      }
      if (key === "start" || key === "eject") player[key] = r;
      else place(r, size);
    }
    // On narrow screens the 44 px minimum makes Start and Eject overlap: push them apart evenly.
    const { start, eject } = player;
    if (start && eject) {
      const overlap = start.cx + start.w / 2 - (eject.cx - eject.w / 2);
      if (overlap > 0) {
        start.cx -= overlap / 2;
        eject.cx += overlap / 2;
      }
    }
    for (const r of Object.values(player)) place(r, size);
    // Idle cue: centred over the spine row, its caret just above the spine tops.
    const cue = rig.cueEl;
    if (cue && !cue.hidden && row0) cue.style.transform = `translate(${(row0.x0 + row0.x1 - cue.offsetWidth) / 2}px, ${row0.y0 - cue.offsetHeight - 10}px)`;
    // Desktop role line + Shelf/List: 28 px above the TV's top edge, centred on the viewport.
    const topBlock = rig.topBlockEl;
    const tvGlass = rig.anchors.tvGlass;
    if (topBlock && tvGlass) {
      tvGlass.updateWorldMatrix(true, false);
      box.setFromObject(tvGlass);
      const c = corner.set(box.min.x, box.max.y, box.max.z).project(camera);
      const tvTop = ((1 - c.y) / 2) * size.height;
      if (size.width < 768) {
        // Phones: centred in the gap between the two-row header and the TV.
        const header = document.querySelector("header")?.getBoundingClientRect().bottom ?? 0;
        const y = Math.max(header - 6, (header + tvTop - topBlock.offsetHeight) / 2); // short screens: into the header's bottom padding
        topBlock.style.transform = `translate(-50%, ${y}px)`;
      } else {
        topBlock.style.transform = `translate(-50%, ${Math.max(64, tvTop - topBlock.offsetHeight - 36)}px)`;
      }
    }
    // Desktop row under the TV, aligned to the screen's edges: the project index, or the loaded project with Play / Eject.
    if (tvGlass && rig.playRowEl) {
      tvGlass.updateWorldMatrix(true, false);
      box.setFromObject(tvGlass);
      const c = corner.set(box.min.x, box.min.y, box.max.z).project(camera);
      const x0 = ((c.x + 1) / 2) * size.width;
      const y = ((1 - c.y) / 2) * size.height + 24;
      const x1 = ((corner.set(box.max.x, box.min.y, box.max.z).project(camera).x + 1) / 2) * size.width;
      for (const el of [rig.playRowEl]) {
        if (!el) continue;
        // The bottom controls sit right of the screen, so the row only keeps clear of the viewport's bottom edge.
        el.style.transform = `translate(${x0}px, ${Math.min(y, size.height - el.offsetHeight - 16)}px)`;
        el.style.width = `${x1 - x0}px`;
      }
    }
  });
  return null;
}

/** Key light drifts slowly while idle (off in reduced motion). */
export function Lights({ ambience, shadows, L }: { ambience: boolean; shadows: boolean; L: Layout }) {
  const key = useRef<Group>(null);
  const spot = useRef<SpotLight>(null);
  const fill = useRef<DirectionalLight>(null);
  const rimA = useRef<DirectionalLight>(null);
  const rimB = useRef<DirectionalLight>(null);
  const pool = useRef<SpotLight>(null);
  const softbox = useRef<RectAreaLight>(null);
  const washTv = useRef<SpotLight>(null);
  const washShelf = useRef<SpotLight>(null);
  const motes = useRef<Group>(null);
  const poolTarget = useMemo(() => new Object3DClass(), []);
  const washTargets = useMemo(() => [new Object3DClass(), new Object3DClass()], []);
  useFrame(({ clock, scene }) => {
    if (!key.current) return;
    const t = ambience ? clock.elapsedTime : 0;
    key.current.position.set(3 + Math.sin(t * 0.12) * 1.5, 5, 4 + Math.cos(t * 0.1));
    // House lights down while the TV plays.
    const k = 1 - 0.6 * rig.tv.on; // down, not out: the shelf keeps its warm wood during Play
    if (spot.current) spot.current.intensity = 330 * k;
    if (fill.current) fill.current.intensity = 0.9 * k;
    if (rimA.current) rimA.current.intensity = 3.5 * k;
    if (rimB.current) rimB.current.intensity = 1.6 * k;
    // The shelf lights also step back for the phone picker: the covers up close would burn out.
    const kp = k * (1 - 0.75 * rig.picker.open);
    if (pool.current) pool.current.intensity = 95 * kp;
    if (softbox.current) softbox.current.intensity = 7 * kp;
    if (washTv.current) washTv.current.intensity = 36 * k;
    if (washShelf.current) washShelf.current.intensity = 22 * kp;
    if (motes.current) motes.current.visible = rig.tv.on < 0.5 && rig.picker.open < 0.5;
    scene.environmentIntensity = 1 - 0.6 * rig.tv.on;
  });
  return (
    <>
      <ambientLight intensity={0.03} />
      {/* Warm key from above-left: pools on the wall and throws the TV's and shelves' shadows onto it (full tier);
          a narrower cone lets the wall fall off towards black at the frame edges. */}
      <spotLight
        ref={spot}
        position={[-4, 8.5, 8]}
        angle={0.72}
        penumbra={1}
        intensity={330}
        color="#ffd9ad"
        castShadow={shadows}
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
      <group ref={key}>
        <directionalLight ref={fill} intensity={0.9} />
      </group>
      {/* Rim from behind: catches the top bevels and back edges so silhouettes lift off the stage. */}
      <directionalLight ref={rimA} position={[-2, 4, -6]} intensity={3.5} color="#dfe6ff" />
      <directionalLight ref={rimB} position={[5, 2, -3]} intensity={1.6} color="#f2c48a" />
      {/* Studio softbox above and in front of the shelves: broad, soft highlights on case shells, wood and the
          player top (rect area light: no shadows, PBR-correct falloff). */}
      <rectAreaLight
        ref={softbox}
        width={4.5}
        height={1.6}
        intensity={7}
        color="#fff0dc"
        position={[L.boards[1].x - 0.6, L.boards[1].y + 3.2, L.boards[1].z + 3.6]}
        onUpdate={(l) => l.lookAt(L.boards[1].x - 0.3, L.boards[1].y, L.boards[1].z)}
      />
      {/* Pool on the upper shelf: the CDs are the brightest thing after the TV. */}
      <primitive object={poolTarget} position={[L.boards[1].x - 0.4, L.boards[1].y + 0.6, L.boards[1].z]} />
      <spotLight
        ref={pool}
        position={[L.boards[1].x - 0.4, L.boards[1].y + 4.5, L.boards[1].z + 3.2]}
        target={poolTarget}
        angle={0.46}
        penumbra={0.85}
        intensity={95}
        color="#ffe2bd"
      />
      {/* Ceiling wall-washers: two warm scallops on the plaster, over the TV and over the shelves, so the wall reads
          as a lit room surface with light and falloff, not a flat gradient. No shadows (cheap on the iGPU). */}
      <primitive object={washTargets[0]} position={[L.tv.x, L.tv.y - L.tvH * 0.2, wallZ(L)]} />
      <spotLight
        ref={washTv}
        position={[L.tv.x, L.tv.y + L.tvH * 0.5 + 1.6, wallZ(L) + 0.9]}
        target={washTargets[0]}
        angle={0.55}
        penumbra={0.9}
        intensity={36}
        color="#ffcf9a"
      />
      <primitive object={washTargets[1]} position={[L.boards[1].x, L.boards[1].y + 0.4, wallZ(L)]} />
      <spotLight
        ref={washShelf}
        position={[L.boards[1].x, L.boards[1].y + UPRIGHT.h[1] + 1.5, wallZ(L) + 0.8]}
        target={washTargets[1]}
        angle={0.5}
        penumbra={0.9}
        intensity={22}
        color="#ffcf9a"
      />
      {/* Dust in the shelf light: slow motes that catch the pool (still in reduced motion; gone during Play). */}
      <group ref={motes}>
        <Sparkles
          count={36}
          position={[L.boards[1].x - 0.3, L.boards[1].y + 1.1, L.boards[1].z + 1.2]}
          scale={[BOARD.w * 1.1, 2.2, 1.6]}
          size={2.2}
          speed={ambience ? 0.12 : 0}
          noise={0.6}
          opacity={0.45}
          color="#ffd9a8"
        />
      </group>
    </>
  );
}

const wallZ = (L: Layout) => L.tv.z - TV.depth - 0.01;

/** Wall TV: Blender frame and standby LED; the dark glass is a plane here, the HTML screens lie over it. */
export function Tv({ L, hint, reduced }: { L: Layout; hint: string; reduced: boolean }) {
  const { geo } = useParts();
  const k = L.tvW / TV.w; // phones hang a smaller TV
  return (
    <group position={[L.tv.x, L.tv.y, L.tv.z]}>
      <group scale={S * k}>
        <mesh geometry={geo("tv_frame")} material={M.tvFrame} />
      </group>
      {/* The panel sits flush with the bezel front (the bezel is 1.5 mm proud): no lit ledge along its edges. */}
      <mesh
        position={[0, 0, 0.016]}
        ref={(el) => void (rig.anchors.tvGlass = el)}
        onClick={() => rig.onTvClick()}
        onPointerOver={() => rig.tvHover(true)}
        onPointerOut={() => rig.tvHover(false)}
      >
        <planeGeometry args={[L.tvW, L.tvH]} />
        {/* Unlit: the room's lights never grey the panel; a powered panel's faint backlight lifts its centre off
            dead black, the glass above carries the reflections. */}
        <meshBasicMaterial map={panelGlow()} toneMapped={false} />
      </mesh>
      <group position={[0, 0, 0.016]}>
        <TvIdle w={L.tvW} h={L.tvH} hint={hint} reduced={reduced} stacked={L.stacked} />
      </group>
      {/* Glass over the picture: a real reflection of the room's light, not a painted band. */}
      <mesh position={[0, 0, 0.022]} material={glassMat} renderOrder={4}>
        <planeGeometry args={[L.tvW, L.tvH]} />
      </mesh>
      {/* The ceiling light catching the bezel's top edge: the panel reads as a solid object with depth. */}
      <mesh position={[0, L.tvH / 2 + TV.bezel * k - 0.006, 0.02]} material={rimMat}>
        <planeGeometry args={[L.tvW + TV.bezel * k * 2 - 0.02, 0.008]} />
      </mesh>
      <WallShadow x={0} y={0} z={0} w={L.tvW + 0.6} h={L.tvH + 0.6} />
      <TvSpill h={L.tvH} w={L.tvW} />
    </group>
  );
}

/** Manual booklet on the upper shelf, standing on a small wire stand in the free space right of the CDs. */
/** The site's own CD booklet: black cover, cream type, a small amber disc. */
function bookletCover() {
  const W = 512;
  const c = document.createElement("canvas");
  c.width = c.height = W;
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  const draw = () => {
    const g = c.getContext("2d")!;
    g.fillStyle = "#0d0c0b";
    g.fillRect(0, 0, W, W);
    // Amber disc, top-left.
    g.strokeStyle = AMBER;
    g.lineWidth = 34;
    g.beginPath();
    g.arc(110, 110, 52, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = "#ece6da";
    g.textBaseline = "alphabetic";
    g.font = `700 64px "Schibsted Grotesk Variable", Arial, sans-serif`;
    g.fillText("Liner", 44, W - 128);
    g.fillText("notes", 44, W - 60);
    g.fillStyle = "rgba(236,230,218,0.85)";
    g.font = `700 54px "Schibsted Grotesk Variable", Arial, sans-serif`;
    g.fillText("How it", 44, W - 274);
    g.fillText("works", 44, W - 210);
    t.needsUpdate = true;
  };
  draw();
  void document.fonts?.ready.then(draw);
  return t;
}

let bookletMat: MeshStandardMaterial | null = null;

export function Booklet({ L }: { L: Layout }) {
  const { geo } = useParts();
  const lift = useRef<Group>(null);
  useFrame(() => {
    if (bookletMat) bookletMat.emissiveIntensity = (0.18 + 0.25 * rig.bookletHover) * (1 - 0.9 * rig.tv.on);
    // Hover: the booklet comes forward off the upright a little.
    if (lift.current) {
      const z = lift.current.position.z;
      const t = 0.14 * rig.bookletHover;
      lift.current.position.z = z + (t - z) * 0.25;
      if (Math.abs(t - lift.current.position.z) > 0.002) rig.invalidate();
    }
  });
  bookletMat ??= (() => {
    const map = bookletCover();
    return new MeshStandardMaterial({ map, emissiveMap: map, emissive: "#ffffff", emissiveIntensity: 0.45, roughness: 0.8 });
  })();
  // On a small wire plate stand at the front right of the upper shelf, cover to the room.
  const b = L.boards[1];
  const k = 0.85; // a booklet, a little smaller than a case
  const x = b.x + BOARD.w / 2 - UPRIGHT.t - 0.62 * k - 0.18;
  const z = 0.35;
  return (
    <>
    <WireStand x={x} y={b.y} z={z} k={k} />
    {/* Turned toward the camera, then leaning back onto the stand's leg; its foot rests on the front lip. */}
    <group position={[x, b.y + 0.05, z]} rotation={[-0.26, -0.3, 0, "YXZ"]} scale={k}>
      <group ref={lift}>
      <mesh
        geometry={geo("booklet")}
        material={M.booklet}
        scale={S}
        ref={(el) => void (rig.anchors.booklet = el)}
        onClick={() => rig.buttons.booklet?.click()}
        onPointerOver={() => {
          document.body.style.cursor = "pointer";
          rig.bookletHover = 1;
          rig.invalidate();
        }}
        onPointerOut={() => {
          document.body.style.cursor = "";
          rig.bookletHover = 0;
          rig.invalidate();
        }}
      />
      <mesh position={[0, 0.6, 0.016]} material={bookletMat}>
        <planeGeometry args={[1.18, 1.18]} />
      </mesh>
      </group>
    </group>
    </>
  );
}

/** A small dark wire plate stand: front lip, two hooks, a back leg and a foot plate. */
const wireMat = new MeshStandardMaterial({ color: "#1c1a18", metalness: 0.7, roughness: 0.35 });
function WireStand({ x, y, z, k }: { x: number; y: number; z: number; k: number }) {
  const w = 1.0 * k;
  return (
    <group position={[x, y, z]} rotation={[0, -0.3, 0]}>
      <mesh position={[0, 0.05, 0.05]} rotation={[0, 0, Math.PI / 2]} material={wireMat}>
        <cylinderGeometry args={[0.012, 0.012, w, 8]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * w * 0.35, 0.025, 0.02]} material={wireMat}>
          <cylinderGeometry args={[0.01, 0.01, 0.06, 8]} />
        </mesh>
      ))}
      <mesh position={[0, 0.26, -0.42]} rotation={[0.5, 0, 0]} material={wireMat}>
        <cylinderGeometry args={[0.011, 0.011, 0.6, 8]} />
      </mesh>
      <mesh position={[0, 0.006, -0.2]} material={wireMat}>
        <boxGeometry args={[w * 0.8, 0.012, 0.5]} />
      </mesh>
    </group>
  );
}

const wallMat = new MeshStandardMaterial({ color: "#211a14", roughness: 0.92, bumpMap: plaster(), bumpScale: 1.4, envMapIntensity: 0.2 });

/** Plaster: soft value noise, tiled; drawn once. */
function plaster() {
  const W = 256;
  const c = document.createElement("canvas");
  c.width = c.height = W;
  const g = c.getContext("2d")!;
  const img = g.createImageData(W, W);
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < W * W; i++) {
    const v = 110 + rnd() * 40;
    img.data.set([v, v, v, 255], i * 4);
  }
  g.putImageData(img, 0, 0);
  g.globalAlpha = 0.5;
  g.drawImage(c, 0, 0, W / 2, W / 2, 0, 0, W, W); // soften: a blurred copy on top
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(14, 10);
  return t;
}

/** The wall the TV and shelves hang on: a shade lighter than the void, so the key light pools on it and the
 *  objects read as mounted, not floating. */
// 512 px WebP: a tile covers only a small patch of the screen, so the 1k JPGs (2 MB) bought nothing visible.
const PLASTER = ["/models/ph/plastered_wall_diff_512.webp", "/models/ph/plastered_wall_nor_gl_512.webp", "/models/ph/plastered_wall_rough_512.webp"];

/** Plain wall for software rasterisers and low tiers (the photographed plaster costs too much there). */
export function Wall({ L, rich }: { L: Layout; rich: boolean }) {
  if (!rich)
    return (
      <mesh material={wallMat} position={[L.tv.x, L.tv.y, L.tv.z - TV.depth - 0.01]} renderOrder={-2} receiveShadow>
        <planeGeometry args={[60, 40]} />
      </mesh>
    );
  return <PlasterWall L={L} />;
}

function PlasterWall({ L }: { L: Layout }) {
  // Photographed plaster (Poly Haven "Plastered Wall", CC0), about 2 m per tile, tinted dark.
  const maps = useTexture(PLASTER, (ts) => {
    [ts].flat().forEach((t, i) => {
      t.wrapS = t.wrapT = RepeatWrapping;
      t.repeat.set(30, 20);
      t.anisotropy = 4;
      if (i === 0) t.colorSpace = SRGBColorSpace;
    });
  });
  const mat = useMemo(
    () =>
      new MeshStandardMaterial({
        map: maps[0],
        normalMap: maps[1],
        normalScale: new Vector2(0.8, 0.8),
        roughnessMap: maps[2],
        color: "#3a2f27",
        envMapIntensity: 0.2,
      }),
    [maps],
  );
  useEffect(() => () => mat.dispose(), [mat]);
  return (
    <mesh material={mat} position={[L.tv.x, L.tv.y, L.tv.z - TV.depth - 0.01]} renderOrder={-2} receiveShadow>
      <planeGeometry args={[60, 40]} />
    </mesh>
  );
}

const sc = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];

/** CSS matrix3d mapping the rect (0,0)-(w,h) onto the quad p (tl, tr, br, bl), in px (Heckbert's square-to-quad). */
function quadMatrix(w: number, h: number, p: { x: number; y: number }[]) {
  const [p0, p1, p2, p3] = p;
  const dx1 = p1.x - p2.x, dx2 = p3.x - p2.x, dx3 = p0.x - p1.x + p2.x - p3.x; // prettier-ignore
  const dy1 = p1.y - p2.y, dy2 = p3.y - p2.y, dy3 = p0.y - p1.y + p2.y - p3.y; // prettier-ignore
  const den = dx1 * dy2 - dx2 * dy1;
  const g = den ? (dx3 * dy2 - dx2 * dy3) / den : 0;
  const k = den ? (dx1 * dy3 - dx3 * dy1) / den : 0;
  const a = p1.x - p0.x + g * p1.x, b = p3.x - p0.x + k * p3.x; // prettier-ignore
  const d = p1.y - p0.y + g * p1.y, e = p3.y - p0.y + k * p3.y; // prettier-ignore
  return `matrix3d(${a / w},${d / w},0,${g / w},${b / h},${e / h},0,${k / h},0,0,1,0,${p0.x},${p0.y},0,1)`;
}

/** Lays the page preview over the TV screen while the page is on. The preview box has the screen's shape at the size the screen has when it
 *  just covers the view; the page inside is viewport-sized and centred, so at full cover it lands exactly where the
 *  real page will be. Mounted last, so the camera pose is current. */
export function TvSync({ L }: { L: Layout }) {
  useFrame(({ camera, size }) => {
    const el = rig.previewEl;
    const showPage = !!el && rig.tv.on > 0;
    if (!showPage) return;
    const headerH = document.querySelector("header")?.offsetHeight ?? 0; // read before this frame's writes
    const bandH = (el.querySelector("article")?.firstElementChild as HTMLElement | null)?.offsetHeight ?? 0;
    const aspect = L.tvW / L.tvH;
    const W = Math.max(size.width, size.height * aspect);
    const H = W / aspect;
    camera.updateMatrixWorld();
    const { x, y, z } = L.tv;
    sc[0].set(x - L.tvW / 2, y + L.tvH / 2, z);
    sc[1].set(x + L.tvW / 2, y + L.tvH / 2, z);
    sc[2].set(x + L.tvW / 2, y - L.tvH / 2, z);
    sc[3].set(x - L.tvW / 2, y - L.tvH / 2, z);
    const quad = sc.map((v) => {
      tmp.copy(v).project(camera);
      return { x: ((tmp.x + 1) / 2) * size.width, y: ((1 - tmp.y) / 2) * size.height };
    });
    const matrix = quadMatrix(W, H, quad);
    // Glass: full on the wall, gone by the time the screen fills the view: the page itself is clean.
    const fill = Math.hypot(quad[1].x - quad[0].x, quad[1].y - quad[0].y) / W;
    const glass = String(Math.min(1, Math.max(0, (1 - fill) / 0.45)));
    el.style.width = `${W}px`;
    el.style.height = `${H}px`;
    el.style.transform = matrix;
    el.style.setProperty("--glass", glass);
    el.style.setProperty("--dirt", String(rig.dirt));
    el.style.setProperty("--header-h", `${headerH}px`);
    // The box has the screen's shape, the page the viewport's: the margins beside it carry the page's own colours
    // (header, hero band, body), so the screen reads as the page, not a page inset in black.
    const top = (H - size.height) / 2 + headerH;
    el.style.background = `linear-gradient(var(--bg) ${top}px, ${rig.pageTint} ${top}px ${top + bandH}px, var(--surface) ${top + bandH}px)`;
    const page = el.firstElementChild as HTMLElement | null;
    if (page) {
      page.style.width = `${size.width}px`;
      page.style.height = `${size.height}px`;
      page.style.transform = `translate(${(W - size.width) / 2}px, ${(H - size.height) / 2}px)`;
    }
  });
  return null;
}

/** Shadow flags for every opaque mesh (once per new mesh): opaque objects cast and receive, the wall only receives,
 *  transparent ones (glass, shell, backdrop, fake wall shadows) do neither. */
export function ShadowFlags({ on }: { on: boolean }) {
  const seen = useRef(0);
  useFrame(({ scene }) => {
    if (!on) return;
    let n = 0;
    scene.traverse((o) => void (n += (o as Mesh).isMesh ? 1 : 0));
    if (n === seen.current) return;
    seen.current = n;
    scene.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh) return;
      const mat = m.material as { transparent?: boolean } | undefined;
      const opaque = !mat?.transparent && m.visible;
      const g = m.geometry as { type?: string } | undefined;
      const small = g?.type === "PlaneGeometry" || "text" in m; // planes and troika text never cast
      m.castShadow = opaque && m.material !== wallMat && !small;
      m.receiveShadow = opaque;
    });
  });
  return null;
}

/** The screen's glow on the room: a soft light in front of the TV, tinted by the logo / page colour. */
function TvSpill({ h, w }: { h: number; w: number }) {
  const light = useRef<PointLight>(null);
  const face = useRef<RectAreaLight>(null);
  useFrame(() => {
    if (light.current) {
      light.current.color.set(rig.tvTint);
      light.current.intensity = 2.6 * (1 - 0.7 * rig.tv.on); // no cold halo round the page
    }
    // While the page is on, the screen itself becomes a soft light on the room, in the project's colour.
    if (face.current) {
      face.current.color.set(rig.pageTint);
      face.current.intensity = 3.5 * rig.tv.on;
    }
  });
  // Behind the panel, against the wall: a halo of the screen's colour around the TV, never a hotspot on the glass.
  return (
    <>
      <pointLight ref={light} position={[0, 0, -0.12]} distance={h * 1.4} decay={1.6} />
      <rectAreaLight ref={face} width={w} height={h} intensity={0} position={[0, 0, 0.05]} rotation={[0, 0, 0]} />
    </>
  );
}


// Additive glass, unlit: the room's direct lights (the softbox above the shelves) mirrored in it as a blown-out
// blob on phones. The reflection is painted instead, the same as the CSS glass over the page during Play:
// a faint sheen from the top edge and one thin glint.
const glassMat = new MeshBasicMaterial({
  map: glassStreak(),
  transparent: true,
  blending: AdditiveBlending,
  depthWrite: false,
  toneMapped: false,
});

function glassStreak() {
  const W = 512;
  const H = 288;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  // On black (additive): the alpha is baked into the brightness.
  g.fillStyle = "#000000";
  g.fillRect(0, 0, W, H);
  const sheen = g.createLinearGradient(0, 0, 0, H * 0.38);
  sheen.addColorStop(0, "rgba(255,244,228,0.07)");
  sheen.addColorStop(1, "rgba(255,244,228,0)");
  g.fillStyle = sheen;
  g.fillRect(0, 0, W, H);
  // A soft reflection of the room's key light: a wide radial falloff in the upper-left corner, no hard edges.
  const glint = g.createRadialGradient(W * 0.22, H * 0.12, 0, W * 0.22, H * 0.12, W * 0.45);
  glint.addColorStop(0, "rgba(255,244,228,0.06)");
  glint.addColorStop(1, "rgba(255,244,228,0)");
  g.fillStyle = glint;
  g.fillRect(0, 0, W, H);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

const LOGO_COLOURS = ["amber", "clay", "lilac", "steel", "sage", "stone", "sand", "grey"] as const;
// Lit pixels, not a sticker: soft-edged disc with scanlines and a brighter core, tinted by the material colour.
const logoMat = new MeshBasicMaterial({ map: logoTexture(), color: "#eaad5e", transparent: true, depthWrite: false, toneMapped: false });
const logoGlowMat = new MeshBasicMaterial({
  map: radialGlow(),
  color: "#eaad5e",
  transparent: true,
  opacity: 0.3,
  blending: AdditiveBlending,
  depthWrite: false,
  toneMapped: false,
});

function logoTexture() {
  const W = 256;
  const c = document.createElement("canvas");
  c.width = c.height = W;
  const g = c.getContext("2d")!;
  const o = W / 2;
  // Disc with a hole: a soft rim (the screen's pixel bloom) and a slightly hotter centre.
  const body = g.createRadialGradient(o, o, W * 0.12, o, o, W * 0.47);
  body.addColorStop(0, "rgba(255,255,255,1)");
  body.addColorStop(0.85, "rgba(236,236,236,1)");
  body.addColorStop(1, "rgba(220,220,220,0)");
  g.fillStyle = body;
  g.beginPath();
  g.arc(o, o, W * 0.47, 0, Math.PI * 2);
  g.fill();
  g.globalCompositeOperation = "destination-out";
  const hole = g.createRadialGradient(o, o, W * 0.1, o, o, W * 0.15);
  hole.addColorStop(0, "rgba(0,0,0,1)");
  hole.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = hole;
  g.beginPath();
  g.arc(o, o, W * 0.15, 0, Math.PI * 2);
  g.fill();
  // Scanlines: every other 4 px row a little dimmer (mipmaps smooth them out when the logo is small).
  g.globalCompositeOperation = "source-atop";
  g.fillStyle = "rgba(0,0,0,0.22)";
  for (let y = 0; y < W; y += 8) g.fillRect(0, y, W, 4);
  // Hub: a small lit centre dot inside the hole.
  g.globalCompositeOperation = "source-over";
  g.fillStyle = "#ffffff";
  g.beginPath();
  g.arc(o, o, W * 0.055, 0, Math.PI * 2);
  g.fill();
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

let panelTex: CanvasTexture | null = null;
function panelGlow() {
  panelTex ??= canvasTex(
    128,
    (g, s) => {
      const r = g.createRadialGradient(s / 2, s * 0.45, 0, s / 2, s / 2, s * 0.72);
      r.addColorStop(0, "#17171a");
      r.addColorStop(1, "#08080a");
      g.fillStyle = r;
      g.fillRect(0, 0, s, s);
    },
    true,
  );
  return panelTex;
}

function radialGlow() {
  const W = 128;
  const c = document.createElement("canvas");
  c.width = c.height = W;
  const g = c.getContext("2d")!;
  const r = g.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W / 2);
  r.addColorStop(0, "rgba(255,255,255,1)");
  r.addColorStop(0.35, "rgba(255,255,255,0.35)");
  r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, W, W);
  return new CanvasTexture(c);
}

/** Idle TV: one CD logo bouncing off the screen edges, a new colour on every hit, and the
 *  hint below; it keeps going until Play puts the page on the screen. Still and centred in reduced motion. */
function TvIdle({ w, h, hint, reduced, stacked }: { w: number; h: number; hint: string; reduced: boolean; stacked: boolean }) {
  const g = useRef<Group>(null);
  const r = h * 0.15;
  // The disc's edge touches the screen's edge exactly (no early turn). The hint band is kept clear only while
  // a hint shows.
  const minX = -w / 2 + r;
  const maxX = w / 2 - r;
  const maxY = h / 2 - r;
  const minY = (hint ? -h / 2 + h * 0.26 : -h / 2) + r;
  // Crossing times in a 7:5 ratio, starting in a corner: the logo hits a corner again every 35 s, and a few
  // near-misses in between (the old screensaver joke).
  const TX = 7;
  const TY = 5;
  const st = useRef({ x: minX, y: maxY, dx: 1, dy: -1, c: 0 });
  useFrame((_, dt) => {
    if (!g.current) return;
    g.current.visible = rig.tv.on < 0.99;
    const s = st.current;
    if (reduced) {
      s.x = 0;
      s.y = (minY + maxY) / 2;
    } else {
      const d = Math.min(dt, 0.05);
      s.x += (s.dx * (maxX - minX) * d) / TX;
      s.y += (s.dy * (maxY - minY) * d) / TY;
      let hit = false;
      if (s.x <= minX || s.x >= maxX) {
        s.dx = -s.dx;
        s.x = Math.min(maxX, Math.max(minX, s.x));
        hit = true;
      }
      if (s.y <= minY || s.y >= maxY) {
        s.dy = -s.dy;
        s.y = Math.min(maxY, Math.max(minY, s.y));
        hit = true;
      }
      if (hit) {
        s.c = (s.c + 1) % LOGO_COLOURS.length;
        const hex = accentHex(LOGO_COLOURS[s.c]);
        logoMat.color.set(hex);
        logoGlowMat.color.set(hex);
        rig.tvTint = hex;
      }
    }
    g.current.position.set(s.x, s.y, 0.002);
  });
  return (
    <>
      <group ref={g}>
        {/* The logo lights the panel around it a little, in its own colour. */}
        <mesh material={logoGlowMat} position={[0, 0, -0.001]}>
          <planeGeometry args={[r * 4.2, r * 4.2]} />
        </mesh>
        <mesh material={logoMat}>
          <planeGeometry args={[r * 2.13, r * 2.13]} />
        </mesh>
      </group>
      {hint && (
        <Text
          font={SPINE_FONT}
          position={[0, -h / 2 + h * 0.13, 0.003]}
          fontSize={h * (stacked ? 0.085 : 0.062)}
          maxWidth={w * 0.9}
          textAlign="center"
          anchorX="center"
          anchorY="middle"
          color={INK}
        >
          {hint}
        </Text>
      )}
    </>
  );
}
