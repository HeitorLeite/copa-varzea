import { count, podium, type Room, type Track } from './engine'

export const palettes = [
  { name: 'Neon', ink: '#100b21', light: '#e0ff54', halo: '#7342ff', flare: '#ff4aa1' },
  { name: 'Solar', ink: '#250b18', light: '#ffe396', halo: '#fe4923', flare: '#ff75b4' },
  { name: 'Oceano', ink: '#051629', light: '#80ffec', halo: '#154eff', flare: '#49bdff' },
]
type Palette = (typeof palettes)[number]
type Context = CanvasRenderingContext2D
type Art = Map<string, HTMLImageElement>
const type = '"DM Sans", Arial, sans-serif'
const display = '"Barlow Condensed", Impact, Arial, sans-serif'
const tau = Math.PI * 2

// No room code, voter names or individual ballots are included in the artwork.
export function recap(r: Room) {
  const { winner, second, semis } = podium(r)
  const tracks = [winner, second, ...semis].map((id) => r.tracks.find((t) => t.id === id)!)
  const played = r.matches.filter((m) => !m.bye && m.winner && m.result)
  const final = r.matches.at(-1)!
  return {
    tracks,
    songs: r.tracks.length,
    people: r.players.length,
    wins: played.filter((m) => m.winner === winner).length,
    votes: played.reduce((n, m) => n + Object.keys(m.result!).length, 0),
    duels: played.length,
    score: count(final.result!, winner) + ' × ' + count(final.result!, second),
    decision: final.decision,
  }
}
export type Recap = ReturnType<typeof recap>

// Only readable artwork can be drawn onto an exportable canvas. The sleeve
// illustration below takes over if an image is missing, blocked or too slow.
function image(url: string) {
  return new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image()
    const timer = window.setTimeout(() => done(null), 1700)
    function done(value: HTMLImageElement | null) {
      clearTimeout(timer)
      img.onload = img.onerror = null
      resolve(value)
    }
    img.crossOrigin = 'anonymous'
    img.referrerPolicy = 'no-referrer'
    img.onload = () => done(img.naturalWidth >= 200 ? img : null)
    img.onerror = () => done(null)
    img.src = url
  })
}
export async function prepareArt(tracks: Track[]): Promise<Art> {
  const art: Art = new Map()
  const fonts = Promise.allSettled([
    document.fonts.load('italic 900 180px ' + display, 'CAMPEÃ'),
    document.fonts.load('900 85px ' + type),
    document.fonts.load('600 35px ' + type),
  ])
  await Promise.all([
    Promise.race([fonts, new Promise((resolve) => window.setTimeout(resolve, 1600))]),
    ...tracks.map(async (t, i) => {
      const urls: string[] = []
      if (t.cover && /^https:\/\/i\.scdn\.co\/image\/[a-z0-9]+$/i.test(t.cover)) urls.push(t.cover)
      if (t.youtubeVideoId && /^[\w-]{11}$/.test(t.youtubeVideoId)) {
        const root = 'https://i.ytimg.com/vi/' + t.youtubeVideoId + '/'
        if (!i) urls.push(root + 'maxresdefault.jpg')
        urls.push(root + 'hqdefault.jpg')
      }
      for (const url of urls) {
        const result = await image(url)
        if (result) {
          art.set(t.id, result)
          break
        }
      }
    }),
  ])
  return art
}

function disc(c: Context, x: number, y: number, r: number, paint: string) {
  c.fillStyle = paint
  c.beginPath()
  c.arc(x, y, r, 0, tau)
  c.fill()
}

function gleam(c: Context, x: number, y: number, r: number, paint: string, turn = 0) {
  c.save()
  c.translate(x, y)
  c.rotate(turn)
  c.scale(r * 0.72, r)
  c.fillStyle = paint
  c.beginPath()
  c.moveTo(0, -1)
  for (let i = 0; i < 4; i++) {
    c.bezierCurveTo(0.075, -0.24, 0.18, -0.1, 1, 0)
    c.rotate(Math.PI / 2)
  }
  c.fill()
  c.restore()
}

function glow(c: Context, x: number, y: number, r: number, color: string) {
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, color)
  g.addColorStop(1, color.slice(0, 7) + '00')
  c.fillStyle = g
  c.fillRect(x - r, y - r, r * 2, r * 2)
}

