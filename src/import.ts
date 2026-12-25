import type { Track } from './engine'
export const PLAYLIST = 'https://open.spotify.com/playlist/1W2H5h8wnTzA1VvW6OKilT?si=c3caf7da453446eb'
export const chorus = (durationSeconds: number) =>
  durationSeconds > 0 ? Math.min(75, Math.max(30, Math.round(durationSeconds * 0.3))) : 45
export const time = (n: number) =>
  String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(Math.floor(n % 60)).padStart(2, '0')
export function seconds(v: string) {
  const m = v.trim().match(/^(\d{1,4}):([0-5]\d)$/)
  return m ? Number(m[1]) * 60 + Number(m[2]) : null
}
export function youtube(text: string) {
  return (
    text.trim().match(/^(?:[a-zA-Z0-9_-]{11})$/)?.[0] ||
    text.match(
      /(?:^|[\s/])(?:www\.|m\.|music\.)?(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^\s#]*?&)?v=|embed\/|shorts\/|live\/))([A-Za-z0-9_-]{11})(?![\w-])/i,
    )?.[1] ||
    ''
  )
}
export function spotify(s: string, type: 'playlist' | 'track' = 'track') {
  return (
    s.match(
      new RegExp(
        '(?:open\\.spotify\\.com/(?:intl-[a-zA-Z-]+/)?(?:embed/)?' +
          type +
          '/|spotify:' +
          type +
          ':)([a-zA-Z0-9]{22})(?![a-zA-Z0-9])',
      ),
    )?.[1] || ''
  )
}
export function makeTrack(
  sp: string,
  title: string,
  artist: string,
  duration: number,
  yt: string,
  id?: string,
): Track {
  return {
    id: id || sp || yt,
    spotifyTrackId: sp,
    title: title.trim().slice(0, 240) || 'Faixa ' + (sp || yt),
    artist: artist.trim().slice(0, 320) || 'Artista não informado',
    durationSeconds: duration,
    chorusStartSeconds: chorus(duration),
    youtubeVideoId: yt,
  }
}
export function links(raw: string) {
  const result: Track[] = []
  for (const l of raw.trim().split(/\r?\n/)) {
    const [urls, title = '', artist = '', stamp = ''] = l.split('|').map((x) => x.trim())
    if (!urls) continue
    const sp = spotify(urls),
      yt = youtube(urls) || urls.split(/\s+/).map(youtube).find(Boolean) || ''
    if (!sp && !yt)
      throw Error(
        'Link inválido na linha ' + (result.length + 1) + '. Cole uma faixa ou vídeo por linha.',
      )
    const t = makeTrack(sp, title, artist, 0, yt)
    t.chorusStartSeconds = seconds(stamp) ?? 45
    result.push(t)
  }
  return unique(result)
}
export function unique(items: Track[]) {
  const seen = new Map<string, number>()
  return items.map((t) => {
    const n = (seen.get(t.id) || 0) + 1
    seen.set(t.id, n)
    return n === 1 ? t : { ...t, id: t.id + '_' + n }
  })
}
// CSV com aspas duplas, quebras de linha, BOM e delimitadores regionais.
export function parseCSV(source: string) {
  const raw = source.replace(/^\uFEFF/, '').trim()
  if (!raw) return []
  const first = raw.split(/\r?\n/)[0]
  if (spotify(first) || youtube(first.split('|')[0])) return links(raw)
  const sep = [';', ',', '\t'].sort((a, b) => first.split(b).length - first.split(a).length)[0]
  let field = '',
    quoted = false,
    row: string[] = []
  const rows: string[][] = []
  for (let i = 0; i <= raw.length; i++) {
    const c = raw[i] ?? '\n'
    if (c === '"') {
      if (quoted && raw[i + 1] === '"') {
        field += '"'
        i++
      } else quoted = !quoted
    } else if (!quoted && (c === sep || c === '\n')) {
      row.push(field.trim())
      field = ''
      if (c === '\n') {
        if (row.some(Boolean)) rows.push(row)
        row = []
      }
    } else if (c !== '\r') field += c
  }
  if (quoted) throw Error('Aspas não fechadas no CSV.')
  const norm = (s: string) =>
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
  const keys = (rows.shift() || []).map(norm)
  return unique(
    rows.map((line, i) => {
      const get = (...names: string[]) => line[keys.findIndex((k) => names.includes(k))] || ''
      const sp =
        spotify(get('track uri', 'link spotify', 'spotify url', 'track url')) ||
        get('spotifytrackid').match(/^[A-Za-z0-9]{22}$/)?.[0] ||
        ''
      const yt = youtube(
        get('url do youtube', 'youtube', 'youtubevideoid', 'youtube url', 'link youtube', 'video id'),
      )
      if (!sp && !yt) throw Error('Linha ' + (i + 2) + ' sem Track URI ou vídeo válido.')
      const duration = Math.max(
        0,
        Math.round(Number(get('duration (ms)', 'duracao (ms)')) / 1000) ||
          Number(get('durationseconds')) ||
          0,
      )
      const t = makeTrack(
        sp,
        get('track name', 'titulo', 'musica', 'title'),
        get('artist name(s)', 'artistas', 'artista', 'artist'),
        duration,
        yt,
      )
      const stamp = get('inicio do refrao (mm:ss)', 'refrao', 'chorusstartseconds')
      if (stamp)
        t.chorusStartSeconds =
          seconds(stamp) ?? (/^\d+$/.test(stamp) ? Number(stamp) : t.chorusStartSeconds)
      return t
    }),
  )
}
export function exportCSV(items: Track[]) {
  const quote = (s: string) => '"' + s.replace(/^[=+@\-\t\r]/, "'$&").replaceAll('"', '""') + '"'
  return (
    '\uFEFFTrack URI,Track Name,Artist Name(s),Duration (ms),URL do YouTube,Início do refrão (mm:ss)\r\n' +
    items
      .map((t) =>
        [
          t.spotifyTrackId ? 'spotify:track:' + t.spotifyTrackId : '',
          t.title,
          t.artist,
          String(t.durationSeconds * 1000),
          t.youtubeVideoId ? 'https://youtu.be/' + t.youtubeVideoId : '',
          time(t.chorusStartSeconds),
        ]
          .map(quote)
          .join(','),
      )
      .join('\r\n')
  )
}
