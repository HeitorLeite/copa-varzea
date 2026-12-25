export type Track = {
  id: string
  title: string
  artist: string
  durationSeconds: number
  cover?: string
  spotifyTrackId?: string
  youtubeVideoId?: string
  chorusStartSeconds: number
}
export type Settings = {
  size: number
  timer: number
  tie: 'host' | 'wheel' | 'revote'
  auto: boolean
  sync: boolean
  shuffle: boolean
}
export const DEFAULTS: Settings = {
  size: 0,
  timer: 0,
  tie: 'host',
  auto: false,
  sync: true,
  shuffle: true,
}
export const COLORS = ['#4bdbff', '#fb76b5', '#ffcd63', '#55e3a4', '#ad93ff', '#ff905b']
export type Person = { id: string; name: string; color: string; online: boolean }
export type Ballot = Record<string, string>
export type Match = {
  id: number
  round: number
  number: number
  a: string
  b: string
  winner?: string
  bye?: boolean
  result?: Ballot
  decision?: 'host' | 'wheel'
  attempt: number
}
export type Room = {
  code: string
  settings: Settings
  tracks: Track[]
  players: Person[]
  matches: Match[]
  index: number
  stage: 'lobby' | 'vote' | 'tie' | 'result' | 'done'
  deadline: number
  ballots: Ballot
  voted: string[]
  revision: number
}
export const HOST = 'host'
export const keyFor = (m: Match) => m.id + '-' + m.attempt
export const labels: Record<number, string> = {
  2: 'Grande final',
  4: 'Semifinal',
  8: 'Quartas de final',
  16: 'Oitavas de final',
}
export const phase = (n: number) => labels[n] || 'Fase de ' + n
export const sizeFor = (n: number) => 2 ** Math.ceil(Math.log2(Math.max(2, n)))
export const rounds = (n: number) =>
  Array.from({ length: Math.log2(sizeFor(n)) }, (_, i) => sizeFor(n) / 2 ** i)
export const code = () =>
  Array.from(
    crypto.getRandomValues(new Uint8Array(6)),
    (n) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[n % 32],
  ).join('')
export function shuffled<T>(list: T[], random = Math.random) {
  const out = list.slice()
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}
export function createRoom(tracks: Track[], settings: Settings, name: string, color: string): Room {
  if (
    tracks.length < 2 ||
    tracks.length > 512 ||
    new Set(tracks.map((t) => t.id)).size !== tracks.length
  )
    throw Error('Escolha de 2 a 512 faixas com identificadores próprios.')
  const selected = (settings.shuffle ? shuffled(tracks) : tracks).slice(
    0,
    settings.size || tracks.length,
  )
  const n = sizeFor(selected.length),
    skips = n - selected.length,
    matches: Match[] = []
  let i = 0
  for (const round of rounds(n)) {
    for (let j = 0; j < round / 2; j++) {
      const bye =
        round === n && Math.floor(((j + 1) * skips) / (n / 2)) !== Math.floor((j * skips) / (n / 2))
      const a = round === n ? selected[i++].id : '',
        b = round === n && !bye ? selected[i++].id : ''
      matches.push({
        id: matches.length,
        round,
        number: j + 1,
        a,
        b,
        bye,
        attempt: 1,
        ...(bye ? { winner: a } : {}),
      })
    }
  }
  matches.filter((m) => m.bye).forEach((m) => seed(matches, m))
  return {
    code: code(),
    settings,
    tracks: selected,
    players: [{ id: HOST, name, color, online: true }],
    matches,
    index: matches.findIndex((m) => !m.bye),
    stage: 'lobby',
    deadline: 0,
    ballots: {},
    voted: [],
    revision: 0,
  }
}
function seed(ms: Match[], m: Match) {
  if (m.round === 2 || !m.winner) return
  const next = ms.find((x) => x.round === m.round / 2 && x.number === Math.ceil(m.number / 2))!
  next[m.number % 2 ? 'a' : 'b'] = m.winner
}
function startVote(room: Room, now: number, repeat = false): Room {
  const seconds = repeat ? 15 : room.settings.timer
  return { ...room, stage: 'vote', ballots: {}, voted: [], deadline: seconds ? now + seconds * 1000 : 0 }
}
export const everyone = (r: Room) =>
  r.players.filter((p) => p.online).every((p) => r.voted.includes(p.id))
