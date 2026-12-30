import { render, headings, diagrams, escape } from './render'
import { createEditor, changeMode, format, findInEditor, centerCaret } from './live'
import { EditorView } from '@codemirror/view'
import {
  createElement,
  BookOpen,
  BookMarked,
  Feather,
  Keyboard,
  Files,
  FileText,
  FileCode,
  Folder,
  FolderOpen,
  FolderPlus,
  Pin,
  PinOff,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  X,
  Plus,
  Minus,
  Search,
  RefreshCw,
  FileOutput,
  Printer,
  PanelRightClose,
  Bold,
  Italic,
  Strikethrough,
  Highlighter,
  Code,
  Link,
  ListTree,
  Clock3,
  NotebookPen,
} from 'lucide'
import mathCSS from './math.css?text'
import pageCSS from './paper.css?text'
const icons = {
  BookOpen,
  BookMarked,
  Feather,
  Keyboard,
  Files,
  FileText,
  FileCode,
  Folder,
  FolderOpen,
  FolderPlus,
  Pin,
  PinOff,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  X,
  Plus,
  Minus,
  Search,
  RefreshCw,
  FileOutput,
  Printer,
  PanelRightClose,
  Bold,
  Italic,
  Strikethrough,
  Highlighter,
  Code,
  Link,
  ListTree,
  Clock3,
  NotebookPen,
}
const $ = (s) => document.getElementById(s),
  all = (s, root = document) => [...root.querySelectorAll(s)]
const send = (a, v = '') => window.webkit.messageHandlers.desk.postMessage({ a, v })
const icon = (name, size = 16) =>
  createElement(icons[name], {
    width: size,
    height: size,
    'stroke-width': 1.7,
    'aria-hidden': 'true',
  }).outerHTML
const btn = (a, i, label) =>
  '<button title="' +
  escape(label) +
  '" aria-label="' +
  escape(label) +
  '" data-act="' +
  a +
  '">' +
  icon(i) +
  '</button>'
const read = $('read'),
  paper = $('text'),
  edit = $('edit'),
  body = document.body,
  sys = matchMedia('(prefers-color-scheme: dark)')
const defaults = {
  theme: 'auto',
  face: 'sans',
  size: 17,
  leading: 1.85,
  width: '738',
  focus: false,
  typewriter: false,
  side: true,
  toc: false,
}
let count = 0,
  previousCountSource = null
let pref = { ...defaults },
  file = {},
  lib = {},
  view,
  mode = 0,
  toc = [],
  chapter = -1,
  layoutTimer,
  saveTimer,
  toastTimer,
  lastRead = 0,
  editorLine = -1,
  source = '',
  hits = [],
  hit = -1,
  scrollFrame,
  activeFocus = null,
  fold = new Set()
const isDark = () => pref.theme === 'night' || (pref.theme === 'auto' && sys.matches)
const faces = {
  sans: '-apple-system, "PingFang SC", sans-serif',
  serif: 'Georgia, "Songti SC", STSong, serif',
  kai: 'Georgia, "Kaiti SC", STKaiti, serif',
}
const themeNames = { auto: '自动', day: '白瓷', paper: '米纸', night: '夜读' }
for (const el of all('[data-icon]')) el.outerHTML = icon(el.dataset.icon)
$('themes').innerHTML = Object.entries(themeNames)
  .map(([k, n]) => '<button data-theme="' + k + '"><span>Aa</span>' + n + '</button>')
  .join('')
$('bubble').innerHTML = [
  ['bold', 'Bold', '粗体 ⌘B'],
  ['italic', 'Italic', '斜体 ⌘I'],
  ['strike', 'Strikethrough', '删除线'],
  ['mark', 'Highlighter', '高亮'],
  ['code', 'Code', '行内代码'],
  ['link', 'Link', '链接'],
]
  .map((x) => btn(...x))
  .join('')
