// LabTrack build script. No dependencies: only needs Node 18+.
// Run:  node build.mjs     Output goes to the "dist" folder.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync, cpSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const root = new URL('.', import.meta.url).pathname;
/* The new grading screens are the live app from 27 Dec 2026 (GRADING_V2 below).
   --preview still builds the same app into dist/preview, so the preview link that
   was shared while this was being built keeps working. */
const PREVIEW = process.argv.includes('--preview');
const GRADING_V2 = true;
const src = join(root, 'src'),
  out = join(root, PREVIEW ? 'dist/preview' : 'dist');
const read = p => readFileSync(p, 'utf8');
const list = (dir, ext) => readdirSync(dir).filter(f => f.endsWith(ext)).sort();

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'templates'), { recursive: true });

// 1. Join the feature files in number order. Order matters, so files are numbered.
const js = list(join(src, 'js'), '.js').map(f => read(join(src, 'js', f))).join('\n');
const css = list(join(src, 'css'), '.css').map(f => read(join(src, 'css', f))).join('\n');
const templates = list(join(src, 'templates'), '.js').map(f => [f, read(join(src, 'templates', f))]);

// 2. A short fingerprint of the content. It changes whenever anything changes,
//    which makes phones fetch the new version instead of an old saved one.
const hash = createHash('sha1').update(js).update(css).update(templates.map(t => t[1]).join('')).digest('hex').slice(0, 10);
const stamp = s => s.replaceAll('__BUILD__', hash).replaceAll('__GRADING_V2__', GRADING_V2 ? 'true' : 'false');

writeFileSync(join(out, 'app.js'), stamp(js));
writeFileSync(join(out, 'app.css'), css);
for (const [f, text] of templates) writeFileSync(join(out, 'templates', f), text);
writeFileSync(join(out, 'config.js'), read(join(src, 'config.js')));
writeFileSync(join(out, 'sw.js'), stamp(read(join(src, 'sw.js'))));
writeFileSync(join(out, 'index.html'), stamp(read(join(src, 'head.html')).replace('__BODY__', read(join(src, 'body.html')).trim())));
if (existsSync(join(root, 'public'))) cpSync(join(root, 'public'), out, { recursive: true });
// 3. The version the app can check without trusting a cached page: version.json is
//    fetched with cache: no-store by the update check in src/js/01-native-app.js.
const version = (js.match(/APP_VERSION='([^']+)'/) || [])[1] || '';
writeFileSync(join(out, 'version.json'), JSON.stringify({ version, build: hash }) + '\n');
if (!PREVIEW) writeFileSync(join(out, '.nojekyll'), '');

console.log(`Built LabTrack${PREVIEW ? ' (preview copy)' : ''}  build=${hash}  app.js=${(js.length / 1024).toFixed(0)} KB (templates load later)  css=${(css.length / 1024).toFixed(0)} KB`);
