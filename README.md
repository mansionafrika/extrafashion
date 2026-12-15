# Extra Fashion

## Stack

- React and Vite serve the storefront from `dist/`.
- Vercel Functions in `api/[...path].ts` implement the `/api` endpoints.
- Supabase Auth signs in the administrator.
- Supabase Postgres stores products, videos, and orders.
- Supabase Storage stores product images and shop videos.

## Configure Supabase

1. Open the Supabase project at
   `https://supabase.com/dashboard/project/juudaarhtetylyfawfmz`, go to
   **SQL Editor → New query**, paste the contents of [`db/schema.sql`](./db/schema.sql),
   and run it. It creates the tables and public `product-media` bucket, enables
   row-level security, and seeds the starter products. Re-running it does not
   overwrite existing products.
2. In Supabase **Authentication → Users**, select **Add user** and create the
   shop owner's account with the owner's email and a strong password. Confirm
   the account if Supabase offers that option. Open the new user and copy its
   **User UID**. Turn off public sign-ups in **Authentication → Settings** so
   customers cannot create accounts. The app permits admin API access only to
   the UID configured in `SUPABASE_ADMIN_USER_ID`.
3. In **Project Settings → API Keys**, copy the project URL and publishable key.
   Create or copy a Supabase secret key for server use. Keep it server-side;
   never add the secret key to a `VITE_` variable or commit it to Git.
4. Copy `.env.example` to `.env.local` for local work and replace the example
   publishable key with the real Supabase value. Use the same project URL for
   `VITE_SUPABASE_URL` and `SUPABASE_URL`; put the User UID from step 2 in
   `SUPABASE_ADMIN_USER_ID`. Never commit `.env.local`.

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

1. Import `https://github.com/ramonatrix/source` in Vercel with the project
   root as the Root Directory, if this repository is the intended production
   storefront.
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
