# Extra Fashion

## Stack

- React and Vite serve the storefront from `dist/`.
- Vercel Functions in `api/[...path].ts` implement the `/api` endpoints.
- Supabase Auth signs in the administrator.
- Supabase Postgres stores products, videos, and orders.
- Supabase Storage stores product images and shop videos.

## Configure Supabase

1. Create a Supabase project and run [`db/schema.sql`](./db/schema.sql) in its
   SQL Editor. It creates the tables and public `product-media` bucket, enables
   row-level security, and seeds the starter products. Re-running it does not
   overwrite existing products.
2. In Supabase Authentication, create the shop administrator manually and turn
   off public sign-ups. Copy that user's ID for `SUPABASE_ADMIN_USER_ID`.
3. Copy the project URL and publishable key from the Supabase project settings.
   Keep the secret key server-side.
4. Copy `.env.example` to `.env.local` for local work and replace every example
   value with the real Supabase values. Never commit `.env.local`.

Required variables:

| Variable | Used by |
| --- | --- |
| `VITE_SUPABASE_URL` | Browser Supabase client |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Browser Supabase client; this key is public |
| `SUPABASE_URL` | Server-side Supabase client |
| `SUPABASE_SECRET_KEY` | Server-side database, auth verification, and storage operations |
| `SUPABASE_ADMIN_USER_ID` | Allows only this Supabase Auth user to use admin API routes |

The database is Supabase Postgres and is accessed through Supabase's API; a
separate `DATABASE_URL` is not used by this project.

## Local development

Use the Vercel CLI so the Vite frontend and `/api` Functions run together:

```sh
npm install
npx vercel dev
```

`npm run dev` starts Vite only; it does not serve the API Functions.

## Deploy to Vercel

1. Import the repository in Vercel with the project root as the Root Directory.
2. Select the Vite framework preset, `npm run build` as the build command, and
   `dist` as the output directory. Use Node.js 22.x.
3. Add all five variables above in Vercel Project Settings → Environment
   Variables. Add them to Preview and Production as appropriate. Only the two
   `VITE_` variables belong in the browser bundle; never expose
   `SUPABASE_SECRET_KEY`.
4. Deploy a Preview and verify the storefront catalog, a test order, admin
   sign-in, product image upload, video upload, and order status updates.
5. Add the final domain to Supabase's allowed URL configuration if needed,
   then deploy Production and verify it again.

Uploads are public because the storefront displays them to customers. Orders
are saved but this app does not process payments.
