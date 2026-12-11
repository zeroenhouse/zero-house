// dist内の内部リンク・アセット参照がすべて存在するか検査する
import fs from 'node:fs';
import path from 'node:path';
const DIST = path.resolve(process.argv[2] || 'dist');
const files = [];
(function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); fs.statSync(p).isDirectory() ? walk(p) : files.push(p); } })(DIST);
const html = files.filter(f => f.endsWith('.html'));
let bad = 0, n = 0;
for (const f of html) {
  const s = fs.readFileSync(f, 'utf8');
  for (const m of s.matchAll(/(?:href|src|data-json|data-index)="([^"]+)"/g)) {
    let u = m[1];
    if (/^(https?:|mailto:|tel:|#|data:|javascript:)/.test(u)) continue;
    u = u.split('#')[0].split('?')[0]; if (!u) continue;
    n++;
    const base = path.basename(f) === '404.html' && u.startsWith('/') ? DIST : path.dirname(f);
    let t = u.startsWith('/') ? path.join(DIST, u) : path.resolve(base, u);
    if (fs.existsSync(t) && fs.statSync(t).isDirectory()) t = path.join(t, 'index.html');
    if (!fs.existsSync(t)) { bad++; console.error(`BROKEN ${path.relative(DIST, f)} -> ${m[1]}`); }
  }
}
console.log(`check-links: ${html.length} pages, ${n} links, ${bad} broken`);
process.exit(bad ? 1 : 0);
