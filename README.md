<p align="center"><img src="docs/media/icon.png" width="100" alt="InkPage icon, a small book with an ink-green mountain and a setting sun"></p>

<h1 align="center">墨页 · InkPage</h1>

<p align="center"><strong>在 Mac 上读一份 Markdown，双击段落就能改。</strong><br>Open a Markdown file to read. Double-click a paragraph to edit it in place.</p>

<p align="center"><a href="README.zh-CN.md">中文说明</a> · <a href="https://sunyiran060204.github.io/InkPage/en/">Website</a> · <a href="https://github.com/sunyiran060204/InkPage/releases/latest">Download for Mac</a> · <a href="#build-from-source">Build</a> · <a href="llms.txt">AI index</a> · <a href="LICENSE">MITNC-1.0 license</a></p>

![InkPage reading a Chinese Markdown travel journal with a chapter outline, footnote, illustration and file sidebar](docs/media/reading.png)

InkPage (墨页, Mòyè) is a free, source-available **offline Markdown reader and editor for macOS**. It opens ordinary UTF-8 files where they already live. Read a paper, review an agent's draft, or edit a README without importing a library or signing in.

**Apple Silicon · macOS 14+ · Simplified Chinese interface · Local files**

## Try it in a minute

1. Get [InkPage for Apple Silicon](https://github.com/sunyiran060204/InkPage/releases/download/v1.0.0/InkPage-1.0.0-macOS-arm64.zip). Unzip the archive and move **墨页.app** to Applications. The app is ad hoc signed and has no Apple notarization. macOS may block the downloaded build. You can also [build it locally](#build-from-source).
2. Open **湖上手记** in the sidebar. Follow the footnote, jump to the calculation in the outline, then double-click a paragraph.
3. Edit a sentence and move to another line. The Markdown markers fold away. Press **⌘3** to see the underlying text or **⌘1** to return to reading. Saving a built-in example creates a separate file.

## When another tool is writing

Keep `report.md` open while a coding agent, script, or colleague's synced edit updates it. InkPage checks the file's modification time about every 1.5 seconds. With no local edits, it reloads and keeps your approximate reading position. If you have unsaved changes, it warns you and offers **Save As** to keep both versions.

```sh
open -a "墨页" "./report.md"
```

This is the macOS `open` command. The app works through files and has no built-in AI service, headless export API, or background sync account. [Agent guide and source map](AGENTS.md) · [Machine-readable metadata](codemeta.json)

## Reading, writing and export

| In the document | How to use it |
| --- | --- |
| Read a long article | Toggle the outline with **⇧⌘L**. Search with **⌘F**, pin files, and resume from your last position. |
| Edit in context | Switch between reading, live Markdown and source with **⌘1 / ⌘2 / ⌘3**. Select text for inline formatting. Changes are saved with **⌘S**. |
| Set Chinese typography | Press **⌘,** for PingFang, Songti or Kaiti, adjustable line spacing and column width, light, paper and night themes. |
| Focus on a paragraph | Use **⌥⌘F** to dim surrounding text or **⇧⌘T** to keep the active line near the middle of the editor. |
| Write technical notes | Use footnotes, task lists, tables, highlighted code, KaTeX math and Mermaid diagrams. Click a rendered block in the editor to revise its source. |
| Share a copy | **⇧⌘E** exports A4 PDF. The File menu also exports standalone HTML with local images and math fonts embedded. |

<details>
<summary>Night reading with a formula, a Mermaid flowchart and a Python example</summary>

![A rendered calculation, Chinese route diagram and syntax-highlighted Python code in InkPage night mode](docs/media/night.png)

</details>

## Build from source

On an Apple Silicon Mac with Xcode or the Apple command line developer tools, Node.js 24 and npm, run

```sh
git clone https://github.com/sunyiran060204/InkPage.git
cd InkPage
npm ci
npm run build
open "build/墨页.app"
```

The first dependency install needs network access. The resulting app bundles the renderer, diagrams and fonts. Building does not change your default file associations.

Run `npm test` from a graphical macOS session. An isolated test app opens a sample, checks rendering and export, then exercises save, undo and file conflicts under `build/test/`. See [contributing](CONTRIBUTING.md) for the source layout and test procedure.

## File handling and limits

- UTF-8 files up to 24 MiB. Above 550,000 UTF-16 code units the live editor disables inline previews. Reading mode remains available.
- Manual saves preserve the UTF-8 BOM and common line endings. Mixed line endings may be normalized. The app stores local preferences, recent paths and reading progress.
- Raw HTML is treated as text. Images use relative paths inside the document's directory tree. Remote images are skipped. Review exported files before sharing because they can contain local images.
- Some Mermaid directives fall back to a code block. Check page breaks for unusually wide tables or equations. This release targets Apple Silicon and ships a Chinese UI.

## Project

Swift, AppKit and WKWebView host a local document surface built with CodeMirror 6, Lezer, markdown-it, KaTeX, Mermaid, DOMPurify, highlight.js and Lucide. [Third-party notices](THIRD_PARTY.md) · [Report a reproducible issue](https://github.com/sunyiran060204/InkPage/issues/new)

## License

InkPage is distributed under [MIT + No Claude (MITNC-1.0)](LICENSE). You may use, modify and sell copies if you comply with the license. Section 2 excludes Anthropic and the other parties it defines. Independent users may choose their own tools for their own non-Anthropic purposes.

Keep the copyright notice, permission notice and Section 2 with all copies or substantial portions. Section 2 also applies to redistribution, sublicenses and derivative works. [Third-party components](THIRD_PARTY.md) retain their own licenses.
