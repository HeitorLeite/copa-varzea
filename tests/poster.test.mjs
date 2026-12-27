import { test } from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { createRoom, DEFAULTS, HOST, keyFor, transition } from '../src/engine.ts'

const { outputFiles } = await build({
  entryPoints: ['src/poster.ts'],
  bundle: true,
  format: 'esm',
  write: false,
})
const { recap, drawPoster, palettes } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
)

function finish(n) {
  const tracks = Array.from({ length: n }, (_, i) => ({
    id: 't' + i,
    title: 'Música ' + i,
    artist: 'Artista ' + i,
    durationSeconds: 120,
    chorusStartSeconds: 30,
  }))
  let room = createRoom(tracks, { ...DEFAULTS, shuffle: false }, 'Nome privado', '#fff')
  room = transition(room, { type: 'start' })
  while (room.stage === 'vote') {
    const m = room.matches[room.index]
    room = transition(room, { type: 'vote', person: HOST, key: keyFor(m), track: m.b })
    room = transition(room, { type: 'advance' })
  }
  assert.equal(room.stage, 'done')
  return room
}

test('pódio conta só confrontos disputados e respeita o lado da vencedora', () => {
  for (const n of [2, 3, 5, 8, 128]) {
    const room = finish(n)
    const info = recap(room)
    assert.equal(info.tracks.length, Math.min(4, n))
    assert.equal(info.duels, n - 1)
    assert.equal(info.votes, n - 1)
    assert.equal(info.score, '1 × 0')
    assert.equal(info.tracks[0].id, room.matches.at(-1).b)
    if (n === 128) assert.equal(info.wins, 7)
    if (n === 3) assert.equal(info.wins, 1)
    assert.ok(!JSON.stringify(info).includes('Nome privado'))
  }
})

test('arte sem capas tem placar, estatísticas e dois terceiros lugares em todos os formatos', (t) => {
  const room = finish(128)
  const info = recap(room)
  info.tracks[0].title = 'Uma música com um título longo '.repeat(6)
  const labels = []
  const ctx = new Proxy(
    {
      createImageData: () => ({ data: new Uint8ClampedArray(4) }),
      createRadialGradient: gradient,
      createLinearGradient: gradient,
      createConicGradient: gradient,
      measureText: (s) => ({
        width: s.length * 28,
        actualBoundingBoxLeft: 0,
        actualBoundingBoxRight: 800,
        actualBoundingBoxAscent: 170,
      }),
      fillText: (s) => labels.push(s),
    },
    { get: (o, k) => o[k] ?? (() => {}) },
  )
  function gradient() {
    return { addColorStop() {} }
  }
  globalThis.document = {
    createElement: () => ({
      getContext() {
        ctx.canvas = this
        return ctx
      },
    }),
  }
  t.after(() => {
    delete globalThis.document
  })
  for (const palette of palettes) {
    for (const story of [false, true]) {
      labels.length = 0
      const canvas = drawPoster(info, story, palette, new Map())
      assert.deepEqual([canvas.width, canvas.height], [1080, story ? 1920 : 1350])
      assert.ok(labels.includes('CAMPEÃ') && labels.includes('127') && labels.includes(info.score))
      assert.equal(labels.filter((x) => x === '3º').length, 2)
      assert.ok(!labels.includes(room.code))
    }
  }
})
