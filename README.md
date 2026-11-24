# stakd

Personal and shared household finance PWA with 160+ world currencies, live FX conversion, savings pockets, monthly budgets, optional trackers, and Together spaces.

## Local Development

**Prerequisites:** Node.js `22.12+`

```bash
npm install
cp .env.example .env.local
# Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.local
npm run dev
```

The app runs on `http://localhost:3000`.

## Scripts

- `npm run dev` — Start local Vite dev server
- `npm run lint` — TypeScript type check (`tsc --noEmit`)
- `npm test` — Run unit tests (`tsx --test`)
- `npm run build` — Production build + PWA service worker into `dist/`

## Supabase Setup

1. Create a Supabase project and open **SQL Editor → New query**.
2. Paste and run everything inside `supabase/schema.sql` (creates `user_profiles`, `user_records`, `spaces`, `space_records`, strict RLS policies, triggers, `join_together_space` RPC, and Realtime).
3. Under **Authentication → Providers → Google**, enable Google Sign-In.
4. Under **Authentication → URL Configuration**, set Site URL to `https://stakd.pages.dev` and add `https://stakd.pages.dev/**` and `http://localhost:3000/**` to Redirect URLs.

## Deployment (Cloudflare Pages)

- **Build command:** `npm run build`
- **Build output directory:** `dist`
- **Node version:** pinned via `.node-version` (`22.22.2`)
- **Environment variables:** `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`
- SPA routing (`public/_redirects`) and security/PWA cache headers (`public/_headers`) are bundled automatically into `dist/`.
