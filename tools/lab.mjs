#!/usr/bin/env node
// Build the password-protected internal pages at /lab/.
//
// The pages are written in Markdown under private/lab/pages/ (git-ignored; never commit
// them, this repository is public). One file per page and language:
//
//   private/lab/pages/02-year-plan.ja.md   ->  page "year-plan", Japanese, position 02
//   private/lab/pages/02-year-plan.en.md   ->  the same page in English
// Add an optional .zh.md companion to offer Chinese on an individual page.
// A translated chapter with matching heading order can pin its existing links
// by ending each level 2–4 heading in {#stable-id}. IDs are local to the page.
//
// The first "# " line of a file is the page title. Link to another page with
// [text](#/slug), e.g. [論文投稿プロセス](#/paper-workflow).
//
// Usage (Node 18+, no dependencies):
//   node tools/lab.mjs preview    # write private/lab/preview.html (open it by double-click)
//   node tools/lab.mjs encrypt    # build and encrypt to lab/content.enc.json (then commit that file)
//   node tools/lab.mjs restore    # recreate private/lab/pages/ from lab/content.enc.json
//   add --force to restore to overwrite existing pages
//
// encrypt and restore ask for the lab password (input hidden), or read it from the
// LAB_PASSWORD environment variable. It is a different password from the /phd/ one.
// Encryption is done by tools/funding.mjs: PBKDF2-SHA256 (600,000 iterations) -> AES-256-GCM.

import { readFile, writeFile, readdir, mkdir, access, unlink } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'private', 'lab', 'pages');
const BUNDLE = join(ROOT, 'private', 'lab', 'bundle.json');
const PREVIEW = join(ROOT, 'private', 'lab', 'preview.html');
const PAGE = join(ROOT, 'lab', 'index.html');
const ENC = join(ROOT, 'lab', 'content.enc.json');
const FUNDING = join(ROOT, 'tools', 'funding.mjs');
const LANGS = ['ja', 'en'];

// ── Markdown (the subset these pages use) ──────────────────────────────────────────
// Blocks: # to #### headings, paragraphs, - / 1. lists (nested by indentation, "- [ ]"
// task items), > notes, | tables |, ``` code ```, ---. Inline: **bold**, *italic*,
// `code`, [link](url). Raw HTML is shown as text.

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const CJK = /[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]/;

function inline(text) {
  const codes = [];
  let s = esc(text).replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, u) => {
    const external = /^https?:\/\//.test(u);
    return `<a href="${u}"${external ? ' target="_blank" rel="noopener"' : ''}>${t}</a>`;
  });
  s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(^|[^*\w])\*(?!\s)(.+?)\*(?!\w)/g, '$1<em>$2</em>');
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[i]}</code>`);
}

// Join wrapped source lines: no space between two CJK characters, one space otherwise.
function joinLines(lines) {
  return lines.reduce((acc, line) => {
    const l = line.trim();
    if (!acc) return l;
    return acc + (CJK.test(acc.slice(-1)) && CJK.test(l[0]) ? '' : ' ') + l;
  }, '');
}

const LIST_ITEM = /^(\s*)([-*]|\d+[.)])\s+(.*)$/;
const startsBlock = (l) => /^(#{1,4}\s|```|>|\||(-{3,}|\*{3,})\s*$)/.test(l) || LIST_ITEM.test(l);

function list(items, start, indent) {
  const ordered = /\d/.test(items[start].marker);
  const first = ordered ? parseInt(items[start].marker, 10) : 1;
  let html = ordered ? (first !== 1 ? `<ol start="${first}">` : '<ol>') : '<ul>';
  let i = start;
  while (i < items.length && items[i].indent === indent && /\d/.test(items[i].marker) === ordered) {
    let text = items[i].text;
    let cls = '';
    const task = text.match(/^\[( |x|X)\]\s+(.*)$/);
    if (task) { cls = ' class="task"'; text = task[2]; }
    let li = (task ? `<span class="box" aria-hidden="true">${task[1] === ' ' ? '☐' : '☑'}</span>` : '') + inline(text);
    i++;
    if (i < items.length && items[i].indent > indent) {
      const sub = list(items, i, items[i].indent);
      li += sub.html;
      i = sub.next;
    }
    html += `<li${cls}>${li}</li>`;
  }
  return { html: html + (ordered ? '</ol>' : '</ul>'), next: i };
}

