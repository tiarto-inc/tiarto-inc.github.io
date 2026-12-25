# tiarto.com (GitHub Pages)
Temporary home page: one full-screen abstract picture (black + magenta) and the contact address. No build step, no dependencies.

## Files
- `index.html`: page, meta tags, contact link
- `styles.css`: full-screen layout and the link
- `hero.js`: the live picture (WebGL2), an interference field of phased sources focused into one beam
- `assets/hero*.webp`: the same picture as still images, shown without JavaScript or WebGL2 (one per screen shape)
- `assets/og.jpg`: link preview image, 1200x630
- `assets/favicon.svg`
- `assets/logo.svg`: not used by this page, kept for the full site

The previous landing page is in the git history.

## Change the picture
- Composition per screen shape: the `LAYOUT` table in `hero.js`
- If the picture changes, make new `assets/hero*.webp` and `assets/og.jpg` from screenshots of the page without the link
- Contact address: `index.html`

## Preview
`python3 -m http.server 8000`, then open http://localhost:8000

## Deploy
GitHub Pages serves the root of `main`, so a merge to `main` is live at once. See `CONTRIBUTING.md`.

## Custom domain (Namecheap)
Add these DNS records in Namecheap → **Advanced DNS**:
- A @ 185.199.108.153
- A @ 185.199.109.153
- A @ 185.199.110.153
- A @ 185.199.111.153
- CNAME www tiarto.github.io

Then set **Custom Domain** in GitHub Pages to `tiarto.com` and enforce HTTPS.
