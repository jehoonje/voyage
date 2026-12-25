import { defineConfig } from 'vite';

// The page is to be dark, with its rings, from the first paint (index.html #boot): so the built stylesheet stays where the page
// has it, after them in the body, and not in the head where a browser waits for it with nothing drawn (in some apps' own
// browsers that is a white page); and fonts stay files of their own, each fetched only once a letter of it is wanted.
const sheetAfterBoot = {
  name: 'sheet-after-boot', enforce: 'post',
  transformIndexHtml: { order: 'post', handler(html) {
    const m = html.match(/\s*<link rel="stylesheet"[^>]*href="[^"]*\/assets\/[^"]*\.css"[^>]*>/); if (!m) return html;
    const at = '<!-- the stylesheet -->'; return html.replace(m[0], '').replace(at, m[0].trim());
  } },
};
export default defineConfig({ plugins: [sheetAfterBoot], build: { assetsInlineLimit: (file) => (/\.woff2?$/.test(file) ? false : undefined) } });