// A tiny repeating grain tile gives the flat gradients a screen-printed finish.
function grain(c: Context) {
  const tile = document.createElement('canvas')
  tile.width = tile.height = 160
  const t = tile.getContext('2d')!
  const pixels = t.createImageData(160, 160)
  let seed = 441
  for (let i = 0; i < pixels.data.length; i += 4) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = seed >>> 24
    pixels.data[i + 3] = 14
  }
  t.putImageData(pixels, 0, 0)
  c.fillStyle = c.createPattern(tile, 'repeat')!
  c.fillRect(0, 0, 1080, c.canvas.height)
}

function vinyl(c: Context, p: Palette) {
  c.save()
  c.shadowColor = '#04020acc'
  c.shadowBlur = 34
  c.shadowOffsetY = 22
  disc(c, 0, 0, 169, '#080811')
  c.restore()
  c.save()
  const reflection = c.createConicGradient(-1.15, 0, 0)
  for (let i = 0; i < 2; i++) {
    const stops = [
      '#11101c',
      '#343142',
      '#080716',
      '#0e0b1d',
      '#413d54',
      '#b4adcb',
      '#514c6a',
      '#0d0b17',
      '#11101c',
    ]
    stops.forEach((s, k) => reflection.addColorStop((i + k / (stops.length - 1)) / 2, s))
  }
  c.beginPath()
  c.arc(0, 0, 166, 0, tau)
  c.fillStyle = reflection
  c.fill()
  for (let i = 61; i <= 166; i += 2.6) {
    c.strokeStyle = i > 164 ? '#ffffff88' : i % 17 < 3 ? '#ece4ff52' : '#0000009c'
    c.lineWidth = 1
    c.beginPath()
    c.arc(0, 0, i, 0, tau)
    c.stroke()
  }
  disc(c, 0, 0, 56, p.light)
  disc(c, 0, 0, 10, p.ink)
  disc(c, 0, 0, 6, '#fdf9fb')
  c.restore()
}

function sleeve(
  c: Context,
  t: Track,
  p: Palette,
  art: Art,
  x: number,
  y: number,
  size: number,
  large = false,
) {
  c.save()
  c.translate(x, y)
  if (large) {
    c.rotate(-0.118)
    c.shadowColor = '#090517b0'
    c.shadowBlur = 36
    c.shadowOffsetY = 19
    c.fillStyle = '#fff9ee'
    c.fillRect(-size / 2 - 6, -size / 2 - 6, size + 12, size + 12)
    c.shadowColor = 'transparent'
  }
  c.scale(size / 320, size / 320)
  c.beginPath()
  c.roundRect(-160, -160, 320, 320, large ? 0 : 30)
  c.clip()
  const img = art.get(t.id)
  if (img) {
    const w = img.naturalWidth,
      h = img.naturalHeight
    // YouTube's 4:3 hq thumbnails contain a letterboxed 16:9 frame.
    const side = Math.min(h, w * (w > h * 1.2 ? 9 / 16 : 1))
    c.drawImage(img, (w - side) / 2, (h - side) / 2, side, side, -160, -160, 320, 320)
  } else {
    const hash = Array.from(t.title).reduce((a, v) => (Math.imul(31, a) + v.charCodeAt(0)) >>> 0, 0)
    c.fillStyle = p.ink
    c.fillRect(-160, -160, 320, 320)
    glow(c, -90, 100, 320, p.halo)
    glow(c, 100, -90, 250, p.flare)
    c.save()
    c.rotate(hash % 9)
    for (let i = 0; i < 24; i++) {
      c.rotate(0.064)
      c.strokeStyle = i % 2 ? p.light : '#ffffffa0'
      c.lineWidth = 2
      c.beginPath()
      c.ellipse(0, 0, 80 + i * 3, 200 - i * 6, 0, 0, tau)
      c.stroke()
    }
    c.restore()
    disc(c, 0, 0, 67, p.ink)
    c.textAlign = 'center'
    c.font = '900 96px ' + type
    c.fillStyle = p.light
    c.fillText((Array.from(t.title)[0] || '♪').toUpperCase(), 0, 33, 108)
  }
  if (large) {
    const shine = c.createLinearGradient(-160, -160, 100, 50)
    shine.addColorStop(0, '#ffffff4a')
    shine.addColorStop(0.55, '#ffffff00')
    c.fillStyle = shine
    c.fillRect(-160, -160, 320, 320)
  }
  c.restore()
}

