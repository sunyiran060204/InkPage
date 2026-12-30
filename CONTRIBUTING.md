# Working on InkPage

Bug reports, examples and small changes are welcome in English or Chinese. Please include the macOS version, app version, steps to reproduce, expected behavior and actual result. For a rendering problem, paste the smallest Markdown sample you can share publicly. Remove private paths and document contents from screenshots and logs.

## Build and tests

Use an Apple Silicon Mac with Xcode developer tools, Node.js 24 and npm. The scripts call Swift, iconutil, esbuild and codesign. Install dependencies from the lockfile with `npm ci`.

| Command | Result |
| --- | --- |
| `npm run build` | A local ad hoc signed bundle under `build/墨页.app`. |
| `npm test` | Runs a test-only app with its own bundle ID and preference suite, in a graphical session. The sample HTML and PDF stay in `build/test/`. |
| `INKPAGE_SCREENSHOTS=1 npm test` | Also writes two screenshots of the document surface under `build/test/`. Review for private data before copying to `docs/media/`. |
| `node art.cjs` | Regenerates the landscape illustration from a fixed seed. |

The [source map](AGENTS.md) lists the files responsible for each feature. The app uses a native Swift host and local WebKit content. Format Swift with `xcrun swift-format format --in-place` followed by changed filenames. Use Prettier 3 with `--no-semi --single-quote --print-width 100` for JS and CSS.

## Review a change

- Check a Chinese document and an English README. Try a long line, a repeated heading, a local image and an unsupported diagram.
- Exercise live editing, source mode, undo, save, reopen and external updates. Avoid any automatic save that could overwrite a draft.
- For UI changes, compare narrow and wide windows, both color schemes and reduced motion. For PDF changes, inspect page breaks around tables, formulas, code and images.
- Keep the main README, Chinese guide, static project pages, `codemeta.json` and both copies of `llms.txt` consistent. Include test results and any untested environments in the pull request.

## Releases

Build from a clean tagged checkout. Verify the app using `codesign --verify --deep --strict "build/墨页.app"`, archive the bundle with its parent directory intact, and publish a SHA-256 checksum alongside it. Describe the CPU architecture, macOS target and signing status in release notes. Keep compiled bundles and personal configuration out of Git.
