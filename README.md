# pegpeg.net

Source for [pegpeg.net](https://pegpeg.net), the website of PegPeg, an independent creative technology studio in Barcelona.

The home page is a single dark blue foil balloon, the heavy lowercase "p" from the pegpeg logo, ray traced in a photo studio and simulated so it can be pushed, batted, grabbed and thrown. The rest of the site, in Spanish, English and Catalan, is an explorable 3D star system: every project PegPeg has made is a world orbiting an orange star. It's built with Next.js (App Router, static export), React Three Fiber, postprocessing, GSAP and Tailwind CSS, set in Unbounded, Geist and Geist Mono. The build output is plain static files, served by Apache.

## Develop

```sh
nvm use               # Node 22
npm install
npm run dev           # http://localhost:3000/es/
npm run build         # static site in out/
npm start             # serve out/ locally
npm run typecheck     # after a build, so Next's route types are included
npm run check:content # projects, images, translations, and one world per listed project
npm run check:balloon # the balloon lands, rights itself and survives a throw
npm run budget        # first-load JavaScript per page, and no three.js in it
```

CI runs all of these on every pull request.

## How it's put together

| Where | What |
|---|---|
| `app/[locale]/page.tsx` | The home page: the balloon. |
| `components/balloon/` | The balloon: its physics (`physics.ts`), the ray-traced picture (`shader.ts`) and the stage and touch (`BalloonCanvas.tsx`, loaded lazily). |
| `app/[locale]/(site)/`, `app/[locale]/[section]/[slug]/` | Every other page, with the header and footer (project pages add their own). Section names are translated in the URL (`lib/i18n.ts`), matching the previous site's addresses. |
| `app/(short)/` | Projects at short English addresses (`/yutub/`, `/pong-game/`, `/socialpreviewbot/`, `/mixmastertube/`), with the balloon in the top left. They replace `/en/projects/<slug>/`, which redirects there; in Spanish and Catalan the same balloon page stays at the old address. The list is `shortPaths` in `lib/i18n.ts`, and `check:content` fails if it and the folders disagree. |
| `app/(root)/` | The bare domain. Apache answers it with a redirect based on `Accept-Language`. |
| `app/global-not-found.tsx` | The 404 page, in all three languages. |
| `content/i18n/` | Interface copy per language. The build fails if a language is missing a key. |
| `content/projects*.ts` | Every project, in English with Spanish and Catalan alongside. Only real work, real facts. |
| `lib/universe.ts` | The system as plain data: each world's type, palette, size, rings, moons, tilt, day and orbit. No three.js, no project text. |
| `components/universe/` | The universe: the stage, interface, labels, panels, index, loader and sound (page side), and `scene/` and `shaders/` (the 3D, loaded lazily). |
| `components/project/` | Case-study pages, each with its world turning live (`universe/Portrait.tsx`). |
| `public/universe/poster.webp` | The picture of the system shown without WebGL. |
| `public/work/` | Project images (WebP). Their sizes are in `content/media.json`. |
| `public/llms.txt` | What PegPeg is and does, for AI agents and assistants (`/AGENTS.md` redirects here). |
| `public/.htaccess` | HTTPS, redirects from the old addresses, security headers, caching. |
| `public/api/contact.php` | The contact endpoint, for the contact page and the home page's "@" form (`components/balloon/ContactAt.tsx`). It sends through Postmark's API. |

### The balloon

- **Shape:** the outline is the "p" of the pegpeg.net logo, traced from its pixels as a few rounded boxes (stem, bowl, slit counter, two notches). It is two foil sheets sealed at that outline and inflated: the foil rises along a lens-shaped curve from the seam to full height `HALF` in. Corners are rounded at least that much, or the foil would fold along the mitres. `outline()` exists in both `physics.ts` and `shader.ts` and must stay in step.
- **Picture:** one full-screen shader ray-marches the balloon as a signed distance field, with the creases foil gathers near the seam, the crimped seam itself and soft dents. Reflections are traced back into the balloon (the stem shows in the bowl) and out into a studio built analytically: a light grey-blue paper sweep in a grey room with softboxes, two gelled yellow and cyan. The old pegpeg.net logo sits small at the top left (`public/pegpeg-logo.png`), the languages at the top right, and an "@" at the bottom left opens the contact form, and a small "projects" at the bottom right opens a list of the projects with short addresses. The balloon's soft shadows and contact darkening fall on the paper, and show in its own reflections.
- **Physics:** one rigid body at 480 steps a second. Air drag acts on each patch of the surface, so it glides edge-on, flutters and spins when pushed off-centre. The weight hangs just below the centre of buoyancy, so it rights itself. The ribbon's twist turns its face back to the viewer, and gentle room drafts bring it home. Contacts are soft and get firmer the deeper it presses, and the squash you see wobbles after each impact. The edges of the picture are invisible walls, armed once the balloon is wholly inside, so it can drop in from above.
- **Touch:** hover shows a hand, press and drag to carry it, release to throw, tap to bat it, and sweep past to push air at it. With reduced motion it doesn't drop in or drift; it only moves when touched.
- **In a corner:** on the balloon's project pages the view is wider, so the balloon is smaller, and its home is the top-left of the picture. Tapping it goes home (dragging still throws it). The text, in Apple's system face, sits over the studio and takes the pointer only where there's something to press.
- **Without WebGL:** a plain "p" in the display face.

### The universe

- **Adding a project:** add it to `content/projects.ts` (with its Spanish and Catalan text) and give it a world in `lib/universe.ts`. Orbits are worked out from the order of the list: inner system first, then the asteroid belt, then the earlier work. `check:content` fails if a listed project has no world.
- **Surfaces** are procedural and baked on the GPU into textures once (`scene/bakery.ts`, `shaders/planet.ts`): small for every world up front, detailed (2048×1024) for the one the camera is near, in strips so no frame stalls. Eight types: ocean, jungle, desert, ice, gas giant, lava, alien, cratered.
- **Navigation** (`navigation.ts`): click a world or its label to fly there; ← and → step through worlds; Esc goes back. The address follows (`/es/#abadia`, `/es/#studio`), and `#services`, `#about`, `#work` from the old site open the studio or the index.
- **Page and scene** share state through a small store (`store.ts`), since they render with different React renderers.
- **Quality tiers** (`lib/quality.ts`):
  - No WebGL, or a lost graphics context: the poster, with the index and panels still working.
  - Phones and low-power devices: smaller surfaces, fewer stars and rocks, lower resolution, no multisampling.
  - Reduced motion: nothing moves on its own (orbits, spin, clouds, the star's surface, grain), and camera moves are near-instant.
- **Frame budget:** measured in headless Chrome on Metal at DPR 2 while dragging the camera: median about 10.5 ms in the overview and in close-ups, no frame over 33 ms.

### Design tokens

The palette, type scale and measured contrast are at the top of `app/globals.css`. In short:
- **Colours:** `space` (background), `nebula` (panels), `starlight` (text), `haze` and `dust` (secondary text), `rim` (hairlines), `flare` (the star's orange, the one accent) and `ion` (the companion's blue).
- **Type:** Unbounded (light, scaled with size-adjust) for headlines, Geist for text, Geist Mono for small uppercase labels.
- **Panels** are solid, never backdrop-blurred, so they don't cost the 3D any frames.

## Deploy

1. `npm ci && npm run build`
2. Upload the contents of `out/`, including the hidden `.htaccess`, to the document root.
3. On the server, set `POSTMARK_TOKEN` (a Postmark server API token), `CONTACT_TO` (where contact messages go) and optionally `CONTACT_FROM` (the sender, a signature or domain verified in Postmark). Without them every message ends as "not sent"; Postmark's errors go to the PHP error log.
4. Remove the old site's `/apns/` folder from the server and revoke those keys. The `.htaccess` blocks it in the meantime.

## Content rules

Only real PegPeg projects and services. No invented clients, numbers, awards or testimonials. When a fact isn't known, it's left out rather than guessed.