const sheet = document.createElement('style')
sheet.textContent = mathCSS + pageCSS
document.head.append(sheet)
const toast = (t) => {
  clearTimeout(toastTimer)
  $('toast').textContent = t
  $('toast').hidden = false
  toastTimer = setTimeout(() => ($('toast').hidden = true), 1900)
}
const scroll = () => (mode && view ? view.scrollDOM : read)
const percent = () => {
  const e = scroll()
  return Math.max(0, Math.min(1, e.scrollTop / Math.max(1, e.scrollHeight - e.clientHeight)))
}
const persist = () => send('prefs', JSON.stringify(pref))
function apply() {
  send('theme', pref.theme)
  body.classList.toggle('dark', isDark())
  body.classList.toggle('cream', pref.theme === 'paper')
  body.classList.toggle('focus', pref.focus)
  body.classList.toggle('writer', pref.typewriter)
  body.classList.toggle('noside', !pref.side)
  body.classList.toggle('notoc', !pref.toc)
  $('library').inert = !pref.side
  $('outline').inert = !pref.toc
  const s = body.style
  s.setProperty('--fs', pref.size + 'px')
  s.setProperty('--lh', pref.leading)
  s.setProperty('--measure', pref.width + 'px')
  s.setProperty('--font', faces[pref.face])
  for (const k of ['width', 'face', 'leading']) $(k).value = pref[k]
  for (const k of ['focus', 'typewriter']) $(k).checked = pref[k]
  $('lh').textContent = Number(pref.leading).toFixed(2)
  $('size').textContent = pref.size + ' px'
  for (const b of all('[data-theme]'))
    b.classList.toggle('selected', b.dataset.theme === pref.theme)
  if (view) view.requestMeasure()
  requestAnimationFrame(progress)
}
function adjust(k, v) {
  const dark = isDark()
  pref[k] = v
  if (['side', 'toc'].includes(k) && v && window.innerWidth < 970)
    pref[k === 'side' ? 'toc' : 'side'] = false
  apply()
  persist()
  if (dark !== isDark() && paper.querySelector('.diagram') && !mode) renderRead(percent())
  if (k === 'typewriter' && v && mode) centerCaret(view)
  if (['focus', 'typewriter'].includes(k) && !mode && v)
    toast(k === 'typewriter' ? '进入编辑模式后，当前行会保持居中' : '移动鼠标，聚焦所在段落')
}
for (const k of ['face', 'width', 'leading', 'focus', 'typewriter'])
  $(k).oninput = (e) => adjust(k, e.target.type === 'checkbox' ? e.target.checked : e.target.value)
