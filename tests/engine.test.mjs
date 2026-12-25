import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRoom, DEFAULTS, HOST, transition, keyFor, visibleRoom, podium } from '../src/engine.ts'
import {
  links,
  makeTrack,
  chorus,
  seconds,
  parseCSV,
  exportCSV,
  spotify,
  youtube,
} from '../src/import.ts'
const catalog = JSON.parse(readFileSync(new URL('../src/catalog.json', import.meta.url)))
const tracks = catalog.map((v) => makeTrack(...v))
function room(n = 8, opt = {}) {
  const all = Array.from({ length: n }, (_, i) => ({ ...tracks[i % 128], id: 'id' + i }))
  return createRoom(all, { ...DEFAULTS, shuffle: false, ...opt }, 'Heitor', '#ffcf5b')
}
const begin = (r) => transition(r, { type: 'start' }, 0)
const guest = (r, id = 'x') =>
  transition(r, { type: 'join', person: { id, name: 'Amigo', color: '#fff', online: true } })
function vote(r, side = 'a', person = HOST, now = 10) {
  const m = r.matches[r.index]
  return transition(r, { type: 'vote', track: m[side], key: keyFor(m), person }, now)
}
test('catálogo com as 128 posições e IDs próprios', () => {
  assert.equal(tracks.length, 128)
  assert.equal(new Set(tracks.map((t) => t.id)).size, 128)
  assert.ok(
    tracks.every(
      (t) =>
        /^[A-Za-z0-9]{22}$/.test(t.spotifyTrackId) &&
        t.durationSeconds > 0 &&
        youtube(t.youtubeVideoId) === t.youtubeVideoId &&
        t.youtubeVideoId.length === 11,
    ),
  )
})
for (const n of [2, 3, 5, 6, 7, 8, 9, 13, 16, 17, 31, 32, 33, 64, 65, 99, 127, 128, 129, 254, 512]) {
  test('Final completa com ' + n + ' músicas', () => {
    let r = begin(room(n)),
      i = 0
    while (r.stage !== 'done') {
      const m = r.matches[r.index]
      assert.ok(m.a && m.b && m.a !== m.b && !m.winner)
      r = vote(r, i % 2 ? 'a' : 'b')
      assert.equal(r.stage, 'result')
      r = transition(r, { type: 'advance' })
      assert.ok(++i <= n)
    }
    assert.equal(i, n - 1)
    const p = podium(r)
    assert.ok(r.tracks.some((t) => t.id === p.winner))
    assert.notEqual(p.winner, p.second)
    assert.ok(r.matches.every((m) => m.winner))
    if (n >= 4) assert.equal(p.semis.length, 2)
  })
}
test('sigilo, troca e resultado com voto de Minerva', () => {
  const r = begin(guest(room()))
  const first = vote(r)
  assert.deepEqual(visibleRoom(first, 'x').ballots, {})
  assert.ok(!JSON.stringify(visibleRoom(first, 'x').matches).includes('result'))
  assert.deepEqual(visibleRoom(first, 'x').voted, [HOST])
  const second = vote(first, 'b')
  assert.deepEqual(second.voted, [HOST])
  const end = vote(second, 'a', 'x')
  assert.equal(end.matches[0].winner, end.matches[0].b)
  assert.equal(end.matches[0].decision, 'host')
  assert.equal(Object.keys(end.matches[0].result).length, 2)
})
test('timer, avanço em quatro segundos e voto atrasado', () => {
  const r = begin(guest(room(8, { timer: 15, auto: true })))
  const end = vote(vote(r), 'b', 'x', 15010)
  assert.equal(end.matches[0].winner, end.matches[0].a)
  assert.equal(end.deadline, 19010)
  assert.equal(transition(end, { type: 'clock' }, 19009).index, 0)
  const next = transition(end, { type: 'clock' }, 19010)
  assert.equal(next.index, 1)
  assert.deepEqual(next.ballots, {})
  assert.equal(
    transition(next, { type: 'vote', person: HOST, track: next.matches[1].a, key: '0-1' }),
    next,
  )
})
test('nova votação recebe 15 segundos, empate persistente exige decisão', () => {
  let r = begin(guest(room(8, { tie: 'revote' })))
  r = vote(vote(r), 'b', 'x')
  assert.equal(r.stage, 'vote')
  assert.equal(r.deadline, 15010)
  assert.deepEqual(r.ballots, {})
  r = vote(vote(r), 'b', 'x')
  assert.equal(r.stage, 'tie')
  assert.equal(transition(r, { type: 'decide', track: r.matches[0].a }).stage, 'result')
})
test('roleta única, desligamento e reconexão', () => {
  const r = begin(guest(room(8, { tie: 'wheel' })))
  const end = transition(r, { type: 'reveal' }, 0, () => 0.75)
  assert.equal(end.matches[0].winner, end.matches[0].b)
  const left = transition(vote(r), { type: 'leave', id: 'x' })
  assert.equal(left.stage, 'result')
  assert.equal(guest(left).players.length, 2)
})
test('refrão persistente e estatísticas', () => {
  let r = begin(guest(room(2)))
  r = transition(r, { type: 'edit', track: { ...r.tracks[0], chorusStartSeconds: 13 } })
  const end = transition(vote(vote(r), 'b', 'x'), { type: 'advance' })
  assert.equal(end.tracks[0].chorusStartSeconds, 13)
  assert.equal(podium(end).against[0].id, 'x')
  assert.equal(podium(end).pct(podium(end).tight), 0)
})
test('Exportify, idioma, BOM, aspas, quebras, links, duração e tempo', () => {
  assert.deepEqual([chorus(0), chorus(27), chorus(202), chorus(802)], [45, 30, 61, 75])
  assert.equal(seconds('01:60'), null)
  assert.equal(seconds('00:00'), 0)
  const t = tracks[0]
  const text =
    '\uFEFFTrack URI;Track Name;Artist Name(s);Duration (ms)\r\nspotify:track:' +
    t.id +
    ';"a; ""b""";"um, dois\ntrês";181200'
  assert.equal(parseCSV(text)[0].title, 'a; "b"')
  assert.equal(parseCSV(text)[0].durationSeconds, 181)
  assert.deepEqual(parseCSV(exportCSV(tracks)), tracks)
  assert.equal(
    links('https://youtu.be/' + t.youtubeVideoId + ' | Minha música | Artista | 00:02')[0]
      .chorusStartSeconds,
    2,
  )
  assert.equal(
    youtube('https://www.youtube.com/watch?x=2&v=' + t.youtubeVideoId + '&t=123'),
    t.youtubeVideoId,
  )
  assert.equal(youtube('https://music.youtube.com/watch?v=' + t.youtubeVideoId), t.youtubeVideoId)
  assert.equal(spotify('https://open.spotify.com/intl-pt/track/' + t.id + '?si=00'), t.id)
  assert.throws(() => links('inválido'))
})
