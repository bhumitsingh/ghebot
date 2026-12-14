#!/usr/bin/env node
// Turns docs/guide/*.md into static HTML pages for the ghebot website's Docs section.
// Usage: node scripts/build-site-docs.mjs <output folder>   (for example ../tracklore-site/docs)
// The pages need no JavaScript. Page order follows the links in docs/guide/README.md.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Marked } from 'marked';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const guide = path.join(root, 'docs', 'guide');
const out = process.argv[2] ? path.resolve(process.argv[2]) : null;
if (!out) {
  console.error('Usage: node scripts/build-site-docs.mjs <output folder>');
  process.exit(1);
}
const REPO = 'https://github.com/bhumitsingh/ghebot';

const escape = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** GitHub's heading anchors, so links written for GitHub work on the site too. */
const slug = (text) =>
  text
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .toLowerCase()
    .replace(/[^\p{L}\p{N} _-]/gu, '')
    .replace(/ /g, '-');
const pageName = (file) => (file === 'README.md' ? 'index' : file.replace(/\.md$/, ''));

/** A link from one guide page: other guide pages become .html; files elsewhere in the repo go to GitHub. */
function rewrite(href) {
  if (/^(https?:|mailto:|#)/.test(href)) return href;
  const [target, hash] = href.split('#');
  const resolved = path.normalize(path.join('docs/guide', target));
  if (resolved.startsWith('docs/guide/') && resolved.endsWith('.md') && !resolved.slice('docs/guide/'.length).includes('/')) {
    return `${pageName(path.basename(resolved))}.html${hash ? `#${hash}` : ''}`;
  }
  return `${REPO}/blob/main/${resolved}${hash ? `#${hash}` : ''}`;
}

function markdown() {
  const marked = new Marked();
  marked.use({
    renderer: {
      heading({ tokens, depth }) {
        const inner = this.parser.parseInline(tokens);
        const id = slug(inner);
        return `<h${depth} id="${id}"><a class="anchor" href="#${id}" aria-hidden="true">#</a>${inner}</h${depth}>\n`;
      },
      link({ href, title, tokens }) {
        const inner = this.parser.parseInline(tokens);
        const target = rewrite(href);
        const external = /^https?:/.test(target);
        return `<a href="${escape(target)}"${title ? ` title="${escape(title)}"` : ''}${external ? ' rel="noopener"' : ''}>${inner}</a>`;
      },
      html({ text }) {
        return escape(text);
      },
    },
  });
  return marked;
}

const files = readdirSync(guide).filter((file) => file.endsWith('.md'));
if (!files.includes('README.md')) throw new Error('docs/guide/README.md is missing.');
// Order: the index, then pages in the order the index links to them, then any others.
const linked = [...readFileSync(path.join(guide, 'README.md'), 'utf8').matchAll(/\]\(\.?\/?([a-z0-9-]+\.md)/gi)].map((m) => m[1]);
const order = ['README.md', ...new Set(linked.filter((file) => files.includes(file))), ...files.filter((file) => file !== 'README.md' && !linked.includes(file)).sort()];

const pages = order.map((file) => {
  const source = readFileSync(path.join(guide, file), 'utf8');
  const title = (source.match(/^#\s+(.+)$/m)?.[1] ?? pageName(file)).replace(/[`*_]/g, '');
  return { file, name: pageName(file), title, html: markdown().parse(source) };
});

const css = `
*{box-sizing:border-box}
body{margin:0;background:#07110C;color:#CFF5D8;font:16px/1.65 'Space Grotesk',system-ui,sans-serif}
a{color:#5CFF8A}a:hover{color:#CFF5D8}
.page{min-height:100vh;background-color:#07110C;background-image:linear-gradient(#0F2018 1px,transparent 1px),linear-gradient(90deg,#0F2018 1px,transparent 1px);background-size:32px 32px}
.strip{position:sticky;top:0;z-index:5;height:34px;display:flex;align-items:stretch;overflow-x:auto;background:rgba(5,12,8,.94);border-bottom:1px solid #1C3A2A;font:12px 'JetBrains Mono',monospace;white-space:nowrap}
.strip a{display:flex;align-items:center;padding:0 14px;color:#8FB8A0;text-decoration:none;border-right:1px solid #1C3A2A}
.strip a:hover{color:#CFF5D8;background:#0A1A12}
.strip a.on{background:#5CFF8A;color:#04140A}
.strip .fill{flex:1}
.layout{max-width:1200px;margin:0 auto;padding:40px 24px 80px;display:flex;flex-wrap:wrap;gap:40px;align-items:flex-start}
.toc{flex:1 1 220px;max-width:260px;position:sticky;top:58px;display:flex;flex-direction:column;gap:2px;font-size:14px}
.toc .label{font:11px 'JetBrains Mono',monospace;color:#8FB8A0;padding:0 10px 8px}
.toc a{display:block;padding:8px 10px;border:1px solid transparent;border-radius:8px;color:#CFF5D8;text-decoration:none}
.toc a:hover{background:#0A1A12}
.toc a.on{border-color:#5CFF8A;background:#0E2419}
article{flex:999 1 560px;min-width:0;max-width:780px}
.kicker{font:11px 'JetBrains Mono',monospace;color:#8FB8A0}
article h1{margin:6px 0 24px;font-size:clamp(36px,5vw,56px);font-weight:300;line-height:1.05;letter-spacing:-.03em;color:#5CFF8A}
article h2{margin:44px 0 12px;font-size:26px;font-weight:400;letter-spacing:-.01em;color:#5CFF8A}
article h3{margin:30px 0 8px;font-size:19px;font-weight:500}
article h4{margin:24px 0 6px;font-size:16px;font-weight:500}
.anchor{float:left;margin-left:-22px;width:22px;color:#4E7A62;text-decoration:none;opacity:0}
h1:hover .anchor,h2:hover .anchor,h3:hover .anchor,h4:hover .anchor{opacity:1}
article p,article li{color:#CFF5D8}
article ul,article ol{padding-left:22px}
article li+li{margin-top:4px}
article strong{font-weight:500;color:#E6FCEB}
code{font:13px 'JetBrains Mono',monospace;background:#0E2419;border:1px solid #1C3A2A;border-radius:4px;padding:1px 5px}
pre{margin:16px 0;padding:14px 16px;background:#050C08;border:1px solid #1C3A2A;border-radius:10px;overflow:auto}
pre code{background:none;border:0;padding:0;font-size:13px;line-height:1.6}
blockquote{margin:16px 0;padding:10px 16px;border:1px solid #2B5A40;border-radius:10px;background:#0A1A12}
blockquote p{margin:4px 0}
.table{overflow-x:auto;margin:16px 0;border:1px solid #2B5A40;border-radius:10px}
table{border-collapse:collapse;width:100%;font-size:14px}
th,td{padding:9px 12px;text-align:left;vertical-align:top;border-bottom:1px solid #1C3A2A}
th{font:12px 'JetBrains Mono',monospace;color:#8FB8A0;background:#050C08}
tr:last-child td{border-bottom:0}
hr{border:0;border-top:1px solid #1C3A2A;margin:32px 0}
.pager{display:flex;justify-content:space-between;gap:12px;margin-top:56px;padding-top:20px;border-top:1px solid #1C3A2A;font:12px 'JetBrains Mono',monospace}
.pager a{text-decoration:none}
footer{max-width:1200px;margin:0 auto;padding:24px;display:flex;flex-wrap:wrap;justify-content:space-between;gap:12px;font:12px 'JetBrains Mono',monospace;color:#8FB8A0}
@media (max-width:720px){.toc{position:static;max-width:none}.anchor{display:none}}
`;

mkdirSync(out, { recursive: true });
writeFileSync(path.join(out, 'docs.css'), css.trim() + '\n');

pages.forEach((page, index) => {
  const previous = pages[index - 1];
  const next = pages[index + 1];
  const toc = pages
    .map((item) => `<a href="${item.name}.html"${item === page ? ' class="on" aria-current="page"' : ''}>${escape(item.title)}</a>`)
    .join('\n');
  const body = page.html.replace(/<table>/g, '<div class="table"><table>').replace(/<\/table>/g, '</table></div>');
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(page.title)} · ghebot docs</title>
<meta name="description" content="ghebot documentation: ${escape(page.title)}">
<link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@300;400;500;700&amp;family=JetBrains+Mono:wght@400;500&amp;display=swap" rel="stylesheet">
<link rel="stylesheet" href="docs.css">
</head>
<body>
<div class="page">
<nav class="strip" aria-label="Site">
<a href="../">index.page</a>
<a href="index.html" class="on">docs.section</a>
<a href="../#get">get.section</a>
<span class="fill"></span>
<a href="${REPO}/releases/latest">download</a>
<a href="${REPO}">github</a>
</nav>
<div class="layout">
<nav class="toc" aria-label="Docs">
<span class="label">// docs</span>
${toc}
</nav>
<article>
<span class="kicker">docs · ${String(index).padStart(3, '0')}</span>
${body}
<nav class="pager" aria-label="Pages">
${previous ? `<a href="${previous.name}.html">← ${escape(previous.title)}</a>` : '<span></span>'}
${next ? `<a href="${next.name}.html">${escape(next.title)} →</a>` : '<span></span>'}
</nav>
</article>
</div>
<footer><span>ghebot docs</span><span>generated from docs/guide in the ghebot repo</span></footer>
</div>
</body>
</html>
`;
  writeFileSync(path.join(out, `${page.name}.html`), html);
});

console.log(`Wrote ${pages.length} pages and docs.css to ${out}`);
