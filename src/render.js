import MarkdownIt from 'markdown-it'
import footnote from 'markdown-it-footnote'
import mark from 'markdown-it-mark'
import tasks from 'markdown-it-task-lists'
import texmath from 'markdown-it-texmath'
import katex from 'katex'
import hljs from 'highlight.js/lib/common'
import purify from 'dompurify'
export const md = new MarkdownIt({ html: false, linkify: true, breaks: false, typographer: false })
  .use(footnote)
  .use(mark)
  .use(tasks)
  .use(texmath, {
    engine: katex,
    delimiters: ['dollars', 'brackets'],
    katexOptions: {
      trust: false,
      throwOnError: false,
      maxSize: 60,
      maxExpand: 700,
      output: 'html',
    },
  })
export const escape = md.utils.escapeHtml
let serial = 0
const origin = () => window.inkAsset || 0
md.renderer.rules.image = (ts, i, opt, env, self) => {
  const t = ts[i],
    src = t.attrGet('src') || '',
    alt = self.renderInlineAsText(t.children || [], opt, env)
  if (/^(?:[a-z][a-z0-9+.-]*:|\/)/i.test(src))
    return (
      '<span class="imgalt" title="' + escape(src) + '">▧ ' + escape(alt || '外部图片') + '</span>'
    )
  let path = src.split(/[?#]/)[0]
  try {
    path = decodeURIComponent(path)
  } catch {}
  return (
    '<img src="ink-image://asset/' +
    origin() +
    '?src=' +
    encodeURIComponent(path) +
    '" alt="' +
    escape(alt) +
    '">'
  )
}
md.renderer.rules.fence = (ts, i) => {
  let { info, content, map } = ts[i],
    lang = info.trim().split(/\s/)[0].toLowerCase(),
    at = ' data-line="' + (map?.[0] || 0) + '"'
  if (lang === 'mermaid' && content.length < 60000)
    return '<div class="diagram"' + at + '><pre>' + escape(content) + '</pre></div>'
  let code =
    lang && content.length < 150000 && hljs.getLanguage(lang)
      ? hljs.highlight(content, { language: lang, ignoreIllegals: true }).value
      : escape(content)
  return (
    '<div class="fenced"' +
    at +
    '><span>' +
    escape(lang) +
    '</span><button class="copycode" data-act="copycode">复制</button><pre><code>' +
    code +
    '</code></pre></div>'
  )
}
const slug = (s) =>
  s
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_\- ]/gu, '')
    .replace(/\s/g, '-')
function parse(source) {
  const env = {},
    tokens = md.parse(source, env),
    outline = [],
    ids = new Set()
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]
    if (t.map && t.nesting === 1) t.attrSet('data-line', String(t.map[0]))
    if (t.type === 'heading_open') {
      const label =
        tokens[i + 1].children
          .filter((x) => ['text', 'code_inline', 'math_inline', 'image'].includes(x.type))
          .map((x) => x.content)
          .join('') || tokens[i + 1].content
      const base = slug(label) || '标题'
      let id = base,
        n = 1
      while (ids.has(id)) id = base + '-' + n++
      ids.add(id)
      t.attrSet('id', 'doc-' + id)
      outline.push({ name: label, line: t.map[0], level: +t.tag[1], id })
    }
  }
  return { tokens, env, outline }
}
export function headings(text) {
  return parse(text).outline
}
export function render(text) {
  const { tokens, env, outline } = parse(text)
  let html = md.renderer.render(tokens, md.options, env)
  html = html.replace(
    /<p([^>]*)>\[toc\]<\/p>/gi,
    (_, attrs) =>
      '<nav' +
      attrs +
      '>' +
      outline
        .map(
          (o) =>
            '<a style="padding-left:' +
            (o.level - 1) +
            'em" href="#' +
            escape(o.id) +
            '">' +
            escape(o.name) +
            '</a>',
        )
        .join('') +
      '</nav>',
  )
  return { html, outline }
}
let mermaidPromise
async function getMermaid() {
  if (!mermaidPromise)
    mermaidPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script')
      s.src = 'mermaid.min.js'
      s.onload = () => resolve(window.mermaid)
      s.onerror = reject
      document.head.append(s)
    })
  return mermaidPromise
}
export async function diagrams(root, dark = false) {
  for (const box of root.querySelectorAll('.diagram:not([data-done])')) {
    box.dataset.done = 'true'
    try {
      const source = box.textContent
      if (/%%\s*\{|^\s*---|^\s*(?:click|href)\s/im.test(source)) continue
      const m = await getMermaid()
      m.initialize({
        startOnLoad: false,
        securityLevel: 'strict',
        htmlLabels: false,
        theme: dark ? 'dark' : 'neutral',
        fontFamily: '-apple-system, PingFang SC, sans-serif',
        flowchart: { htmlLabels: false },
        suppressErrorRendering: true,
        maxEdges: 500,
      })
      const { svg } = await m.render('mer' + ++serial, source)
      box.innerHTML = purify.sanitize(svg, {
        USE_PROFILES: { svg: true, svgFilters: true },
        FORBID_TAGS: ['script', 'foreignObject', 'a', 'image'],
        ADD_TAGS: ['style'],
      })
    } catch {
      box.title = '未能绘制图表，已保留原文'
    }
  }
}
