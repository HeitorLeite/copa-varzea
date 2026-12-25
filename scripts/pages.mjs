// Entrada estática para GitHub Pages. Compartilha componentes e regras com o App Router.
import { build } from 'esbuild'
import { createHash } from 'node:crypto'
import { writeFileSync, readFileSync, mkdirSync, copyFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('..', import.meta.url)))
const cdn = process.argv.includes('--cdn')
const folder = resolve('out')
mkdirSync('out/copa-musical', { recursive: true })
const bridge = {
  name: 'external-pages',
  setup(build) {
    const globalNames = {
      react: 'React',
      'react-dom/client': 'ReactDOM',
      'framer-motion': 'Motion',
      peerjs: 'peerjs',
    }
    build.onResolve(
      { filter: /^(react|react-dom\/client|framer-motion|lucide-react|peerjs)$/ },
      (a) => ({ path: a.path, namespace: 'external-pages' }),
    )
    build.onLoad({ filter: /.*/, namespace: 'external-pages' }, (a) => {
      if (a.path === 'lucide-react') {
        const names = new Set(
          ['App', 'Playlist', 'Arena', 'Player'].flatMap((file) => {
            const source = readFileSync('src/' + file + '.tsx', 'utf8')
            const group = source.match(/import\s*\{([^}]+)\}\s*from\s*["']lucide-react["']/)
            return group[1]
              .split(',')
              .map((k) => k.trim())
              .filter(Boolean)
          }),
        )
        return {
          contents:
            `const R=window.React
 function iconFor(key){
 return function Icon({size=18,strokeWidth=2,...p}){
 const raw=window.lucide?.icons?.[key]||[], icon=raw[0]==="svg"?raw[2]:raw
 return R.createElement('svg',{viewBox:'0 0 24 24',width:size,height:size,fill:'none',stroke:'currentColor',strokeWidth,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true,...p},...icon.map(([tag,attrs],i)=>R.createElement(tag,{...attrs,key:i})))
 }}
 ` + [...names].map((name) => 'export const ' + name + '=iconFor("' + name + '")').join('\n'),
        }
      }
      if (a.path === 'framer-motion')
        return {
          contents: `const R=window.React;
 const fallback=tag=>({initial,animate,transition,children,...p})=>R.createElement(tag,{...p,style:{...p.style,...animate}},children)
 const packageAPI=window.Motion||window.FramerMotion
 export const MotionConfig=packageAPI?.MotionConfig||(({children})=>children)
 export const motion=packageAPI?.motion||{div:fallback('div'),span:fallback('span'),section:fallback('section'),b:fallback('b')}`,
        }
      if (a.path === 'peerjs') return { contents: 'module.exports={Peer:window.Peer}' }
      return { contents: 'module.exports=window.' + globalNames[a.path] }
    })
  },
}
await build({
  entryPoints: ['src/pages.tsx'],
  outfile: 'out/copa.js',
  minify: true,
  bundle: true,
  platform: 'browser',
  target: 'es2020',
  jsx: 'transform',
  define: {
    'process.env.NODE_ENV': '"production"',
    'process.env.NEXT_PUBLIC_STATIC': '"true"',
    'process.env.NEXT_PUBLIC_API_ORIGIN': JSON.stringify(process.env.NEXT_PUBLIC_API_ORIGIN || ''),
  },
  plugins: cdn ? [bridge] : [],
})
let css = readFileSync('src/styles.css', 'utf8') + '\n' + readFileSync('src/arena.css', 'utf8')
if (!cdn) {
  const { default: postcss } = await import('postcss')
  const { default: tw } = await import('tailwindcss')
  const { default: prefix } = await import('autoprefixer')
  const tailwind = (
    await postcss([tw(), prefix()]).process(readFileSync('app/base.css', 'utf8'), {
      from: 'app/base.css',
    })
  ).css
  const idx = css.indexOf(':root')
  css = css.slice(0, idx) + tailwind + '\n' + css.slice(idx)
}
writeFileSync('out/copa.css', css)
const revision = createHash('sha256').update(css).update(readFileSync('out/copa.js')).digest('hex').slice(0,12)
const urls = [
  'react@18.3.1/umd/react.production.min.js',
  'react-dom@18.3.1/umd/react-dom.production.min.js',
  'framer-motion@11.18.2/dist/framer-motion.js',
  'lucide@0.468.0/dist/umd/lucide.min.js',
  'peerjs@1.5.5/dist/peerjs.min.js',
]
const scripts = cdn
  ? urls.map((u) => '<script defer src="https://cdn.jsdelivr.net/npm/' + u + '"></script>').join('\n')
  : ''
writeFileSync(
  'out/index.html',
  `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Copa Musical</title><meta name="theme-color" content="#0b0e14"><meta name="description" content="Compare videoclipes, vote com os amigos e decida a campeã.">
<link rel="icon" href="./mark.svg"><link rel="stylesheet" href="./copa.css?v=${revision}">
${scripts}
<script defer src="./copa.js?v=${revision}"></script>
</head><body><div id="root"><div class="centerPage"><strong>Copa Musical</strong><small>Carregando o torneio…</small></div></div><noscript>Ative o JavaScript para jogar.</noscript></body></html>`,
)
for (const file of ['mark.svg', 'copa-musical/index.html']) copyFileSync('public/' + file, 'out/' + file)
writeFileSync('out/.nojekyll', '')
console.log('Pages gerado em', folder)
