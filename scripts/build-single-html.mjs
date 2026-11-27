import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const docsDir = path.join(rootDir, 'docs');
const publicDir = path.join(rootDir, 'public');

const distHtmlPath = path.join(distDir, 'index.html');
if (!fs.existsSync(distHtmlPath)) {
  console.error('Error: dist/index.html not found. Run "vite build" first.');
  process.exit(1);
}

let html = fs.readFileSync(distHtmlPath, 'utf8');

// Inline CSS files referenced by Vite (supports both /assets/... and ./assets/...)
html = html.replace(
  /<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*>/gi,
  (match, href) => {
    const cleanHref = href.replace(/^\.?\//, '');
    const cssPath = path.join(distDir, cleanHref);
    if (!fs.existsSync(cssPath)) return match;
    const cssContent = fs.readFileSync(cssPath, 'utf8').replace(/<\/style/gi, '<\\/style');
    return `<style>\n${cssContent}\n</style>`;
  }
);

// Extract and inline JS module scripts right before </body>
const inlinedScripts = [];
html = html.replace(
  /<script\b[^>]*type=["']module["'][^>]*src=["']([^"']+)["'][^>]*><\/script>\s*/gi,
  (match, src) => {
    const cleanSrc = src.replace(/^\.?\//, '');
    const jsPath = path.join(distDir, cleanSrc);
    if (!fs.existsSync(jsPath)) return match;
    const jsContent = fs.readFileSync(jsPath, 'utf8').replace(/<\/script/gi, '<\\/script');
    inlinedScripts.push(`<script type="module">\n${jsContent}\n</script>`);
    return '';
  }
);

if (inlinedScripts.length > 0) {
  html = html.replace('</body>', () => `${inlinedScripts.join('\n')}\n  </body>`);
}

fs.mkdirSync(docsDir, { recursive: true });
fs.mkdirSync(publicDir, { recursive: true });

const docsHtmlPath = path.join(docsDir, 'index.html');
const noJekyllPath = path.join(docsDir, '.nojekyll');
const publicHtmlPath = path.join(publicDir, 'HealthRiderCenter-Standalone.html');

fs.writeFileSync(docsHtmlPath, html, 'utf8');
fs.writeFileSync(noJekyllPath, '', 'utf8');
fs.writeFileSync(publicHtmlPath, html, 'utf8');

const sizeKb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
console.log(`Generated GitHub Pages single-file HTML (${sizeKb} KB):`);
console.log(` - docs/index.html`);
console.log(` - docs/.nojekyll`);
console.log(` - public/HealthRiderCenter-Standalone.html`);
