const fs = require('fs'),
  build = require('esbuild')
const dest = process.argv[2]
const katex = 'node_modules/katex/dist/'
let math = fs
  .readFileSync(katex + 'katex.min.css', 'utf8')
  .replace(
    /src:url\((fonts\/[^)]+\.woff2)\)[^}]+/g,
    (_, f) =>
      'src:url(data:font/woff2;base64,' +
      fs.readFileSync(katex + f).toString('base64') +
      ') format("woff2")',
  )
fs.writeFileSync('src/math.css', math)
build.buildSync({
  entryPoints: ['src/app.js'],
  bundle: true,
  minify: true,
  outfile: dest + '/app.js',
  platform: 'browser',
  target: 'safari17',
  loader: { '.css': 'text' },
  legalComments: 'eof',
})
fs.copyFileSync('node_modules/mermaid/dist/mermaid.min.js', dest + '/mermaid.min.js')
let notice = '墨页使用以下开源组件。各组件版权归其作者所有。\n'
for (let [dir, item] of Object.entries(require('./package-lock.json').packages)) {
  if (!dir || !fs.existsSync(dir)) continue
  const file = fs.readdirSync(dir).find((x) => /^licen[cs]e(\.(md|txt))?$/i.test(x))
  if (file)
    notice +=
      '\n\n' +
      dir.split('node_modules/').at(-1) +
      ' ' +
      item.version +
      '\n' +
      fs.readFileSync(dir + '/' + file, 'utf8')
}
fs.writeFileSync(dest + '/Notices.txt', notice)
