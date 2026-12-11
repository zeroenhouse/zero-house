// 公開物に非公開語（支援先法人名・店舗名・内部用語など）が含まれていないか検査する。
// 語リストは公開リポジトリに置かない：data/private_blocklist.txt（.gitignore対象）
// または環境変数 PRIVATE_BLOCKLIST（改行またはカンマ区切り。CIではSecretから渡す）。
import fs from 'node:fs';
import path from 'node:path';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const targets = process.argv.slice(2).length ? process.argv.slice(2) : ['dist', 'data', 'research'];
let terms = [];
const local = path.join(ROOT, 'data/private_blocklist.txt');
if (fs.existsSync(local)) terms.push(...fs.readFileSync(local, 'utf8').split(/\r?\n/));
if (process.env.PRIVATE_BLOCKLIST) terms.push(...process.env.PRIVATE_BLOCKLIST.split(/[\n,]/));
terms = [...new Set(terms.map(t => t.trim()).filter(t => t && !t.startsWith('#')))];
// 構造的に公開してはいけないパターン（語リストがなくても常に検査）
const patterns = [
  [/[\w.+-]+@(?!example\.)[\w-]+\.[\w.]+/g, 'メールアドレス'],
  [/0\d{1,4}-\d{1,4}-\d{3,4}/g, '電話番号らしき文字列'],
  [/店舗確認メモ|導入データ元|社外秘|部外秘|confidential/gi, '内部用語'],
];
if (!terms.length) console.warn('privacy-guard: 語リストが未設定です（data/private_blocklist.txt または PRIVATE_BLOCKLIST）。構造パターンのみ検査します。');
const skip = new Set(['private_blocklist.txt']);
const exts = /\.(html|json|csv|md|txt|xml|js|css)$/;
let hits = 0, scanned = 0;
function walk(p) {
  if (!fs.existsSync(p)) return;
  const st = fs.statSync(p);
  if (st.isDirectory()) { for (const f of fs.readdirSync(p)) walk(path.join(p, f)); return; }
  if (!exts.test(p) || skip.has(path.basename(p))) return;
  scanned++;
  const s = fs.readFileSync(p, 'utf8');
  for (const t of terms) if (s.includes(t)) { hits++; console.error(`HIT ${path.relative(ROOT, p)}: 登録語（${t.length}文字）`); }
  for (const [re, label] of patterns) for (const m of s.matchAll(re)) {
    if (label === 'メールアドレス' && /@(context|type|id|graph)\b/.test(m[0])) continue;
    hits++; console.error(`HIT ${path.relative(ROOT, p)}: ${label} "${m[0].slice(0, 40)}"`);
  }
}
for (const t of targets) walk(path.resolve(ROOT, t));
console.log(`privacy-guard: ${scanned} files, ${terms.length} terms, ${hits} hits`);
process.exit(hits ? 1 : 0);
