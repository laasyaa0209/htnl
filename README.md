# ScamShield AI

An offline-first cybersecurity and scam detection dashboard built with a **Spatial Neo-Glass** design system, Bento Grid layout, adaptive Dark/Light Mode, and a real-time interactive **Three.js WebGL** generative core.

Zero build step required—push straight to GitHub to host on **GitHub Pages**.

## Project Structure

```text
.
├── .github/
│   └── workflows/
│       └── deploy.yml          # Automatic GitHub Pages deployment workflow
├── assets/
│   └── icons/
│       └── favicon.svg         # Brand shield favicon
├── src/
│   ├── styles/
│   │   ├── theme.css           # Design tokens, dark/light palettes, dynamic state vars
│   │   ├── layout.css          # Ambient mesh, navbar, hero, bento grid, dock, responsive
│   │   └── components.css      # Buttons, scanner workspace, gauge, telemetry, history, modal
│   └── js/
│       ├── config.js           # Tweakable 3D shader/geometry config & sample payloads
│       ├── engine.js           # Local heuristic scam/phishing analyzer & highlighter
│       ├── core3d.js           # Three.js simplex-noise shader, orbit controls & fallback
│       ├── ui.js               # Theme, privacy mask, gauge, sparkline, history, Cmd+K
│       ├── supabase.js         # Optional Supabase Cloud Sync client (RLS-protected)
│       └── main.js             # Entry point, motion choreography & scroll spy
├── supabase/
│   └── migrations/
│       └── 20261229_create_scamshield_scans_table.sql  # Database schema & RLS policies
├── .gitignore
├── .nojekyll                   # Disables Jekyll so assets/src serve directly
├── index.html                  # Semantic HTML5 shell
├── LICENSE
└── README.md
```

## Features

- **100% Client-Side Heuristic Scanner:** Detects lookalike domains, punycode (`xn--`), raw IP URLs, `@` redirects, high-risk TLDs, URL shorteners, urgency/coercion phrases, OTP prompts, crypto seed-phrase lures, and brand impersonation.
- **Interactive 3D Generative Core:** Custom GLSL Ashima 3D Simplex Noise icosahedron with Fresnel iridescence, wireframe shell, orbital rings, 220 neural particles, drag-to-orbit inertia, cursor parallax, and dynamic state shockwaves (`idle`, `analyzing`, `safe`, `warning`, `alert`).
- **Offline / Accessibility Safeguards:** Automatically clamps `devicePixelRatio` to `2`, pauses rendering when hidden/offscreen, handles WebGL context loss, and swaps to a pure CSS-3D fallback orb if WebGL/CDN is unavailable or `prefers-reduced-motion` is enabled.
- **Privacy & Productivity:** Dark/Light Mode toggle, Privacy Redaction Mask (blurs sensitive text until hovered), `Cmd+K` / `Ctrl+K` Command Palette, `localStorage` scan history, and JSON report export.

## Supabase Cloud Sync

ScamShield AI works offline-first using `localStorage` and also connects to **Supabase** (`public.scans`) using the public publishable key in [`src/js/config.js`](src/js/config.js) (`SUPABASE_CONFIG`).

- Toggle **Supabase Cloud Sync** anytime inside the **Live Telemetry** card.
- When **Privacy Mask** is enabled, snippet text is redacted client-side before sending to Supabase.
- Row Level Security (`supabase/migrations/20261229_create_scamshield_scans_table.sql`) allows anonymous write-only scan telemetry (`INSERT` only; `user_id IS NULL`) while scoping reads/updates/deletes strictly to authenticated owners (`auth.uid() = user_id`).

## Customization

- **Theme & Colors:** Edit CSS variables in [`src/styles/theme.css`](src/styles/theme.css).
- **3D Geometry, Noise & State Palettes:** Edit `CONFIG_3D` in [`src/js/config.js`](src/js/config.js).
- **Detection Rules:** Edit heuristic rules in [`src/js/engine.js`](src/js/engine.js).

## Run Locally

Because the app uses native ES Modules (`<script type="module">`), serve it over HTTP rather than opening via `file://`:

```bash
python -m http.server 8000
```

Then open `http://localhost:8000` in your browser.

## Deploy to GitHub Pages

1. Initialize Git and push this folder to a new GitHub repository:

```bash
git init
git add .
git commit -m "Initial commit: ScamShield AI"
git branch -M main
git remote add origin https://github.com/<YOUR-USERNAME>/<YOUR-REPO>.git
git push -u origin main
```

2. On GitHub, go to **Settings → Pages → Build and deployment**.
3. Set **Source** to **GitHub Actions**.
4. The workflow in `.github/workflows/deploy.yml` will deploy automatically on every push to `main` (and you can also trigger it manually from the **Actions** tab).

> **Note:** ScamShield AI uses local heuristic checks to assist your judgment; always verify critical financial or security alerts directly with the official provider.
