# Portfolio

Personal portfolio site.

- Live: https://justhiro55.netlify.app/

## Tech stack

Vite / TypeScript (no framework)

- The HTML is generated at build time from `src/data/cv.ts` (a plugin in `vite.config.ts`). The content can be read without JavaScript.

## Development

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # build the static site into dist/
npm run preview  # preview the build locally
npm run check    # type check
```

Uses the Node version in `.nvmrc` (24.22.3).
