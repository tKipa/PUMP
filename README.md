# PUMP Mobile V7.10 — JavaScript / GitHub Pages

The original play-money demo, converted to JavaScript + JSX. React, the gameplay engine, stylesheet, logo, audio and existing game settings are preserved. GitHub Pages serves the optimized Vite static bundle, not a production gambling backend.

## Local development

Use Node.js 22.12+ (or newer supported version).

```sh
npm install
npm run dev
```

Production: `npm run build` (output: `dist/`), then `npm run preview`. Commit the generated package-lock.json after the first successful install; later builds will use npm ci. Direct dependency versions are pinned to the original source lockfile.

## GitHub Pages

1. Upload this project's contents, including the hidden .github directory, to your repository root on main.
2. Open Settings → Pages → Build and deployment → Source → GitHub Actions.
3. Open Actions and run the Deploy PUMP demo workflow if needed. The workflow installs dependencies, builds and publishes dist.

Relative base paths support either a repository subpath or a custom domain.

## Notes

This is a browser-local demo, not a secure multiplayer or real-money backend. The existing 18+ self-declaration and payout cap remain demo-side controls. The prior server wrapper did not implement game settlement or a remote game engine. Full dependency install and production build were not executable in the conversion environment because the npm registry was unreachable.
