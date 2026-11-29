# Yusuf Berat Negiz · Portfolio

My developer portfolio. Each project is a CD on a 3D shelf: pick one, put it in the player, press Play, and the TV on the wall opens its case study. Recruiters who would rather skim get a plain list view of the same projects.

## Projects on the shelf

- **Accountie**: turns receipt photos into reviewable journal entries for Turkish accountants who use Luca.
- **TEKNOFEST S.A.K.A**: perception, mapping and a Unity test bench for a drone that finds a safe route for a ground vehicle in a disaster area.
- **Exai**: turns course materials and past exams into exam-style practice questions.
- **Low-Cost Hyperspectral Plant Monitoring**: a hyperspectral camera system for plant monitoring, at about USD 600.
- **Talkd**: an iOS prototype for anonymous 15-minute chats with a stranger, matched by topic.

Every case study has an animated scene of how the project works.

## Stack

- Next.js 16 (App Router, static export) and React 19
- React Three Fiber, drei and three.js for the shelf, the player and the TV
- GSAP for the camera and disc choreography, Howler for the sound effects
- Zustand for scene state, Zod for the content schema
- CSS Modules; no UI framework

The 3D bundle loads only on the home page. Project pages, the list, About and Contact are plain HTML and CSS, so they stay fast and work without WebGL. Reduced motion is respected everywhere, and the shelf falls back to the list if WebGL is missing or too slow.

## Run it

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

```bash
npm run build
```

builds the static site into `out/`.

## Where things are

- `app/`: routes (home, `/projects`, `/projects/[slug]`, `/about`, `/contact`)
- `components/scene/`: the 3D room (shelf, CD cases, player, TV, liner notes)
- `components/site/`: the site pages and the animated case-study scenes (`visuals/`)
- `content/projects.json`, `content/cv-draft.json`: all project and CV text
- `public/`: models, textures, sounds, fonts and project media
- `vercel.json`: security headers (Content Security Policy and friends)

## Deploy

The site is a static export, deployed on Vercel. Security headers are set in `vercel.json`.

## Credits

- Wood and plaster textures: [Poly Haven](https://polyhaven.com) (CC0)
- Sound effects: [Kenney](https://kenney.nl) Interface Sounds and Impact Sounds (CC0), layered with synthesised tones
- Fonts: Schibsted Grotesk and Doto via [Fontsource](https://fontsource.org) (SIL Open Font License 1.1)
- GPU benchmark data: [detect-gpu](https://github.com/pmndrs/detect-gpu) (MIT)

Project screenshots, footage and photos are my own work.

© 2026 Yusuf Berat Negiz. All rights reserved.
