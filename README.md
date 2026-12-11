# Saare Yaar — static friendship archive

A static React + TypeScript + Vite website for 59 school-memory photos and 30 friend profiles. The complete photo manifest, friend data, images, and optional background soundtrack ship as static assets with the frontend. There is no Express API, server runtime, SQLite database, login, or network service dependency.

## Run locally

```bash
npm install
npm run dev
```

Open the Vite URL printed in the terminal. To build and preview the static site:

```bash
npm run check
npm run build
npm run preview
```

The production-ready static files are written to `client/dist`. The build also pre-generates share-preview HTML for `/heoster/`, every `/friends/:slug/` page, and every `/photos/:id/` link, including Open Graph, Twitter Card, canonical, and JSON-LD metadata so link previews work without a server-side renderer. Set `SITE_URL` to the final HTTPS domain when building to emit absolute canonical and preview-image URLs plus a sitemap (for example, `SITE_URL=https://your-domain.example npm run build`). Deploy `client/dist` to any static web host; make sure it serves the generated nested `index.html` files and rewrites other unknown paths to the root `index.html`.

## Static data and local interactions

- `client/public/photo-metadata.json` is the photo manifest; photos are served from `client/public/media/memories/`.
- `client/public/friends.json` contains the self-contained friend-profile records used by the list, tree, and individual profile pages.
- Search and source filters run in the browser against those local files.
- Clicking a photo opens the full-size viewer; scroll or use the zoom controls to enlarge it. The viewer's share button creates a dedicated `/photos/:id/` link that opens the photo directly.
- Client-side navigation updates the page title and social metadata too. The generated HTML is pre-rendered for social crawlers that do not execute JavaScript.
- Photo likes are saved in that browser's `localStorage` only. They are not shared or aggregated across visitors/devices.
- Background music is `client/public/media/music/Game of Thrones Season 8 HBO.mp3`. It loops while enabled, remains active across client-side route changes, starts off by default, and requires the visitor to press the music control because browsers restrict autoplay.
- Sound effects are synthesized locally with Web Audio and remain separately opt-in.

Ask permission before sharing or reposting friends' photos, and honour requests to remove content.
