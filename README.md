# VOID // 2K ARCHIVE

[Connected storefront on Vercel](https://void-2k-archive.vercel.app/) · [Standalone demo on GitHub Pages](https://phumanatschai00.github.io/void-2k-archive/)

A fictional clothing showroom and POS built with React, TypeScript, Three.js, GSAP and Vite. Both editions simulate payments. They do not move funds, collect card credentials or arrange shipping.

## Try the store

On GitHub Pages, open Quick shop, select a size, then choose Archive Member to add it to your bag. Apply VOID10 and verify a sample payment. In another tab, sign in as Archive Admin and open Admin POS to check stock or review the receipt. The catalog, bags and receipts persist in this browser. Each tab keeps its own active demo account. Use fictional information.

Vercel uses verified Supabase accounts and a shared catalog. Select Register, confirm your email, then sign in. A verified, preauthorized owner sees Admin POS in the account drawer. In-store tender is restricted to cashiers. The local profiles from GitHub Pages never grant access to the connected store.

## Supabase deployment

1. Apply the versioned SQL in supabase/migrations to a fresh project. It creates private inventory, owner, membership and receipt tables, plus a public read-only revision counter for Realtime.
2. Deploy the store function from supabase/functions/store, including its Deno imports, src/domain.ts and src/transactions.ts. The deployed function permits public catalog reads and validates the bearer token with Supabase Auth on authenticated requests. Use the function's built-in server credentials only inside the function. Never include a service key in the client.
3. Add initial authorized owner addresses only in the private archive.owners table, lowercase, before registration. First sign-in after email verification links a profile to the Auth user ID. Subsequent authorization uses the database role and account status. Changes in the member editor affect CRM contact details. Manage login email changes in Auth.
4. Configure the Auth Site URL and allowed redirects for the Vercel origin. Set up custom SMTP before accepting public email registrations. Supabase default mail delivery is limited to team members. Verify signup, password reset and both owner accounts after setting up email.
5. Supply the two public variables listed in .env.example to the Vercel project. Build with npm run build and publish docs. This repository supports a direct Vercel upload. Git pushes will only trigger Vercel builds after the GitHub integration has access to this repository.

The Edge Function determines the caller, filters the response, recalculates discounts and enforces stock limits. Each sale uses one revision-checked Postgres transaction to decrement inventory, clear the bag and append a receipt. Conflicting requests are retried against the new state. An outdated price, stock shortfall or suspended member prevents checkout. The shared environment remains a concept store. Connect a payment provider with server-side verification before real sales.

## Local development and tests

Use Node 24 and npm ci. Run npm run dev. Use a local .env.cloud.local file with the two public Supabase values and npm run dev -- --mode cloud to work against a configured project. Without those variables the site runs in standalone mode.

- npm test checks TypeScript and the pricing, access, stock and payment rules.
- npm run build followed by npm start serves the static demo. Run npm run test:pages against http://localhost:4173/ or set TEST_URL to the GitHub Pages URL.
- TEST_URL=https://void-2k-archive.vercel.app/ npm run test:cloud checks the connected catalog and the guest sign-in gate without creating accounts or orders.

Set CHROMIUM to the installed Chromium executable if it differs from /usr/bin/chromium.

## Publish GitHub Pages

Build with both public variables unset, verify the demo, then commit source and docs on main. GitHub Pages serves the root of gh-pages. Publish the committed static tree without rewriting history.

```sh
git push origin main
git fetch origin gh-pages
release=$(git commit-tree HEAD:docs -p origin/gh-pages -m "Publish $(git rev-parse --short HEAD)")
git push origin "$release:refs/heads/gh-pages"
```
