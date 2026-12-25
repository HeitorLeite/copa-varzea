import { test } from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { PLAYLIST } from '../src/import.ts'

// Exercita os Route Handlers com respostas em memória, inclusive em máquinas sem chaves.
async function handler(name) {
  const { outputFiles } = await build({
    entryPoints: ['app/api/' + name + '/route.ts'],
    bundle: true,
    platform: 'node',
    format: 'esm',
    write: false,
  })
  return import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))
}
function setup(t) {
  const initial = globalThis.fetch
  const keys = ['YOUTUBE_API_KEY', 'SPOTIFY_CLIENT_ID', 'SPOTIFY_CLIENT_SECRET']
  const values = keys.map((k) => process.env[k])
  for (const k of keys) delete process.env[k]
  globalThis.fetch = () => {
    throw Error('Teste sem rede')
  }
  t.after(() => {
    globalThis.fetch = initial
    keys.forEach((key, i) => {
      if (values[i] === undefined) delete process.env[key]
      else process.env[key] = values[i]
    })
  })
}
const request = (path, params = {}) =>
  new Request('http://localhost/api/' + path + '?' + new URLSearchParams(params))
test('rotas sem chave não expõem segredos e permitem CSV', async (t) => {
  setup(t)
  const cfg = await handler('config')
  assert.deepEqual(await cfg.GET().json(), { youtube: false, spotify: false })
  const spotify = await handler('spotify'),
    youtube = await handler('youtube'),
    csv = await handler('csv')
  assert.equal((await spotify.GET(request('spotify', { url: PLAYLIST }))).status, 503)
  assert.equal((await youtube.GET(request('youtube', { q: 'teste' }))).status, 503)
  const data = await csv.POST(
    new Request('http://localhost/api/csv', {
      method: 'POST',
      body: 'Track Name,Artist Name(s),Duration (ms),Track URI\nFaixa,Artista,180000,spotify:track:7qiZfU4dY1lWllzX7mPBI3',
    }),
  )
  assert.equal((await data.json()).tracks[0].chorusStartSeconds, 54)
})
test('Spotify pagina 128 posições, faz uma autenticação e ignora itens indisponíveis', async (t) => {
  setup(t)
  const spotify = await handler('spotify')
  process.env.SPOTIFY_CLIENT_ID = 'exemplo'
  process.env.SPOTIFY_CLIENT_SECRET = 'somente-teste'
  const offsets = []
  let grant = 0
  globalThis.fetch = async (url, init) => {
    if (url === 'https://accounts.spotify.com/api/token') {
      grant++
      assert.equal(init.body, 'grant_type=client_credentials')
      assert.equal(
        init.headers.Authorization,
        'Basic ' + Buffer.from('exemplo:somente-teste').toString('base64'),
      )
      return Response.json({ access_token: 'teste' })
    }
    const parsed = new URL(url)
    assert.equal(parsed.hostname, 'api.spotify.com')
    assert.equal(init.headers.Authorization, 'Bearer teste')
    const offset = Number(parsed.searchParams.get('offset'))
    offsets.push(offset)
    const items = Array.from({ length: Math.min(50, 129 - offset) }, (_, i) =>
      offset + i === 128
        ? { item: null }
        : {
            item: {
              id: String(offset + i).padStart(22, '0'),
              type: 'track',
              name: 'Faixa ' + (i + offset),
              duration_ms: 150000,
              artists: [{ name: 'A' }, { name: 'B' }],
              album: { images: [{ url: 'imagem' }] },
            },
          },
    )
    return Response.json({ items, next: offset < 100 ? 'continua' : null })
  }
  const data = await (await spotify.GET(request('spotify', { url: PLAYLIST }))).json()
  assert.equal(grant, 1)
  assert.deepEqual(offsets, [0, 50, 100])
  assert.equal(data.tracks.length, 128)
  assert.equal(data.tracks[127].artist, 'A, B')
  assert.equal(data.tracks[127].cover, 'imagem')
  assert.equal(data.skipped, 1)
  assert.ok(!JSON.stringify(data).includes('somente-teste'))
})
test('YouTube consulta somente vídeos incorporáveis e reutiliza o ID sugerido', async (t) => {
  setup(t)
  process.env.YOUTUBE_API_KEY = 'chave-ficticia'
  let calls = 0
  globalThis.fetch = async (url) => {
    calls++
    const api = new URL(url)
    assert.equal(api.pathname, '/youtube/v3/search')
    assert.equal(api.hostname, 'www.googleapis.com')
    assert.equal(api.searchParams.get('videoEmbeddable'), 'true')
    assert.equal(api.searchParams.get('type'), 'video')
    return Response.json({
      items: [
        { id: { videoId: 'JGwWNGJdvx8' }, snippet: { title: 'Vídeo oficial', channelTitle: 'Artista' } },
      ],
    })
  }
  const youtube = await handler('youtube')
  for (let i = 0; i < 2; i++) {
    const data = await (await youtube.GET(request('youtube', { q: 'Título e artista' }))).json()
    assert.equal(data.youtubeVideoId, 'JGwWNGJdvx8')
    assert.ok(!JSON.stringify(data).includes('chave-ficticia'))
  }
  assert.equal(calls, 1)
})
