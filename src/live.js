import { EditorView, keymap, Decoration, WidgetType, placeholder } from '@codemirror/view'
import { EditorState, StateField, Compartment, Prec } from '@codemirror/state'
import {
  defaultKeymap,
  history,
  historyKeymap,
  undo,
  redo,
  indentWithTab,
} from '@codemirror/commands'
import { markdown, markdownKeymap } from '@codemirror/lang-markdown'
import { syntaxHighlighting, defaultHighlightStyle } from '@codemirror/language'
import { SearchQuery, setSearchQuery, findNext, findPrevious } from '@codemirror/search'
import { parser, GFM } from '@lezer/markdown'
import { render, diagrams } from './render'
const blockParser = parser.configure(GFM)
const previews = new Compartment()
const cache = new WeakMap()
class Picture extends WidgetType {
  constructor(str, block, style = '') {
    super()
    this.str = str
    this.block = block
    this.style = style
  }
  eq(b) {
    return this.str === b.str && this.block === b.block && this.style === b.style
  }
  toDOM(v) {
    const w = document.createElement(this.block ? 'div' : 'span')
    w.className = 'previewWidget ' + this.style
    if (this.style === 'task') {
      const i = document.createElement('input')
      i.type = 'checkbox'
      i.checked = this.str.toLowerCase() === '[x]'
      i.tabIndex = -1
      w.append(i)
    } else if (this.style === 'bullet') w.textContent = '•'
    else {
      const html = render(this.str).html
      w.innerHTML = this.block ? html : html.replace(/^<p[^>]*>/, '').replace(/<\/p>\s*$/, '')
      if (w.querySelector('.diagram'))
        requestAnimationFrame(async () => {
          await diagrams(w, document.body.classList.contains('dark'))
          v.requestMeasure()
        })
    }
    w.onmousedown = (e) => {
      if (e.button !== 0) return
      e.preventDefault()
      const pos = v.posAtDOM(w),
        end = Math.min(pos + this.str.length, v.state.doc.length)
      if (this.style === 'task') {
        v.dispatch({ changes: { from: pos, to: end, insert: this.str === '[ ]' ? '[x]' : '[ ]' } })
      } else {
        const fraction = this.block
          ? Math.max(
              0,
              Math.min(0.99, (e.clientY - w.getBoundingClientRect().top) / w.offsetHeight),
            )
          : 0
        const anchor = this.block
          ? v.state.doc.lineAt(pos + Math.floor((end - pos) * fraction)).from
          : pos
        v.dispatch({ selection: { anchor }, scrollIntoView: true })
        v.focus()
      }
    }
    return w
  }
  ignoreEvent() {
    return true
  }
}
function model(doc) {
  if (cache.has(doc)) return cache.get(doc)
  const src = doc.toString(),
    nodes = [],
    skip = []
  if (src.length > 550000) {
    cache.set(doc, nodes)
    return nodes
  }
  const tree = blockParser.parse(src)
  const add = (kind, from, to, css) => {
    if (from < to) nodes.push({ kind, from, to, css })
  }
  tree.iterate({
    enter(n) {
      let { name, from, to } = n
      if (['FencedCode', 'Table', 'CodeBlock', 'HorizontalRule'].includes(name)) {
        add('block', from, to, name)
        skip.push([from, to])
        return false
      }
      if (name === 'Image') {
        add(
          doc.lineAt(from).from === from && doc.lineAt(to).to === to ? 'block' : 'embed',
          from,
          to,
          'image',
        )
        skip.push([from, to])
        return false
      }
      if (/^(ATX|Setext)Heading/.test(name)) add('line', from, to, 'lh' + name.slice(-1))
      if (name === 'QuoteMark') {
        add('line', from, to, 'lquote')
        add('hide', from, to + (src[to] === ' ' ? 1 : 0))
      }
      if (name === 'HeaderMark') add('hide', from, to + (src[to] === ' ' ? 1 : 0))
      if (name === 'ListMark') {
        if (!/\d/.test(src[from]))
          add(/^\s+\[[ xX]\] /.test(src.slice(to, to + 7)) ? 'hide' : 'bullet', from, to)
        else add('mark', from, to, 'lmarker')
      }
      if (name === 'TaskMarker') add('task', from, to)
      const formats = {
        StrongEmphasis: ['lb', 2],
        Emphasis: ['li', 1],
        Strikethrough: ['ls', 2],
        InlineCode: ['lc', src.slice(from, to).match(/^\x60+/)?.[0]?.length || 1],
      }
      if (formats[name]) {
        let [css, n] = formats[name]
        add('mark', from + n, to - n, css)
        add('hide', from, from + n)
        add('hide', to - n, to)
        if (name === 'InlineCode') {
          skip.push([from, to])
          return false
        }
      }
      if (name === 'Link') {
        const ix = src.indexOf(']', from)
        if (ix > from && ix < to) {
          add('mark', from + 1, ix, 'll')
          add('hide', from, from + 1)
          add('hide', ix, to)
        }
        return false
      }
    },
  })
  for (let m of src.matchAll(
    /^\$\$[ \t]*(?:\n)?[\s\S]+?\$\$[ \t]*(?=\n|$)|(?<![\\$])\$(?![\s$])[^$\n]+?(?<![\\\s])\$(?!\$)|==[^\n=]+==/gm,
  )) {
    const from = m.index,
      to = from + m[0].length
    if (skip.some(([a, b]) => from < b && to > a)) continue
    if (m[0].startsWith('==')) {
      add('hide', from, from + 2)
      add('hide', to - 2, to)
      add('mark', from + 2, to - 2, 'lm')
    } else add(m[0].startsWith('$$') ? 'block' : 'embed', from, to, 'formula')
  }
  nodes.sort((a, b) => a.from - b.from || b.to - a.to)
  cache.set(doc, nodes)
  return nodes
}
function decorate(state) {
  const { doc, selection } = state,
    main = selection.main,
    active = doc.lineAt(main.head),
    ranges = []
  const line = (pos, c) => ranges.push(Decoration.line({ class: c }).range(doc.lineAt(pos).from))
  const mark = (from, to, c) => ranges.push(Decoration.mark({ class: c }).range(from, to))
  const seen = new Set()
  let until = -1
  for (const { kind, from, to, css } of model(doc)) {
    if (from < until) continue
    const hot =
      (from <= active.to && to >= active.from) ||
      (from <= main.to && to >= main.from && !main.empty)
    if (kind === 'line') {
      line(from, css)
      continue
    }
    if (kind === 'mark') {
      mark(from, to, css)
      continue
    }
    if (hot) {
      if (kind === 'block') {
        const last = doc.lineAt(to).number
        for (let i = doc.lineAt(from).number; i <= last; i++) line(doc.line(i).from, 'lraw')
      } else if (kind !== 'embed') mark(from, to, 'lmarker')
    } else {
      let block = kind === 'block'
      if (block && (doc.lineAt(from).from !== from || doc.lineAt(to).to !== to)) continue
      const widget =
        kind === 'hide' ? undefined : new Picture(doc.sliceString(from, to), block, css || kind)
      ranges.push(Decoration.replace({ widget, block, inclusive: false }).range(from, to))
      until = to
    }
  }
  line(active.from, 'caret-line')
  return Decoration.set(ranges, true)
}
const live = StateField.define({
  create: decorate,
  update(value, tr) {
    if (!tr.docChanged && !tr.selection) return value
    if (
      !tr.docChanged &&
      tr.selection.main.empty &&
      tr.startState.selection.main.empty &&
      tr.state.doc.lineAt(tr.selection.main.head).number ===
        tr.startState.doc.lineAt(tr.startState.selection.main.head).number
    )
      return value
    return decorate(tr.state)
  },
  provide: (f) => EditorView.decorations.from(f),
})
const source = syntaxHighlighting(defaultHighlightStyle)
export function createEditor(parent, doc, mode, onUpdate, onScroll) {
  const state = EditorState.create({
    doc,
    extensions: [
      history(),
      markdown({ extensions: [GFM], addKeymap: false }),
      EditorView.lineWrapping,
      EditorState.tabSize.of(4),
      keymap.of([...markdownKeymap, ...defaultKeymap, ...historyKeymap, indentWithTab]),
      EditorView.contentAttributes.of({
        'aria-label': 'Markdown 正文',
        autocapitalize: 'off',
        spellcheck: 'false',
        autocorrect: 'off',
      }),
      placeholder('从这里开始写作…'),
      previews.of(mode === 2 ? source : live),
      EditorView.updateListener.of(onUpdate),
      EditorView.domEventHandlers({ scroll: onScroll }),
    ],
  })
  return new EditorView({ state, parent })
}
export function changeMode(view, mode) {
  view.dispatch({ effects: previews.reconfigure(mode === 2 ? source : live) })
}
export function centerCaret(v) {
  v.dispatch({ effects: EditorView.scrollIntoView(v.state.selection.main.head, { y: 'center' }) })
}
export function findInEditor(v, q, dir) {
  const query = new SearchQuery({ search: q, literal: true })
  v.dispatch({ effects: setSearchQuery.of(query) })
  if (!q) return
  return (dir < 0 ? findPrevious : findNext)(v)
}
export function format(view, cmd) {
  if (cmd === 'undo' || cmd === 'redo') return (cmd === 'undo' ? undo : redo)(view)
  let { from, to } = view.state.selection.main,
    doc = view.state.doc
  let orig = doc.sliceString(from, to),
    insert = orig,
    start = from,
    end = to
  const wraps = { bold: '**', italic: '*', strike: '~~', mark: '==', code: '\x60' }
  const blocks = { quote: '> ', check: '- [ ] ', bullet: '- ' }
  const snippets = {
    table: '| 第一列 | 第二列 |\n| --- | --- |\n| 内容 | 内容 |',
    fence: '\x60\x60\x60\n' + orig + '\n\x60\x60\x60',
    math: '$$\n' + orig + '\n$$',
  }
  if (cmd in wraps) {
    const x = wraps[cmd],
      n = x.length
    if (from >= n && doc.sliceString(from - n, from) === x && doc.sliceString(to, to + n) === x) {
      from -= n
      to += n
      start -= n
      end -= n
    } else if (orig.length >= n * 2 && orig.startsWith(x) && orig.endsWith(x)) {
      insert = orig.slice(n, -n)
      end -= n * 2
    } else {
      insert = x + orig + x
      start += n
      end += n
    }
  } else if (/^h[0-6]$/.test(cmd) || cmd in blocks) {
    const prefix = blocks[cmd] ?? '#'.repeat(+cmd[1]) + (cmd === 'h0' ? '' : ' ')
    from = doc.lineAt(from).from
    to = doc.lineAt(to).to
    insert = doc
      .sliceString(from, to)
      .split('\n')
      .map((s) => prefix + s.replace(/^(\s{0,3}#{1,6} |>\s|[-+*] (?:\[[ xX]\] )?)/, ''))
      .join('\n')
    start = end = from + insert.length
  } else if (cmd === 'link') {
    insert = '[' + (orig || '链接文字') + '](https://)'
    start = from + insert.length - 9
    end = start + 8
  } else if (cmd in snippets) {
    const pad = from === doc.lineAt(from).from ? '' : '\n\n'
    insert = pad + snippets[cmd] + '\n\n'
    start = end = from + pad.length + { table: 2, math: 3, fence: 4 }[cmd]
  } else return
  view.dispatch({
    changes: { from, to, insert },
    selection: { anchor: start, head: end },
    scrollIntoView: true,
    userEvent: 'input',
  })
  view.focus()
}
