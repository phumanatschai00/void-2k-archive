# VOID // 2K ARCHIVE

[Open the live demo](https://phumanatschai00.github.io/void-2k-archive/)

A fictional apparel showroom and point-of-sale demo built with React, TypeScript, Three.js, GSAP and Vite. The site uses relative paths so it can be hosted from a GitHub Pages project URL or a nested folder.

Explore the lookbook and use Quick shop to select a size. Choose a demo member to try the bag, apply VOID10 and confirm a simulated payment. To try the console, sign out, choose Archive Admin in the Member menu, then open Admin POS.

## Demo scope

Profiles, inventory changes, receipts and campaigns stay in the browser. Everyone starts with their own sample store. No authentication service, live orders or payment processing is connected. Use fictional information only.

## Build

Use Node 24. Run `npm ci`, then `npm run dev` for development. Run `npm run build` to regenerate the static site in `docs/`. GitHub Pages publishes the root of the **gh-pages** branch. Updates on **main** alone do not change the live demo.

After building, commit the updated source and `docs/` on **main**. From a clean working tree, the following commands publish the committed build without rewriting history.

```sh
git push origin main
git fetch origin gh-pages
release=$(git commit-tree HEAD:docs -p origin/gh-pages -m "Publish $(git rev-parse --short HEAD)")
git push origin "$release:refs/heads/gh-pages"
```

## Test

Run `npm test` to check types. After building, run `npm start`, then set TEST_URL to the local URL and run `node tests/pages.mjs` to test the storefront and admin interface. The test uses a separate Chromium context with sample data. Set CHROMIUM to the path of the installed browser.
