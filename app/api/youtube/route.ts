import { bounded, response, fail } from '../common'
export const dynamic = 'force-dynamic'
const cache = new Map<string, { at: number; youtubeVideoId: string }>()
export async function GET(req: Request) {
  const key = process.env.YOUTUBE_API_KEY,
    q = new URL(req.url).searchParams.get('q')?.trim().slice(0, 190)
  if (!key) return fail('Busca automática desativada. Cole um link do YouTube.', 503)
  if (!q) return fail('Informe o título e artista.')
  const hit = cache.get(q)
  if (hit && Date.now() - hit.at < 86400000) return response(hit)
  try {
    const params = new URLSearchParams({
      part: 'snippet',
      type: 'video',
      videoEmbeddable: 'true',
      videoSyndicated: 'true',
      maxResults: '5',
      q: q + ' official',
      regionCode: 'BR',
      key,
    })
    const res = await bounded('https://www.googleapis.com/youtube/v3/search?' + params)
    if (!res.ok) return fail('Verifique a chave e a cota da YouTube Data API.', 502)
    const items = (await res.json()).items || []
    const video =
      items.find((v: { snippet: { channelTitle: string; title: string } }) =>
        /VEVO| - Topic|Oficial|Official/i.test(v.snippet.channelTitle + ' ' + v.snippet.title),
      ) || items[0]
    const youtubeVideoId = video?.id?.videoId
    if (!youtubeVideoId) return fail('Nenhum vídeo incorporável encontrado.', 404)
    const data = { at: Date.now(), youtubeVideoId }
    if (cache.size > 1000) cache.clear()
    cache.set(q, data)
    return response(data)
  } catch {
    return fail('Não foi possível consultar o YouTube.', 502)
  }
}
