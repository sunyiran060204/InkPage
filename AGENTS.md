# InkPage (墨页) contributor guide

InkPage is an offline Markdown reader and live editor for Apple Silicon Macs. The UI and built-in samples are in Simplified Chinese. The working document is always Markdown text. The desktop app has no model provider, sync server, command-line export tool or plugin host.

InkPage is source-available under [MIT + No Claude (MITNC-1.0)](LICENSE). Section 2 excludes Anthropic and other defined parties. Preserve the copyright and permission notices, Section 2 and [third-party notices](THIRD_PARTY.md) when packaging a build.

## Start here

- For a product overview, read [README.md](README.md) or [README.zh-CN.md](README.zh-CN.md).
- For an integration, write UTF-8 Markdown and open it with `open -a "墨页" "./report.md"` on a Mac with the app installed. The shell command only opens a file. Consult [llms.txt](llms.txt) for the short index.
- For a code change, start in the owner below. Preserve the text round trip between reading, live editing and source editing.

| Area | Entry points | Behavior to preserve |
| --- | --- | --- |
| Native lifecycle and files | [src/main.swift](src/main.swift), [Info.plist](Info.plist) | AppKit menus and windows, manual saves, UTF-8 BOM and CRLF handling, conflict prompts, recent paths and relative images |
| App ↔ document messages | [src/main.swift](src/main.swift) and [src/app.js](src/app.js) | Native `Page.send` calls `window.ink`. JS `send` posts to the `desk` message handler. Keep the set of actions explicit. |
| Markdown and diagrams | [src/render.js](src/render.js) | Raw HTML off, relative image URLs, KaTeX trust off, strict Mermaid, sanitized SVG and a code fallback |
| Live editor | [src/live.js](src/live.js) | CodeMirror 6 state and transactions, Lezer ranges, inline decorations, composition and undo |
| Navigation and appearance | [src/app.js](src/app.js), [src/index.html](src/index.html), [src/ui.css](src/ui.css) | Selection, find, outline, scrolling, panels, theme preferences and reduced motion |
| Print and export | [src/paper.css](src/paper.css), [src/pdf.swift](src/pdf.swift), [src/app.js](src/app.js) | Standalone HTML, embedded images and math fonts, A4 pagination without duplicated lines |
| Packaging | [build.sh](build.sh), [bundle.cjs](bundle.cjs), [icon.swift](icon.swift), [art.cjs](art.cjs) | Local renderer and resources, third-party notices, no default-app change |
| Tests | [test.sh](test.sh), [tests.swift](tests.swift) | Separate bundle and preferences, generated fixtures in `build/test/` |

## Build and verify

Use an Apple Silicon Mac with Xcode developer tools and Node.js 24. Run `npm ci`, `npm run build` and `npm test`. Tests use AppKit and require a logged-in graphical session. On other systems, report which checks you actually ran.

1. Reproduce with a short, invented file or [the travel journal](examples/湖上手记.md). Keep personal documents, tokens, user paths and machine-specific settings out of commits.
2. Treat external Markdown as untrusted content. Keep local image reads inside the document directory after resolving symlinks. Check the CSP and native bridge when changing URL handling.
3. Test switches between all three modes, Chinese input, manual save and undo. For export work, inspect the generated PDF pages and HTML. For style changes, try both a narrow window and an open outline.
4. Do not edit `src/math.css`, built apps or `node_modules`. Regenerate the illustration from `art.cjs`. The files in `docs/` form the static project website. Keep its quick index in sync with the root `llms.txt`.

Use [CONTRIBUTING.md](CONTRIBUTING.md) for reproduction steps and release checks.