export function count(v: Ballot, id: string) {
  return Object.values(v).filter((x) => x === id).length
}
function finish(r: Room, winner: string, now: number, decision?: Match['decision']): Room {
  const matches = r.matches.map((m) => ({ ...m })),
    m = matches[r.index]
  m.result = r.ballots
  m.winner = winner
  m.decision = decision
  seed(matches, m)
  return {
    ...r,
    matches,
    stage: 'result',
    deadline: r.settings.auto ? now + (decision === 'wheel' ? 6800 : 4000) : 0,
  }
}
function reveal(r: Room, now: number, random: () => number): Room {
  const m = r.matches[r.index],
    a = count(r.ballots, m.a),
    b = count(r.ballots, m.b)
  if (a !== b) return finish(r, a > b ? m.a : m.b, now)
  if (r.settings.tie === 'wheel') return finish(r, random() < 0.5 ? m.a : m.b, now, 'wheel')
  if (r.settings.tie === 'host' && r.ballots[HOST]) return finish(r, r.ballots[HOST], now, 'host')
  // Um empate persistente na segunda tentativa vai à decisão do anfitrião.
  if (r.settings.tie === 'revote' && m.attempt === 1 && a + b > 0) {
    const matches = r.matches.slice()
    matches[r.index] = { ...m, attempt: m.attempt + 1 }
    return startVote({ ...r, matches }, now, true)
  }
  return { ...r, stage: 'tie', deadline: 0 }
}
export type Action =
  | { type: 'start' | 'reveal' | 'advance' | 'clock' | 'sync' | 'auto' }
  | { type: 'vote'; person: string; track: string; key: string }
  | { type: 'decide'; track: string }
  | { type: 'edit'; track: Track }
  | { type: 'join'; person: Person }
  | { type: 'leave'; id: string }
export function transition(r: Room, action: Action, now = Date.now(), random = Math.random): Room {
  const m = r.matches[r.index]
  switch (action.type) {
    case 'join': {
      const old = r.players.find((p) => p.id === action.person.id)
      if (old)
        return {
          ...r,
          players: r.players.map((p) => (p === old ? { ...action.person, online: true } : p)),
        }
      return { ...r, players: [...r.players, action.person] }
    }
    case 'leave': {
      const room = {
        ...r,
        players: r.players.map((p) => (p.id === action.id ? { ...p, online: false } : p)),
      }
      return room.stage === 'vote' && everyone(room) ? reveal(room, now, random) : room
    }
    case 'edit':
      return { ...r, tracks: r.tracks.map((t) => (t.id === action.track.id ? action.track : t)) }
    case 'sync':
      return { ...r, settings: { ...r.settings, sync: !r.settings.sync } }
    case 'auto':
      return {
        ...r,
        settings: { ...r.settings, auto: !r.settings.auto },
        deadline: r.stage === 'result' ? (r.settings.auto ? 0 : now + 4000) : r.deadline,
      }
    case 'start':
      return r.stage === 'lobby' ? startVote(r, now) : r
    case 'vote': {
      if (
        r.stage !== 'vote' ||
        action.key !== keyFor(m) ||
        ![m.a, m.b].includes(action.track) ||
        !r.players.some((p) => p.id === action.person && p.online)
      )
        return r
      if (r.deadline && now >= r.deadline) return reveal(r, now, random)
      const ballots = { ...r.ballots, [action.person]: action.track }
      const room = { ...r, ballots, voted: Object.keys(ballots) }
      return everyone(room) ? reveal(room, now, random) : room
    }
    case 'clock':
      if (!r.deadline || now < r.deadline) return r
      if (r.stage === 'vote') return reveal(r, now, random)
      return r.stage === 'result' ? transition(r, { type: 'advance' }, now) : r
    case 'reveal':
      return r.stage === 'vote' ? reveal(r, now, random) : r
    case 'decide':
      return r.stage === 'tie' && [m.a, m.b].includes(action.track)
        ? finish(r, action.track, now, 'host')
        : r
    case 'advance': {
      if (r.stage !== 'result') return r
      const i = r.matches.findIndex((x) => !x.winner)
      return i < 0 ? { ...r, stage: 'done', deadline: 0 } : startVote({ ...r, index: i }, now)
    }
  }
}
export function visibleRoom(r: Room, id: string): Room {
  return r.stage === 'vote' ? { ...r, ballots: r.ballots[id] ? { [id]: r.ballots[id] } : {} } : r
}
export function podium(r: Room) {
  const final = r.matches.at(-1)!
  const played = r.matches.filter((m) => m.winner && !m.bye && m.result)
  const loser = (m: Match) => (m.winner === m.a ? m.b : m.a)
  const diff = (m: Match) => Math.abs(count(m.result!, m.a) - count(m.result!, m.b))
  const pct = (m: Match) => (100 * diff(m)) / Math.max(1, Object.keys(m.result!).length)
  const withVotes = played.filter((m) => Object.keys(m.result!).length)
  const against = r.players
    .map((p) => ({ ...p, total: played.filter((m) => m.result![p.id] === loser(m)).length }))
    .sort((a, b) => b.total - a.total)
  return {
    winner: final.winner!,
    second: loser(final),
    semis: played.filter((m) => m.round === 4).map(loser),
    tight: [...withVotes].sort((a, b) => diff(a) - diff(b))[0],
    landslide: [...withVotes].sort((a, b) => pct(b) - pct(a))[0],
    against: against.filter((p) => p.total === against[0].total && p.total > 0),
    pct,
  }
}
