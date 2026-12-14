# Extra Fashion

## Stack

- React and Vite serve the storefront from `dist/`.
- Vercel Functions in `api/[...path].ts` implement the `/api` endpoints.
- Neon Postgres stores products, videos, and orders.
- Clerk authenticates administrators. Only the Clerk user ID in
  `CLERK_ADMIN_USER_ID` can use admin API routes.
- Vercel Blob stores product images and shop videos.

## Configure services

1. Create a Neon Postgres database and run [`db/schema.sql`](./db/schema.sql)
   once in the Neon SQL Editor. This creates the tables and seeds the starter
   product catalogue. Re-running it does not overwrite existing products.
2. Create a Clerk application. Use its publishable key and secret key, and
   create or invite the shop administrator. Copy that administrator's Clerk
   user ID for `CLERK_ADMIN_USER_ID`. Restrict sign-up in Clerk so customers
   cannot create accounts for the admin dashboard.
3. Create a Vercel Blob store and get its read/write token.
4. Copy `.env.example` to `.env.local` for local work and replace every example
   value with the real service values. Never commit `.env.local`.

Required variables:

| Variable | Used by |
| --- | --- |
| `VITE_CLERK_PUBLISHABLE_KEY` | Browser Clerk provider; this publishable key is exposed in the frontend bundle |
| `CLERK_SECRET_KEY` | Server-side Clerk token verification |
| `CLERK_ADMIN_USER_ID` | Server-side admin authorization |
| `DATABASE_URL` | Neon serverless Postgres connection |
| `BLOB_READ_WRITE_TOKEN` | Server-side Vercel Blob uploads |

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
   Variables. Add them to Preview and Production as appropriate. The Clerk
   publishable key is the only one intended for the browser; keep the other
   values server-side.
4. Deploy a Preview and verify the storefront catalog, a test order, admin
   sign-in, product image upload, video upload, and order status updates.
5. Add the final domain to Clerk's allowed origins/redirect URLs, then deploy
   Production and verify it again.

Uploads are public Blob URLs because the storefront displays them to customers.
Orders are saved but this app does not process payments.
