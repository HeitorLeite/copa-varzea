import type { Track } from './engine'
import catalog from './catalog.json'
import { makeTrack } from './import'
export const library: Track[] = catalog.map((row) =>
  makeTrack(String(row[0]), String(row[1]), String(row[2]), Number(row[3]), String(row[4])),
)
export const demo: Track[] = [
  makeTrack('7qiZfU4dY1lWllzX7mPBI3', 'Shape of You', 'Ed Sheeran', 234, 'JGwWNGJdvx8'),
  makeTrack('0VjIjW4GlUZAMYd2vXMi3b', 'Blinding Lights', 'The Weeknd', 200, '4NRXx6U8ABQ'),
  makeTrack('0DiWol3AO6WpXZgp0goxAV', 'Viva La Vida', 'Coldplay', 242, 'dvgZkm1xWPE'),
  makeTrack('003vvx7Niy0yvhvHt4a68B', 'Mr. Brightside', 'The Killers', 222, 'gGdGFtwCNBE'),
  makeTrack('32OlwWuMpZ6b0aN2RZOeMS', 'Uptown Funk', 'Mark Ronson, Bruno Mars', 269, 'OPf0YbXqDm0'),
  makeTrack('5nujrmhLynf4yMoMtj8AQF', 'Rolling in the Deep', 'Adele', 228, 'rYEDA3JcQqw'),
  makeTrack('2Fxmhks0bxGSBdJ92vM42m', 'bad guy', 'Billie Eilish', 194, 'DyDfgMOUjCI'),
  makeTrack('1mea3bSkSGXuIRvnydlB5b', 'Fix You', 'Coldplay', 295, 'k4V3Mo61fJM'),
]
export const catalogue = [...library, ...demo]
export function read<T>(key: string, otherwise: T): T {
  try {
    return JSON.parse(localStorage.getItem('cm3:' + key) || 'null') ?? otherwise
  } catch {
    return otherwise
  }
}
export function write(key: string, value: unknown) {
  try {
    localStorage.setItem('cm3:' + key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}
export function mergeKnown(items: Track[]) {
  const custom = read<Record<string, Track>>('edits', {})
  return items.map((t) => {
    const known = catalogue.find((v) =>
      t.spotifyTrackId ? v.spotifyTrackId === t.spotifyTrackId : v.youtubeVideoId === t.youtubeVideoId,
    )
    const old = custom[t.id] || custom[known?.id || '']
    const generic = t.title.startsWith('Faixa ')
    return {
      ...t,
      title: generic ? (old || known)?.title || t.title : t.title,
      artist: t.artist === 'Artista não informado' ? (old || known)?.artist || t.artist : t.artist,
      durationSeconds: t.durationSeconds || known?.durationSeconds || 0,
      youtubeVideoId: old?.youtubeVideoId || t.youtubeVideoId || known?.youtubeVideoId || '',
      chorusStartSeconds:
        old?.chorusStartSeconds ??
        (generic ? known?.chorusStartSeconds : undefined) ??
        t.chorusStartSeconds,
    }
  })
}
export function saveEdit(t: Track) {
  write('edits', { ...read('edits', {}), [t.id]: t })
}
export const apiOrigin = process.env.NEXT_PUBLIC_API_ORIGIN || ''
export const apiEnabled = !!apiOrigin || process.env.NEXT_PUBLIC_STATIC !== 'true'
export async function request(route: string, params: Record<string, string>) {
  if (!apiEnabled)
    throw Error('Esta página usa a lista salva. Para outra playlist, importe um CSV ou cole os links.')
  const res = await fetch(apiOrigin + '/api/' + route + '?' + new URLSearchParams(params), {
    signal: AbortSignal.timeout(35000),
  })
  if (!res.headers.get('Content-Type')?.includes('application/json'))
    throw Error('API indisponível. Use o CSV ou cole o link do vídeo.')
  const data = await res.json()
  if (!res.ok) throw Error(data.error || 'Falha na consulta.')
  return data
}
export const searchLink = (t: Track) =>
  'https://www.youtube.com/results?search_query=' +
  encodeURIComponent(t.title + ' ' + t.artist.split(',').slice(0, 2).join(' '))
