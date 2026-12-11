// 公開用マスタ（Googleスプレッドシート「ウェブに公開」したCSV）を data/masters に取り込む。
// 非公開台帳は直接読まない。公開用マスタは Apps Script（automation/apps-script）が
// ホワイトリスト列だけをコピーして作る。URLは環境変数で渡す（未設定なら何もしない）。
//   SHEET_CSV_SLOT_PAYOUT  … slot_payout.csv に対応する公開CSVのURL
//   SHEET_CSV_STORE_COUNTS … store_counts_by_pref.csv に対応する公開CSVのURL
import fs from 'node:fs';
import path from 'node:path';
import { parseCsv, toCsv } from './lib/util.mjs';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const MAP = [
  ['SHEET_CSV_SLOT_PAYOUT', 'data/masters/slot_payout.csv', ['id', 'name', 'maker', 'category', 'game_type', 'model_no', 's1', 's2', 's3', 's4', 's5', 's6', 'source_url', 'verify_note', 'confidence', 'checked_date', 'public_note']],
  ['SHEET_CSV_STORE_COUNTS', 'data/masters/store_counts_by_pref.csv', ['pref_code', 'pref', 'region', 'portal_a_listed', 'portal_b_listed', 'checked_date']],
];
let changed = 0;
for (const [env, file, cols] of MAP) {
  const url = process.env[env];
  if (!url) { console.log(`sync: ${env} 未設定のためスキップ（${file} はリポジトリの値を使用）`); continue; }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${env}: HTTP ${res.status}`);
  const rows = parseCsv(await res.text());
  if (!rows.length) throw new Error(`${env}: 0行（空データでは上書きしない）`);
  const missing = cols.filter(c => !(c in rows[0]));
  if (missing.length) throw new Error(`${env}: 列が不足 ${missing.join(',')}`);
  // ホワイトリスト列のみ保存（想定外の列は捨てる＝非公開列の混入防止）
  const out = toCsv(rows.map(r => Object.fromEntries(cols.map(c => [c, (r[c] ?? '').trim()]))), cols);
  const p = path.join(ROOT, file);
  if (fs.existsSync(p) && fs.readFileSync(p, 'utf8') === out) { console.log(`sync: ${file} 変更なし`); continue; }
  fs.writeFileSync(p, out); changed++; console.log(`sync: ${file} を更新（${rows.length}行）`);
}
console.log(`sync: ${changed} files updated`);
