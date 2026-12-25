import { response } from '../common'
export const dynamic = 'force-dynamic'
export function GET() {
  return response({
    youtube: !!process.env.YOUTUBE_API_KEY,
    spotify: !!(process.env.SPOTIFY_CLIENT_ID && process.env.SPOTIFY_CLIENT_SECRET),
  })
}