sys.onchange = apply
function library() {
  if (!lib.guides) return
  function group(key, title, items, act = '', name = '', tip = '') {
    const closed = fold.has(key)
    return (
      '<div class="group"><button data-fold="' +
      key +
      '">' +
      icon(closed ? 'ChevronRight' : 'ChevronDown', 13) +
      '<strong>' +
      escape(title) +
      '</strong></button>' +
      (act ? btn(act, name, tip) : '') +
      '</div>' +
      (closed ? '' : items)
    )
  }
  const row = (o, i, guide = false) => {
    const pinned = lib.pins.some((x) => x.path === o.path),
      chosen = o.path === file.path,
      path = escape(o.path)
    return (
      '<div class="row ' +
      (chosen ? 'chosen' : '') +
      '" style="--depth:' +
      (o.depth || 0) +
      '"><button data-path="' +
      path +
      '" title="' +
      path +
      '">' +
      (o.dir ? icon(o.expanded ? 'ChevronDown' : 'ChevronRight', 12) : '') +
      icon(i, 16) +
      '<span>' +
      escape(guide ? o.name.slice(0, -3) : o.name) +
      '</span></button>' +
      (!guide && !o.dir
        ? '<button class="pin" data-pin="' +
          path +
          '" title="' +
          (pinned ? '取消置顶' : '置顶') +
          '">' +
          icon(pinned ? 'PinOff' : 'Pin', 13) +
          '</button>'
        : '') +
      '</div>'
    )
  }
  const list = (a) => a.map((o) => row(o, 'FileText')).join('')
  let html = ''
  if (lib.pins.length) html += group('pin', '置顶', list(lib.pins))
  if (lib.folder)
    html += group(
      'project',
      lib.folder,
      lib.tree
        .map((o) => row(o, o.dir ? (o.expanded ? 'FolderOpen' : 'Folder') : 'FileText'))
        .join('') || '<p class="empty">这里还没有 Markdown 文件</p>',
      'unset',
      'X',
      '移出侧栏',
    )
  else
    html += group(
      'project',
      '项目',
      '<button class="addfolder" data-act="folder">' + icon('FolderPlus') + '打开文件夹…</button>',
      'folder',
      'Plus',
      '打开文件夹',
    )
  const recents = lib.recent.filter((o) => !lib.pins.some((p) => p.path === o.path))
  if (recents.length)
    html += group('recent', '最近打开', list(recents), 'clear', 'X', '清空最近打开列表')
  html += group(
    'manual',
    '墨页',
    lib.guides.map((o, i) => row(o, ['BookOpen', 'Feather', 'Keyboard'][i], true)).join(''),
  )
  $('books').innerHTML = html
}
function outline(data) {
  toc = data
  chapter = -1
  const min = Math.min(...toc.map((o) => o.level), 6)
  $('headers').innerHTML =
    toc
      .map(
        (o, i) =>
          '<button data-head="' +
          i +
          '" class="level' +
          (o.level - min) +
          '" style="--depth:' +
          (o.level - min) +
          '" title="' +
          escape(o.name) +
          '">' +
          escape(o.name) +
          '</button>',
      )
      .join('') || '<div class="empty">添加标题后，目录会显示在这里。</div>'
  progress()
}
function lineNow() {
  if (mode && view)
    return (
      view.state.doc.lineAt(
        view.lineBlockAtHeight(
          Math.max(0, view.scrollDOM.scrollTop - view.documentPadding.top + 35),
        ).from,
      ).number - 1
    )
  let y = read.getBoundingClientRect().top + 64,
    res = 0
  const a = paper.querySelectorAll('[data-line]')
  let lo = 0,
    hi = a.length - 1
  while (lo <= hi) {
    let mid = (lo + hi) >> 1
    if (a[mid].getBoundingClientRect().top <= y) {
      res = +a[mid].dataset.line
      lo = mid + 1
    } else hi = mid - 1
  }
  return res
}
function jump(line, smooth = true, offset = 28) {
  if (mode && view) {
    const loc = view.state.doc.line(Math.min(view.state.doc.lines, line + 1)).from
    view.dispatch({
      selection: { anchor: loc },
      effects: EditorView.scrollIntoView(loc, { y: 'start', yMargin: offset }),
    })
    view.focus()
  } else {
    let dest = paper.querySelector('[data-line="' + line + '"]')
    if (!dest)
      for (const x of paper.querySelectorAll('[data-line]')) {
        if (+x.dataset.line > line) break
        dest = x
      }
    const top = dest
      ? dest.getBoundingClientRect().top -
        read.getBoundingClientRect().top +
        read.scrollTop -
        offset
      : 0
    read.scrollTo({
      top: line === 0 ? 0 : top,
      behavior: smooth && !matchMedia('(prefers-reduced-motion)').matches ? 'smooth' : 'auto',
    })
  }
}
function metrics() {
  if (previousCountSource !== source) {
    previousCountSource = source
    count = source
      .replace(/^\s*(?:#{1,6}|>|[-+*])\s+/gm, '')
      .replace(/!\[.*?\]\(.+?\)/g, '')
      .replace(/[\s*_~\x60|]/g, '').length
  }
  const n = mode && view ? view.state.selection.main.to - view.state.selection.main.from : 0
  $('metrics').textContent =
    (n ? '已选 ' + n + ' 字　' : '') +
    count.toLocaleString('zh-CN') +
    ' 字　' +
    (count ? Math.ceil(count / 440) : 0) +
    ' 分钟'
}
function progress() {
  if (!file.name) return
  const e = scroll(),
    p = percent()
  $('pct').textContent = Math.round(p * 100) + '%'
  $('bar').style.transform = 'scaleX(' + p + ')'
  let index = -1
  if (mode && view) {
    const ln = view.state.doc.lineAt(view.state.selection.main.head).number - 1
    index = toc.findLastIndex((t) => t.line <= ln)
  } else if (toc.length) {
    const y = read.getBoundingClientRect().top + 78
    index = toc.findLastIndex((t) => {
      let x = document.getElementById('doc-' + t.id)
      return x && x.getBoundingClientRect().top <= y
    })
    if (index < 0) index = 0
    if (p > 0.998) index = toc.length - 1
  }
  if (index !== chapter || index < 0) {
    chapter = index
    const buttons = all('[data-head]')
    for (const b of buttons) b.classList.toggle('active', +b.dataset.head === index)
    if (index >= 0 && buttons[index] && pref.toc)
      buttons[index].scrollIntoView({ block: 'nearest' })
    $('breadcrumb').innerHTML =
      icon('ListTree', 14) + '<span>' + escape(toc[index]?.name ?? file.name) + '</span>'
  }
}
function onScroll() {
  cancelAnimationFrame(scrollFrame)
  $('bubble').hidden = true
  scrollFrame = requestAnimationFrame(() => {
    progress()
    if (!mode) lastRead = percent()
    if (!mode && file.path) send('pos', lastRead)
  })
}
read.onscroll = onScroll
function renderRead(ratio = 0, line = null) {
  const obj = render(source)
  paper.innerHTML = obj.html || '<p class="empty-doc">空白文稿，按 ⌘2 开始写作。</p>'
  outline(obj.outline)
  read.scrollTop = ratio * (read.scrollHeight - read.clientHeight)
  const restore = () => {
    if (line !== null) jump(line, false)
    else read.scrollTop = ratio * (read.scrollHeight - read.clientHeight)
    progress()
  }
  restore()
  const generation = window.inkAsset
  const start = read.scrollTop
  Promise.all([
    diagrams(paper, isDark()),
    ...all('img', paper).map((i) => i.decode().catch(() => {})),
  ]).then(() => {
    if (generation === window.inkAsset && !mode && Math.abs(start - read.scrollTop) < 15) restore()
  })
  for (const a of all('.footnote-ref a', paper)) {
    const note = paper.querySelector('li[id="' + a.getAttribute('href').slice(1) + '"]')
    if (note) a.title = note.textContent.trim().replace(/↩.*$/, '')
  }
}
function update(tr) {
  if (!mode || !view) return
  if (tr.docChanged) {
    source = tr.state.doc.toString()
    send('dirty', source)
    clearTimeout(layoutTimer)
    layoutTimer = setTimeout(() => {
      outline(headings(source))
      metrics()
    }, 210)
  }
  if (tr.selectionSet || tr.docChanged) {
    const current = tr.state.doc.lineAt(tr.state.selection.main.head).number
    if (pref.typewriter && (tr.docChanged || editorLine !== current) && !view.composing)
      requestAnimationFrame(() => {
        if (mode && view) centerCaret(view)
      })
    editorLine = current
    requestAnimationFrame(() => {
      if (!view || !mode) return
      progress()
      bubble()
      if (!tr.docChanged) metrics()
    })
  }
}
function bubble() {
  const el = $('bubble'),
    sel = view.state.selection.main
  if (sel.empty || !view.hasFocus || !$('search').hidden) {
    el.hidden = true
    return
  }
  const r = view.coordsAtPos(sel.from)
  if (!r) return
  el.hidden = false
  el.style.top = (r.top > 52 ? r.top - 48 : r.bottom + 9) + 'px'
  el.style.left = Math.max(10, Math.min(r.left - 20, innerWidth - el.offsetWidth - 10)) + 'px'
}
function setMode(next, initial = false, at = null) {
  if (!initial && next === mode) {
    if (!mode) read.focus()
    else view.focus()
    return
  }
  dismiss()
  const line = initial
    ? null
    : (at ??
      (mode && view ? view.state.doc.lineAt(view.state.selection.main.head).number - 1 : lineNow()))
  if (!mode && !initial) lastRead = percent()
  const old = mode,
    topLine = mode && view ? lineNowEditor() : 0,
    topRatio = percent()
  mode = next
  send('mode', next)
  body.classList.toggle('source', mode === 2)
  body.classList.toggle('is-edit', !!mode)
  edit.hidden = !mode
  read.hidden = !!mode
  if (mode) {
    if (!view) view = createEditor(edit, source, mode, update, onScroll)
    else changeMode(view, mode)
    outline(headings(source))
    view.focus()
    if (line !== null && old === 0) {
      let cursor = view.state.doc.lineAt(view.state.selection.main.head).number - 1
      if (at != null || cursor < line || cursor > line + 10 || (line === 0 && lastRead === 0))
        jump(line, false)
      if (
        at == null &&
        lastRead === 0 &&
        mode === 1 &&
        source.startsWith('![') &&
        view.state.doc.lines > 2
      ) {
        view.dispatch({ selection: { anchor: view.state.doc.line(3).from } })
        view.scrollDOM.scrollTop = 0
      }
    }
    if (source.length > 550000 && mode === 1) toast('长文稿采用纯文本编辑，可切回阅读查看排版')
  } else {
    if (old && view && line != null) {
      renderRead(topRatio, topLine)
    } else renderRead(lastRead)
    read.focus({ preventScroll: true })
  }
  if (!matchMedia('(prefers-reduced-motion)').matches)
    (mode ? edit : read).animate([{ opacity: 0.68 }, { opacity: 1 }], {
      duration: 155,
      easing: 'ease-out',
    })
  metrics()
  requestAnimationFrame(progress)
}
function percentFrom(e) {
  return e.scrollTop / Math.max(1, e.scrollHeight - e.clientHeight)
}
function lineNowEditor() {
  return (
    view.state.doc.lineAt(
      view.lineBlockAtHeight(Math.max(0, view.scrollDOM.scrollTop - view.documentPadding.top + 30))
        .from,
    ).number - 1
  )
}
function load(data) {
  dismiss()
  clearTimeout(layoutTimer)
  clearTimeout(saveTimer)
  window.inkAsset = (window.inkAsset || 0) + 1
  const pos = data.update ? percent() : data.progress
  if (view) {
    view.destroy()
    view = null
  }
  file = data
  source = data.text
  editorLine = -1
  lastRead = pos
  mode = 0
  $('conflict').hidden = true
  setMode(data.mode, true)
  if (data.update) {
    if (mode)
      requestAnimationFrame(
        () =>
          (view.scrollDOM.scrollTop =
            pos * (view.scrollDOM.scrollHeight - view.scrollDOM.clientHeight)),
      )
    toast('文稿已从磁盘更新')
  }
  library()
}
function clearFind() {
  if (view && mode && !$('search').hidden) findInEditor(view, '', 0)
  const parents = new Set()
  for (const m of hits) {
    if (m.isConnected) {
      parents.add(m.parentNode)
      m.replaceWith(document.createTextNode(m.textContent))
    }
  }
  for (const p of parents) p.normalize()
  hits = []
  hit = -1
  $('result').textContent = ''
}
function search(dir = 0) {
  const q = $('q').value
  if (mode) {
    const matches = q
      ? [...source.matchAll(new RegExp(q.replace(/[.*+?^$()|[\]\\]/g, '\\$&'), 'gi'))]
      : []
    findInEditor(view, q, dir)
    const n = matches.findIndex((m) => m.index === view.state.selection.main.from) + 1
    $('result').textContent = q ? n + ' / ' + matches.length : ''
    $('q').focus()
    return
  }
  if (dir === 0) {
    clearFind()
    if (!q) return
    const w = document.createTreeWalker(paper, NodeFilter.SHOW_TEXT),
      nodes = []
    while (w.nextNode())
      if (!w.currentNode.parentElement.closest('.katex,svg,button')) nodes.push(w.currentNode)
    const regex = new RegExp(q.replace(/[.*+?^$()|[\]\\]/g, '\\$&'), 'gi')
    for (const n of nodes) {
      const s = n.textContent,
        f = document.createDocumentFragment()
      let start = 0
      for (const m of s.matchAll(regex)) {
        const mark = document.createElement('mark')
        mark.className = 'found'
        mark.textContent = m[0]
        f.append(s.slice(start, m.index), mark)
        start = m.index + m[0].length
        hits.push(mark)
        if (hits.length >= 6000) break
      }
      if (start) {
        f.append(s.slice(start))
        n.replaceWith(f)
      }
      if (hits.length >= 6000) break
    }
    dir = 1
  }
  if (hits.length) {
    hits[hit]?.classList.remove('now')
    hit = (hit + hits.length + dir) % hits.length
    hits[hit].classList.add('now')
    hits[hit].scrollIntoView({ block: 'center' })
  }
  $('result').textContent = q ? hit + 1 + ' / ' + hits.length : ''
}
function dismiss() {
  if (!$('search').hidden) clearFind()
  for (const x of all('.panel,#lightbox')) x.hidden = true
}
function toggle(id) {
  const was = $(id).hidden
  dismiss()
  $(id).hidden = !was
  if (id === 'search' && was) {
    $('q').focus()
    $('q').select()
    search()
  }
}
$('q').oninput = () => search()
$('q').onkeydown = (e) => {
  if (e.key === 'Enter' && !e.isComposing) {
    e.preventDefault()
    search(e.shiftKey ? -1 : 1)
  }
}
document.onkeydown = (e) => {
  if (e.key === 'Escape' && !e.isComposing) {
    dismiss()
    if (mode) view.focus()
    else read.focus()
  }
  if (e.metaKey && e.key === '+') {
    e.preventDefault()
    run('larger')
  }
}
document.onmousedown = (e) => {
  if (e.target.closest('#bubble')) {
    e.preventDefault()
    return
  }
  if (!e.target.closest('.panel,#lightbox')) {
    for (const x of ['style', 'export', 'bubble']) $(x).hidden = true
  }
}
paper.onmousemove = (e) => {
  if (!pref.focus) return
  let next = e.target.closest('p,h1,h2,h3,h4,h5,h6,blockquote,li,table,pre,.diagram,section')
  if (next && next !== activeFocus) {
    activeFocus?.classList.remove('lit')
    activeFocus = next
    next.classList.add('lit')
  }
}
paper.ondblclick = (e) => {
  if (e.target.closest('button,a,img,table,input')) return
  let node = e.target.closest('[data-line]')
  if (node) {
    const line = +node.dataset.line,
      before = node.getBoundingClientRect().top
    let pos = 0
    const range = document.caretRangeFromPoint?.(e.clientX, e.clientY)
    if (range && node.contains(range.startContainer)) {
      const r = document.createRange()
      r.selectNodeContents(node)
      r.setEnd(range.startContainer, range.startOffset)
      const chars = Array.from(r.toString()),
        raw = source.split('\n')[line] || ''
      for (const c of chars) {
        const j = raw.indexOf(c, pos)
        if (j !== -1) pos = j + c.length
      }
    }
    setMode(1, false, line)
    const block = view.state.doc.line(Math.min(line + 1, view.state.doc.lines)),
      anchor = Math.min(block.to, block.from + pos)
    view.dispatch({ selection: { anchor } })
    const editor = view
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (view !== editor || !mode || pref.typewriter) return
        const rect = editor.coordsAtPos(block.from)
        if (rect) editor.scrollDOM.scrollTop += rect.top - before
      }),
    )
  }
}
document.onclick = (e) => {
  const t = e.target
  if (t.closest('#lightbox')) {
    $('lightbox').hidden = true
    return
  }
  const a = t.closest('a')
  if (a) {
    e.preventDefault()
    let href = a.getAttribute('href') || ''
    if (href.startsWith('#')) {
      let id = href.slice(1)
      try {
        id = decodeURIComponent(id)
      } catch {}
      const dest = all('[id]', paper).find((n) => n.id === id || n.id === 'doc-' + id)
      dest?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    } else if (file.guide && ['ink:new', 'ink:open', 'ink:folder', 'ink:sample'].includes(href)) {
      if (href === 'ink:sample') send('entry', lib.guides[1].path)
      else send(href.slice(4))
    } else send('link', href)
    return
  }
  if (t.closest('#text img')) {
    $('lightbox').firstChild.src = t.src
    $('lightbox').hidden = false
    return
  }
  const b = t.closest('button')
  if (!b) return
  const d = b.dataset
  if (d.path) send('entry', d.path)
  else if (d.pin) send('pin', d.pin)
  else if (d.fold) {
    if (!fold.delete(d.fold)) fold.add(d.fold)
    library()
  } else if (d.head != null) jump(toc[+d.head].line)
  else if (d.theme) adjust('theme', d.theme)
  else if (d.act === 'copycode') {
    send('copy', b.parentElement.querySelector('code').textContent)
    toast('已复制代码')
  } else if (d.act) run(d.act)
}
async function output(kind) {
  dismiss()
  const node = document.createElement('article')
  node.className = 'prose print'
  node.innerHTML = render(source).html
  node.style.cssText = 'position:fixed;width:700px;top:0;left:-3000px'
  body.append(node)
  await diagrams(node, false)
  for (const x of all('button', node)) x.remove()
  for (const x of all('a', node))
    if (!/^(https?:|mailto:|#)/i.test(x.getAttribute('href') || '')) x.removeAttribute('href')
  for (const a of all('a[href^="#"]', node)) {
    const id = a.getAttribute('href').slice(1)
    try {
      if (all('[id]', node).some((x) => x.id === 'doc-' + decodeURIComponent(id)))
        a.setAttribute('href', '#doc-' + id)
    } catch {}
  }
  const css =
    pageCSS +
    (node.querySelector('.katex') ? mathCSS : '') +
    'body{--font:' +
    faces[pref.face] +
    ';--fs:' +
    Math.min(pref.size, 21) +
    'px;--lh:' +
    pref.leading +
    ';margin:0}article{max-width:800px;margin:auto;padding:5%}@media print{article{padding:0;max-width:none}body{--fs:14px}h1,h2,h3{break-after:avoid}tr,pre,blockquote,svg,img,eqn,.diagram{break-inside:avoid}table{display:table!important}pre{white-space:pre-wrap!important}}'
  const html =
    '<!doctype html><html lang="zh"><head><meta charset="UTF-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'; font-src data:"><title>' +
    escape(file.name) +
    '</title><style>' +
    css +
    '</style></head><body><article class="prose">' +
    node.innerHTML +
    '</article></body></html>'
  node.remove()
  send('outputReady', { kind, html })
}
function run(a, v) {
  switch (a) {
    case 'load':
      load(v)
      break
    case 'saved':
      file = { ...file, ...v, guide: false }
      $('conflict').hidden = true
      toast('已保存')
      break
    case 'conflict':
      $('conflict').hidden = false
      break
    case 'prefs':
      if (v) Object.assign(pref, JSON.parse(v))
      apply()
      break
    case 'library':
      lib = v
      library()
      break
    case 'mode':
      setMode(v)
      break
    case 'side':
    case 'toc':
    case 'focus':
    case 'typewriter':
      adjust(a, !pref[a])
      break
    case 'showSide':
      adjust('side', true)
      break
    case 'style':
    case 'export':
      toggle(a)
      break
    case 'find':
      toggle('search')
      break
    case 'next':
    case 'prev':
      if ($('search').hidden) toggle('search')
      else search(a === 'prev' ? -1 : 1)
      break
    case 'smaller':
    case 'larger':
    case 'reset':
      adjust(
        'size',
        a === 'reset' ? 17 : Math.max(12, Math.min(30, pref.size + (a === 'larger' ? 1 : -1))),
      )
      break
    case 'defaults':
      Object.assign(pref, { ...defaults, side: pref.side, toc: pref.toc })
      apply()
      persist()
      break
    case 'toast':
      toast(v)
      break
    case 'top':
      jump(0)
      break
    case 'dismiss':
      dismiss()
      if (mode) view.focus()
      else read.focus()
      break
    case 'output':
      return output(v)
    case 'folder':
    case 'save':
    case 'new':
    case 'open':
    case 'refresh':
    case 'unset':
    case 'clear':
    case 'pdf':
    case 'html':
    case 'print':
    case 'saveAs':
      dismiss()
      send(a)
      break
    default:
      if (a === 'undo' || a === 'redo') {
        if (document.activeElement === $('q')) return document.execCommand(a)
        if (!mode) return
      }
      if (!mode) setMode(1)
      format(view, a)
  }
}
window.onresize = () => {
  if (innerWidth < 900 && pref.side && pref.toc) adjust('side', false)
  progress()
}
window.ink = run
send('ready')
