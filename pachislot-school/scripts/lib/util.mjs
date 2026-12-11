// 共通ユーティリティ（外部ライブラリなし）
import fs from 'node:fs';
import path from 'node:path';

export function readCsv(file) {
  const text = fs.readFileSync(file, 'utf8').replace(/^﻿/, '');
  return parseCsv(text);
}

// RFC4180準拠の簡易CSVパーサ（ダブルクォート・改行入りセル対応）
export function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; } else q = false;
      } else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  const nonEmpty = rows.filter(r => r.some(v => v.trim() !== ''));
  const [head, ...body] = nonEmpty;
  return body.map(r => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? '').trim()])));
}

export function toCsv(rows, columns) {
  const esc = v => {
    const s = v == null ? '' : String(v);
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  return [columns.join(','), ...rows.map(r => columns.map(c => esc(r[c])).join(','))].join('\n') + '\n';
}

export const esc = s => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export function writeFile(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

export function fmtDate(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${y}年${Number(m)}月${Number(d)}日`;
}

export function fmtDateDot(iso) {
  if (!iso) return '';
  const w = '日月火水木金土'[new Date(iso + 'T12:00:00Z').getUTCDay()];
  return `${iso.replace(/-/g, '.')}(${w})`;
}

// 記事ファイル：先頭の ```json ... ``` ではなく、`---` で囲んだJSONをフロントマターとする
export function readArticle(file) {
  const raw = fs.readFileSync(file, 'utf8');
  const m = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) throw new Error(`front matter missing: ${file}`);
  let meta;
  try { meta = JSON.parse(m[1]); } catch (e) { throw new Error(`front matter JSON error in ${file}: ${e.message}`); }
  return { meta, body: m[2] };
}

// ---- 最小限のMarkdownレンダラ ----
// 対応：見出し(##〜####)、段落、箇条書き(-)、番号付き(1.)、表(|)、引用(>)、
//       太字、リンク、インラインコード、:::box〜::: の囲み、```のコード
export function md(src, { linkFn = u => u, idPrefix = 'h' } = {}) {
  const lines = src.replace(/\r/g, '').split('\n');
  const out = [];
  const toc = [];
  let i = 0, hc = 0;
  const inline = s => esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, u) => {
      const href = /^https?:/.test(u) ? u : linkFn(u);
      const ext = /^https?:/.test(u) ? ' rel="nofollow noopener" target="_blank"' : '';
      return `<a href="${href}"${ext}>${t}</a>`;
    });
  while (i < lines.length) {
    const l = lines[i];
    if (!l.trim()) { i++; continue; }
    let m;
    if ((m = l.match(/^(#{2,4})\s+(.*)$/))) {
      const lv = m[1].length; const id = `${idPrefix}${++hc}`;
      if (lv <= 3) toc.push({ lv, id, text: m[2] });
      out.push(`<h${lv} id="${id}">${inline(m[2])}</h${lv}>`); i++; continue;
    }
    if (l.startsWith('```')) {
      const buf = []; i++;
      while (i < lines.length && !lines[i].startsWith('```')) buf.push(lines[i++]);
      i++; out.push(`<pre><code>${esc(buf.join('\n'))}</code></pre>`); continue;
    }
    if ((m = l.match(/^:::(\w+)\s*(.*)$/))) {
      const buf = []; i++;
      while (i < lines.length && lines[i].trim() !== ':::') buf.push(lines[i++]);
      i++;
      const inner = md(buf.join('\n'), { linkFn, idPrefix: idPrefix + 'b' + hc + '_' }).html;
      const title = m[2] ? `<p class="box-title">${inline(m[2])}</p>` : '';
      out.push(`<div class="box box-${m[1]}">${title}${inner}</div>`); continue;
    }
    if (l.startsWith('|')) {
      const buf = [];
      while (i < lines.length && lines[i].startsWith('|')) buf.push(lines[i++]);
      const cells = r => r.replace(/^\||\|$/g, '').split('|').map(c => c.trim());
      const head = cells(buf[0]);
      const aligns = cells(buf[1]).map(c => c.endsWith(':') ? (c.startsWith(':') ? 'c' : 'r') : '');
      const body = buf.slice(2).map(cells);
      const th = head.map((h, k) => `<th${aligns[k] ? ` class="${aligns[k]}"` : ''}>${inline(h)}</th>`).join('');
      const tb = body.map(r => '<tr>' + r.map((c, k) => `<td${aligns[k] ? ` class="${aligns[k]}"` : ''}>${inline(c)}</td>`).join('') + '</tr>').join('');
      out.push(`<div class="tbl-wrap"><table class="tbl"><thead><tr>${th}</tr></thead><tbody>${tb}</tbody></table></div>`);
      continue;
    }
    if (/^>\s?/.test(l)) {
      const buf = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, ''));
      out.push(`<blockquote>${inline(buf.join(' '))}</blockquote>`); continue;
    }
    if (/^-\s+/.test(l)) {
      const buf = [];
      while (i < lines.length && /^-\s+/.test(lines[i])) buf.push(lines[i++].replace(/^-\s+/, ''));
      out.push('<ul>' + buf.map(b => `<li>${inline(b)}</li>`).join('') + '</ul>'); continue;
    }
    if (/^\d+\.\s+/.test(l)) {
      const buf = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i])) buf.push(lines[i++].replace(/^\d+\.\s+/, ''));
      out.push('<ol>' + buf.map(b => `<li>${inline(b)}</li>`).join('') + '</ol>'); continue;
    }
    const buf = [];
    while (i < lines.length && lines[i].trim() && !/^(#{2,4}\s|```|:::|\||>|-\s|\d+\.\s)/.test(lines[i])) buf.push(lines[i++]);
    out.push(`<p>${inline(buf.join(''))}</p>`);
  }
  return { html: out.join('\n'), toc };
}

// 文字列からプレーンテキスト（description生成用）
export const plain = s => String(s).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

export const num = v => {
  if (v == null || v === '' || v === '未確認' || v === '非搭載' || v === '非公表') return null;
  const n = Number(String(v).replace('%', ''));
  return Number.isFinite(n) ? n : null;
};
