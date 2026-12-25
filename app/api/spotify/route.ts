import { bounded, response, fail } from '../common'
import { spotify, makeTrack, unique } from '../../../src/import'
import type { Track } from '../../../src/engine'
export const dynamic = 'force-dynamic'
type Song = {
  id?: string
  name: string
  type: string
  artists?: { name: string }[]
  duration_ms: number
  album?: { images?: { url: string }[] }
}
export async function GET(req: Request) {
  const id = spotify(new URL(req.url).searchParams.get('url') || '', 'playlist')
  if (!id) return fail('Informe uma URL de playlist do Spotify.')
  const { SPOTIFY_CLIENT_ID: client, SPOTIFY_CLIENT_SECRET: secret } = process.env
  if (!client || !secret)
    return fail('Credenciais Spotify ausentes. Use a lista salva, o CSV ou os links.', 503)
  try {
    const token = await bounded('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: {
        Authorization: 'Basic ' + Buffer.from(client + ':' + secret).toString('base64'),
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
    })
    if (!token.ok) return fail('O Spotify recusou as credenciais.', 502)
    const headers = { Authorization: 'Bearer ' + (await token.json()).access_token }
    let endpoint = 'items',
      offset = 0,
      more = true,
      skipped = 0
    const tracks: Track[] = []
    while (more) {
      const res = await bounded(
        'https://api.spotify.com/v1/playlists/' + id + '/' + endpoint + '?limit=50&offset=' + offset,
        { headers },
      )
      if ([400, 404].includes(res.status) && endpoint === 'items' && !offset) {
        endpoint = 'tracks'
        continue
      }
      if (!res.ok)
        return fail('O Spotify não liberou a playlist (' + res.status + '). Use o CSV Exportify.', 502)
      const page = await res.json()
      if (!Array.isArray(page.items)) return fail('Playlist indisponível para esta aplicação.', 502)
      for (const entry of page.items) {
        const song: Song = entry?.item ?? entry?.track
        if (!song?.id || song.type !== 'track' || entry?.is_local) {
          skipped++
          continue
        }
        const t = makeTrack(
          song.id,
          song.name,
          song.artists?.map((a) => a.name).join(', ') || '',
          Math.round(song.duration_ms / 1000),
          '',
        )
        t.cover = song.album?.images?.[1]?.url || song.album?.images?.[0]?.url
        tracks.push(t)
      }
      offset += page.items.length
      more = !!page.next && page.items.length > 0
    }
    return response({ tracks: unique(tracks), skipped })
  } catch {
    return fail('Tempo esgotado ou falha no Spotify. Importe o CSV.', 502)
  }
}
