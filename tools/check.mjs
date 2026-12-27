// Run before you push: npm run check
// It looks for missing files, files that are too big for GitHub, and things that still need you.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const root = decodeURIComponent(new URL('../docs/', import.meta.url).pathname).replace(/^\/([A-Z]:)/, '$1');
const files = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(d, e.name)) : [join(d, e.name)]));
const all = files(root),
  text = all.filter((f) => /\.(html|css|js)$/.test(f)).map((f) => readFileSync(f, 'utf8')).join('\n');
let bad = 0;
const say = (ok, t) => {
  console.log(ok ? '  ok    ' : '  LOOK  ', t);
  if (!ok) bad++;
};

const used = new Set([...text.matchAll(/assets\/[\w./-]+\.\w+/g)].map((m) => m[0]));
const gone = [...used].filter((f) => !existsSync(join(root, f)) && !f.includes('Saad-Bachaoui-resume'));
say(!gone.length, gone.length ? 'missing files: ' + gone.join(', ') : used.size + ' linked files are all there');

const big = all.filter((f) => statSync(f).size > 50 * 2 ** 20);
say(!big.length, big.length ? 'too big for GitHub: ' + big.join(', ') : 'no file is over 50 MB');
console.log('        total', (all.reduce((n, f) => n + statSync(f).size, 0) / 2 ** 20).toFixed(0), 'MB');

const app = readFileSync(join(root, 'js/app.js'), 'utf8'),
  html = readFileSync(join(root, 'index.html'), 'utf8');
say(!/const RESUME = ''/.test(app), 'résumé: put the PDF in docs/assets/ and its path in RESUME, at the top of docs/js/app.js');
say(/og:image" content="https:/.test(html), 'share picture: write your full address in front of assets/icons/share.jpg in docs/index.html');
console.log(bad ? `\n  ${bad} thing(s) to look at\n` : '\n  Ready\n');