function seal(c: Context, p: Palette, wins: number) {
  c.save()
  c.rotate(0.2)
  c.beginPath()
  for (let i = 0; i < 40; i++) {
    const r = i % 2 ? 92 : 106
    c.lineTo(r * Math.cos((i * tau) / 40), r * Math.sin((i * tau) / 40))
  }
  c.closePath()
  c.fillStyle = p.light
  c.lineJoin = 'round'
  c.lineWidth = 4
  c.strokeStyle = p.ink
  c.stroke()
  c.fill()
  c.fillStyle = p.ink
  c.textAlign = 'center'
  c.font = 'italic 900 100px ' + display
  c.fillText(String(wins), -3, 15)
  c.font = '900 25px ' + type
  c.fillText(wins === 1 ? 'VITÓRIA' : 'VITÓRIAS', 0, 51, 135)
  c.restore()
}

function headline(c: Context, p: Palette) {
  c.save()
  c.textAlign = 'left'
  c.font = 'italic 900 220px ' + display
  const word = 'CAMPEÃ'
  const m = c.measureText(word)
  c.rotate(-0.038)
  // Size by ink bounds so the tilde and italic edges also fit with fallback fonts.
  c.scale(
    852 / (m.actualBoundingBoxRight + m.actualBoundingBoxLeft),
    182 / m.actualBoundingBoxAscent,
  )
  const x = (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2
  c.fillStyle = p.ink
  c.fillText(word, x - 3, 10)
  c.fillStyle = p.light
  c.fillText(word, x, 0)
  c.restore()
}

function fit(c: Context, text: string, max: number) {
  if (c.measureText(text).width <= max) return text
  const chars = Array.from(text)
  let lo = 0,
    hi = chars.length
  while (lo + 1 < hi) {
    const n = Math.floor((lo + hi) / 2)
    if (c.measureText(chars.slice(0, n).join('') + '…').width <= max) lo = n
    else hi = n
  }
  return chars.slice(0, lo).join('').trimEnd() + '…'
}

function line(
  c: Context,
  value: string,
  x: number,
  y: number,
  width: number,
  size: number,
  min: number,
  color: string,
  weight = 900,
) {
  c.fillStyle = color
  c.font = weight + ' ' + size + 'px ' + type
  const px = Math.max(
    min,
    Math.floor(size * Math.min(1, width / Math.max(1, c.measureText(value).width))),
  )
  c.font = weight + ' ' + px + 'px ' + type
  c.fillText(fit(c, value, width), x, y)
}

function winner(c: Context, t: Track, story: boolean) {
  c.save()
  c.textAlign = 'center'
  const title = t.title.trim().replace(/\s+/g, ' ')
  const width = 964
  c.font = '900 66px ' + type
  if (c.measureText(title).width <= width || !title.includes(' ')) {
    line(c, title, 540, story ? 978 : 706, width, story ? 102 : 89, 47, '#fff')
  } else {
    // Balance long song names across two lines, keeping the artist separate.
    const words = title.split(' ')
    let lines = [title, ''],
      best = Infinity
    for (let i = 1; i < words.length; i++) {
      const a = words.slice(0, i).join(' '),
        b = words.slice(i).join(' ')
      const score = Math.max(c.measureText(a).width, c.measureText(b).width)
      if (score < best) {
        lines = [a, b]
        best = score
      }
    }
    const px = Math.max(42, Math.min(story ? 65 : 54, Math.floor((66 * width) / best)))
    c.font = '900 ' + px + 'px ' + type
    c.fillStyle = '#fff'
    lines.forEach((s, i) => c.fillText(fit(c, s, width), 540, (story ? 936 : 666) + i * px * 1.03))
  }
  line(c, t.artist, 540, story ? 1054 : 775, 940, 38, 31, '#eee8fc', 600)
  c.restore()
}

export function drawPoster(data: Recap, story: boolean, p: Palette, art: Art) {
  const canvas = document.createElement('canvas')
  canvas.width = 1080
  const h = (canvas.height = story ? 1920 : 1350)
  const c = canvas.getContext('2d')!
  c.imageSmoothingQuality = 'high'
  const hero = story ? 649 : 426
  const top = story ? 215 : 60
  const listTop = story ? 1092 : 807
  const ticket = story ? 1512 : 1184
  c.fillStyle = p.ink
  c.fillRect(0, 0, 1080, h)
  glow(c, 160, hero - 115, 715, p.halo)
  glow(c, 991, hero - 45, 620, p.flare)
  glow(c, 650, hero - 50, 540, p.halo)
  glow(c, 1050, ticket + 175, 670, p.halo + '7a')
  if (story) {
    glow(c, 900, -80, 550, p.halo + 'bd')
    glow(c, 30, h + 60, 590, p.flare + '97')
  }
  // Orbital streaks continue to the edges of Stories behind Instagram's controls.
  for (const [y, angle] of [
    [hero, -0.29],
    ...(story
      ? [
          [5, 0.19],
          [h - 8, -0.22],
        ]
      : []),
  ]) {
    for (let j = 0; j < 6; j++) {
      c.strokeStyle = j === 0 ? '#ffffff88' : '#ffffff37'
      c.lineWidth = j === 0 ? 3 : 1.5
      c.beginPath()
      c.ellipse(540, y, 650 + j * 10, 96 + j * 14, angle, 0, tau)
      c.stroke()
    }
  }
  grain(c)
  c.lineCap = 'round'
  c.strokeStyle = p.light
  c.lineWidth = 7
  ;[7, 15, 23, 15, 7].forEach((v, i) => {
    c.beginPath()
    c.moveTo(64 + i * 11, top - v)
    c.lineTo(64 + i * 11, top + v)
    c.stroke()
  })
  c.fillStyle = '#fff'
  c.font = '900 33px ' + type
  c.fillText('COPA MUSICAL', 128, top + 11)
  c.textAlign = 'right'
  c.font = '700 27px ' + type
  c.fillText(
    data.songs +
      ' FAIXAS  ·  ' +
      data.people +
      (data.people === 1 ? ' PARTICIPANTE' : ' PARTICIPANTES'),
    1018,
    top + 10,
    545,
  )
  c.textAlign = 'left'
  c.save()
  c.translate(540, story ? 473 : 284)
  if (story) c.scale(1.07, 1.14)
  headline(c, p)
  c.restore()
  c.save()
  c.translate(540, hero)
  if (story) c.scale(1.15, 1.15)
  c.save()
  c.translate(126, 0)
  vinyl(c, p)
  c.restore()
  sleeve(c, data.tracks[0], p, art, -104, 0, 310, true)
  c.save()
  c.translate(276, 68)
  seal(c, p, data.wins)
  c.restore()
  gleam(c, -325, -57, 59, '#fff', 0.14)
  gleam(c, -374, -13, 21, p.light)
  gleam(c, 321, -125, 40, '#fff', -0.08)
  gleam(c, 182, 166, 22, p.light)
  c.restore()
  winner(c, data.tracks[0], story)
  const rest = data.tracks.slice(1)
  const gap = (ticket - listTop - 16) / rest.length
  rest.forEach((t, i) => {
    const y = listTop + i * gap
    const mid = y + gap / 2
    c.fillStyle = '#ffffff40'
    c.fillRect(62, y, 956, 2)
    c.font = 'italic 900 69px ' + display
    c.fillStyle = i ? '#ded4fa' : p.light
    c.fillText(i ? '3º' : '2º', 65, mid + 23, 83)
    const size = Math.min(gap - 26, rest.length === 1 ? 184 : story ? 106 : 96)
    sleeve(c, t, p, art, 166 + size / 2, mid, size)
    const x = 192 + size
    line(c, t.title, x, mid - 1, 1015 - x, rest.length === 1 ? 54 : 42, 32, '#fff')
    line(c, t.artist, x, mid + 39, 1015 - x, 32, 28, '#ccc5e0', 600)
  })
  // An admission ticket doubles as the score strip.
  c.save()
  c.translate(0, ticket)
  c.fillStyle = p.light
  c.beginPath()
  c.moveTo(0, 0)
  c.lineTo(1080, 0)
  c.arc(1080, 83, 24, -Math.PI / 2, Math.PI / 2, true)
  c.lineTo(1080, 166)
  c.lineTo(0, 166)
  c.arc(0, 83, 24, Math.PI / 2, -Math.PI / 2, true)
  c.fill()
  c.textAlign = 'center'
  c.strokeStyle = p.ink + '70'
  c.setLineDash([4, 11])
  c.lineWidth = 3
  const result =
    data.decision === 'host'
      ? 'FINAL · ANFITRIÃO'
      : data.decision === 'wheel'
        ? 'FINAL · ROLETA'
        : 'PLACAR DA FINAL'
  const stats = [
    [data.duels, data.duels === 1 ? 'DUELO' : 'DUELOS'],
    [data.votes, data.votes === 1 ? 'VOTO' : 'VOTOS'],
    [data.score, result],
  ]
  stats.forEach(([v, k], i) => {
    const x = 200 + i * 340
    if (i) {
      c.beginPath()
      c.moveTo(x - 170, 20)
      c.lineTo(x - 170, 146)
      c.stroke()
    }
    line(c, String(v), x, 88, 295, 73, 42, p.ink)
    line(c, String(k), x, 130, 305, 27, 23, p.ink, 800)
  })
  c.restore()
  return canvas
}