function cells(row) {
  return row.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
}

function blocks(lines, ctx) {
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    let m;
    if ((m = line.match(/^```/))) {
      const code = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i])) code.push(lines[i++]);
      i++;
      out.push(`<pre><code>${esc(code.join('\n'))}</code></pre>`);
    } else if ((m = line.match(/^(#{1,4})\s+(.*?)\s*#*\s*$/))) {
      const level = m[1].length;
      const pin = level > 1 && m[2].match(/\s+\{#([a-z][a-z0-9-]*)\}$/);
      const text = pin ? m[2].slice(0, pin.index) : m[2];
      if (level === 1) {
        ctx.title = ctx.title || text;
        out.push(`<h1>${inline(text)}</h1>`);
      } else {
        const id = pin ? pin[1] : `${ctx.slug}-${ctx.ids.size + 1}`;
        if (ctx.ids.has(id)) throw new Error(`Duplicate heading ID ${id} in ${ctx.slug}`);
        ctx.ids.add(id);
        if (pin) ctx.pinned = true;
        if (level === 2) ctx.toc.push({ id, text: inline(text).replace(/<[^>]+>/g, '') });
        out.push(`<h${level} id="${id}">${inline(text)}</h${level}>`);
      }
      i++;
    } else if (/^(-{3,}|\*{3,})\s*$/.test(line)) {
      out.push('<hr />');
      i++;
    } else if (/^>/.test(line)) {
      const inner = [];
      while (i < lines.length && /^>/.test(lines[i])) inner.push(lines[i++].replace(/^>\s?/, ''));
      out.push(`<blockquote>${blocks(inner, ctx)}</blockquote>`);
    } else if (/^\|/.test(line) && i + 1 < lines.length && /^\|?\s*:?-{3,}/.test(lines[i + 1])) {
      const head = cells(line);
      i += 2;
      const rows = [];
      while (i < lines.length && /^\|/.test(lines[i])) rows.push(cells(lines[i++]));
      out.push('<div class="table-wrap"><table><thead><tr>' + head.map((c) => `<th>${inline(c)}</th>`).join('') +
        '</tr></thead><tbody>' + rows.map((r) => '<tr>' + head.map((_, k) => `<td>${inline(r[k] || '')}</td>`).join('') + '</tr>').join('') +
        '</tbody></table></div>');
    } else if (LIST_ITEM.test(line)) {
      const items = [];
      while (i < lines.length) {
        const l = lines[i];
        const im = l.match(LIST_ITEM);
        if (im) { items.push({ indent: im[1].length, marker: im[2], text: im[3] }); i++; continue; }
        if (l.trim() && /^\s{2,}/.test(l) && items.length) { items[items.length - 1].text = joinLines([items[items.length - 1].text, l]); i++; continue; }
        break;
      }
      const base = Math.min(...items.map((t) => t.indent));
      let k = 0;
      while (k < items.length) {
        const r = list(items, k, items[k].indent === base ? base : items[k].indent);
        out.push(r.html);
        k = r.next;
      }
    } else {
      const para = [];
      while (i < lines.length && lines[i].trim() && (!para.length || !startsBlock(lines[i]))) para.push(lines[i++]);
      out.push(`<p>${inline(joinLines(para))}</p>`);
    }
  }
  return out.join('\n');
}

export function markdown(src, slug) {
  const ctx = { slug, ids: new Set(), toc: [], title: '' };
  const html = blocks(src.replace(/\r\n?/g, '\n').split('\n'), ctx);
  return { html, toc: ctx.toc, title: ctx.title, anchors: ctx.pinned ? [...ctx.ids] : undefined };
}

// ── Bundle ──────────────────────────────────────────────────────────────────────────

async function build() {
  const files = (await readdir(SRC)).filter((f) => /^\d+-[a-z0-9-]+\.(ja|en|zh)\.md$/.test(f)).sort();
  if (!files.length) throw new Error(`No pages found in ${SRC}`);
  const pages = new Map();
  const src = {};
  for (const f of files) {
    const [, order, slug, lang] = f.match(/^(\d+)-([a-z0-9-]+)\.(ja|en|zh)\.md$/);
    const text = await readFile(join(SRC, f), 'utf8');
    src[f] = text;
    const { html, toc, title, anchors } = markdown(text, slug);
    if (!pages.has(slug)) pages.set(slug, { slug, order, title: {}, html: {}, toc: {} });
    const p = pages.get(slug);
    p.title[lang] = title || slug;
    p.html[lang] = html;
    p.toc[lang] = toc;
    if (anchors) (p.anchors ??= {})[lang] = anchors;
  }
  const d = new Date();
  const updated = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const list = [...pages.values()].sort((a, b) => a.order.localeCompare(b.order));
  for (const p of list) {
    if (p.anchors) {
      const lengths = Object.keys(p.html).map(l => p.anchors[l]?.length);
      if (lengths.includes(undefined) || new Set(lengths).size !== 1)
        throw new Error(`Check translated heading anchors in ${p.slug}`);
    }
    const missing = LANGS.filter((l) => !(l in p.html));
    if (missing.length === LANGS.length) throw new Error(`Page "${p.slug}" needs a Japanese or English version.`);
    if (missing.length) console.warn(`Note: page "${p.slug}" has no ${missing.join('/')} version; the other language is shown instead.`);
  }
  const bundle = { v: 1, updated, pages: list, src };
  await mkdir(dirname(BUNDLE), { recursive: true });
  await writeFile(BUNDLE, JSON.stringify(bundle), 'utf8');
  console.log(`Built ${list.length} pages (${files.length} files), updated ${updated}.`);
  return bundle;
}

function runFunding(args) {
  const env = { ...process.env };
  delete env.FUNDING_PASSWORD; // never fall back to the /phd/ password
  if (process.env.LAB_PASSWORD) env.FUNDING_PASSWORD = process.env.LAB_PASSWORD;
  const r = spawnSync(process.execPath, [FUNDING, ...args], { stdio: 'inherit', env });
  if (r.status !== 0) throw new Error('tools/funding.mjs failed (see the message above).');
}

async function preview() {
  const bundle = await build();
  let html = await readFile(PAGE, 'utf8');
  const data = JSON.stringify(bundle).replace(/</g, '\\u003c');
  html = html.replace(/(href|src)="\.\.\//g, '$1="../../')
    .replace('<!-- preview-bundle -->', `<script>window.LAB_PREVIEW_BUNDLE = ${data};</script>`);
  await writeFile(PREVIEW, html, 'utf8');
  console.log(`Preview: ${PREVIEW}`);
}

async function encrypt() {
  await build();
  runFunding(['encrypt', BUNDLE, '--to', ENC]);
  await unlink(BUNDLE).catch(() => {});
  console.log('Now commit lab/content.enc.json (only that file).');
}

async function restore(force) {
  runFunding(['decrypt', '--from', ENC, '--force']); // writes private/bundle.json
  const tmp = join(ROOT, 'private', 'bundle.json');
  const bundle = JSON.parse(await readFile(tmp, 'utf8'));
  await unlink(tmp).catch(() => {});
  await mkdir(SRC, { recursive: true });
  for (const [name, text] of Object.entries(bundle.src || {})) {
    const out = join(SRC, name);
    const exists = await access(out).then(() => true, () => false);
    if (exists && !force) { console.log(`Kept existing ${name} (use --force to overwrite).`); continue; }
    await writeFile(out, text, 'utf8');
    console.log(`Restored ${name}`);
  }
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === (await import('node:path')).resolve(process.argv[1]);
if (isMain) {
  const [cmd, ...rest] = process.argv.slice(2);
  try {
    if (cmd === 'preview') await preview();
    else if (cmd === 'encrypt') await encrypt();
    else if (cmd === 'restore') await restore(rest.includes('--force'));
    else if (cmd === 'build') await build();
    else {
      console.log('Usage: node tools/lab.mjs preview | encrypt | restore [--force]');
      process.exitCode = 1;
    }
  } catch (e) {
    console.error('Error:', e.message);
    process.exitCode = 1;
  }
}
