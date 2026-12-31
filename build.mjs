import { build } from 'esbuild'
import { readFileSync as read, writeFileSync, mkdirSync } from 'node:fs'
const fonts = [
  ['Barlow', 'barlow', 600],
  ['Cond', 'barlow-condensed', 800],
  ['Cond', 'barlow-condensed', 800, 'italic'],
  ['Racing', 'racing-sans-one', 400],
  ['Anton', 'anton', 400],
]
const css =
  fonts
    .map(([family, name, weight, style = 'normal']) => {
      const file =
        'node_modules/@fontsource/' +
        name +
        '/files/' +
        name +
        '-latin-' +
        weight +
        '-' +
        style +
        '.woff2'
      return (
        '@font-face{font-family:' +
        family +
        ';font-style:' +
        style +
        ';font-weight:' +
        weight +
        ';src:url(data:font/woff2;base64,' +
        read(file).toString('base64') +
        ') format("woff2")}'
      )
    })
    .join('\n') +
  '\n' +
  '@font-face{font-family:Japan;src:url(data:font/otf;base64,' +
  read('src/Japan.otf').toString('base64') +
  ') format("opentype")}' +
  read('src/style.css', 'utf8')
const notices =
  [...new Set(fonts.map((a) => a[1]))]
    .map((name) => read('node_modules/@fontsource/' + name + '/LICENSE', 'utf8'))
    .join('\n') +
  '\n' +
  read('src/Japan.LICENSE', 'utf8')
const bundle = await build({
  entryPoints: ['src/main.js'],
  write: false,
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2020',
})
const html = read('src/index.html', 'utf8')
  .replace('/*STYLE*/', () => css)
  .replace('/*GAME*/', () => bundle.outputFiles[0].text)
mkdirSync('dist', { recursive: true })
writeFileSync('dist/index.html', html + '\n<!-- Font licenses\n' + notices + '\n-->\n')
