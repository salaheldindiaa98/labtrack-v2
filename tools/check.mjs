// Quick safety check: builds, then confirms the built app.js is valid JavaScript.
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
execSync('node build.mjs', { stdio: 'inherit' });
try { new Function(readFileSync('dist/app.js', 'utf8')); console.log('OK: dist/app.js parses.'); }
catch (e) { console.error('FAIL: dist/app.js has a syntax error:', e.message); process.exit(1); }
