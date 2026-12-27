import React, { useRef, useState } from 'react'
import { count, podium, type Room } from './engine'

// Keep the poster self-contained: no external images, player names or room codes.
export function poster(r: Room, story: boolean) {
  const canvas = document.createElement('canvas')
  canvas.width = 1080
  const h = (canvas.height = story ? 1920 : 1350)
  const c = canvas.getContext('2d')!
  const { winner, second, semis } = podium(r)
  const track = (id: string) => r.tracks.find((t) => t.id === id)!
  const matches = r.matches.filter((m) => !m.bye && m.winner && m.result)
  const final = r.matches.at(-1)!
  const votes = matches.reduce((sum, m) => sum + Object.keys(m.result!).length, 0)
  const wins = matches.filter((m) => m.winner === winner).length
  const gold = '#ffda67',
    ice = '#77e8ff',
    muted = '#b8bfdc'
  function label(
    value: string,
    x: number,
    y: number,
    size: number,
    width: number,
    color = '#fff',
    weight = 800,
  ) {
    c.fillStyle = color
    const font = () => {
      c.font = weight + ' ' + size + 'px Arial, sans-serif'
    }
    font()
    while (size > 26 && c.measureText(value).width > width) {
      size -= 2
      font()
    }
    const chars = Array.from(value)
    while (chars.length && c.measureText(value).width > width) {
      chars.pop()
      value = chars.join('').trimEnd() + '…'
    }
    c.fillText(value, x, y)
  }
  function circle(x: number, y: number, radius: number, color: string, stroke = 0) {
    c.beginPath()
    c.arc(x, y, radius, 0, Math.PI * 2)
    if (stroke) {
      c.strokeStyle = color
      c.lineWidth = stroke
      c.stroke()
    } else {
      c.fillStyle = color
      c.fill()
    }
  }
  const bg = c.createLinearGradient(0, 0, 1080, h)
  bg.addColorStop(0, '#342164')
  bg.addColorStop(0.45, '#10132c')
  bg.addColorStop(1, '#072a38')
  c.fillStyle = bg
  c.fillRect(0, 0, 1080, h)
  const y0 = story ? 245 : 0
  c.translate(0, y0)
  circle(885, 235, 297, '#090a19')
  for (let i = 108; i < 297; i += 8) circle(885, 235, i, '#282143', 2)
  circle(885, 235, 96, gold)
  circle(885, 235, 15, '#10132c')
  for (let i = 0; i < 27; i++) {
    const height = 12 + Math.abs(Math.sin(i * 0.48) * Math.cos(i * 0.14)) * 64
    c.fillStyle = ice
    c.fillRect(76 + i * 12, 110 - height / 2, 7, height)
  }
  label('COPA MUSICAL', 76, 218, 57, 510)
  label('PÓDIO  /  RESULTADO FINAL', 78, 266, 25, 500, muted)
  const extra = story ? 46 : 0
  const card = (y: number, height: number, color: string) => {
    c.beginPath()
    c.roundRect(62, y, 956, height, 32)
    c.fillStyle = color
    c.fill()
  }
  card(330, 265 + extra, gold)
  const dark = '#161328'
  label('01   /   CAMPEÃ', 98, 392, 30, 410, dark)
  label(wins + (wins === 1 ? ' VITÓRIA' : ' VITÓRIAS'), 735, 392, 27, 250, dark)
  label(track(winner).title, 96, 487 + extra / 2, 76, 884, dark, 900)
  label(track(winner).artist, 98, 550 + extra, 36, 880, dark, 500)
  const rest = [second, ...semis]
  const step = (426 + extra) / rest.length
  rest.forEach((id, i) => {
    const y = 615 + extra + i * step
    card(y, step - 16, '#232745')
    const mid = y + (step - 16) / 2
    label(i ? '03' : '02', 99, mid + 16, 49, 90, i ? '#ffad89' : ice)
    label(track(id).title, 211, mid - 2, 39, 770)
    label(track(id).artist, 211, mid + 37, 27, 770, muted, 500)
  })
  const base = 1065 + extra * 2
  const score = count(final.result!, winner) + ' × ' + count(final.result!, second)
  const stats = [
    [r.tracks.length, 'FAIXAS'],
    [matches.length, 'DUELOS'],
    [votes, 'VOTOS'],
    [score, 'VOTOS NA FINAL'],
  ]
  stats.forEach(([v, k], i) => {
    label(String(v), 78 + 228 * i, base + 72, 55, 210, i === 3 ? gold : ice)
    label(String(k), 78 + 228 * i, base + 115, 21, 215, muted)
  })
  c.fillStyle = '#ffffff36'
  c.fillRect(76, base + 163, 928, 2)
  const note = semis.length === 2 ? '3º lugar compartilhado' : 'Copa Musical'
  label(note, 78, base + 213, 26, 495, muted, 500)
  const decision =
    final.decision === 'wheel'
      ? 'Desempate na roleta'
      : final.decision === 'host'
        ? 'Decisão do anfitrião'
        : r.players.length + (r.players.length === 1 ? ' participante' : ' participantes')
  c.textAlign = 'right'
  label(decision, 1000, base + 213, 26, 420, ice)
  return canvas.toDataURL('image/png')
}

export function ResultCard({ room }: { room: Room }) {
  const modal = useRef<HTMLDialogElement>(null)
  const [image, setImage] = useState('')
  const [story, setStory] = useState(false)
  const [error, setError] = useState(false)
  function show(vertical: boolean) {
    try {
      setImage(poster(room, vertical))
      setStory(vertical)
      setError(false)
      if (!modal.current?.open) modal.current?.showModal()
    } catch {
      setError(true)
    }
  }
  return (
    <div style={{ textAlign: 'center', margin: '22px auto' }}>
      <button className="primary" onClick={() => show(false)}>
        Exportar pódio para Instagram
      </button>
      {error && <p role="alert">Não foi possível gerar a imagem. Tente em outro navegador.</p>}
      <dialog
        ref={modal}
        aria-label="Exportar pódio"
        onClose={() => setImage('')}
        style={{
          margin: 'auto',
          width: 'min(94vw,510px)',
          maxHeight: '95dvh',
          padding: 18,
          border: '1px solid #40475c',
          borderRadius: 22,
          background: '#101421',
          color: 'white',
        }}
      >
        <div
          style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}
        >
          <strong>Seu pódio</strong>
          <button className="small" onClick={() => modal.current?.close()}>
            Fechar
          </button>
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 8, margin: '12px 0' }}>
          {['Feed · 4:5', 'Stories · 9:16'].map((name, i) => (
            <button
              key={name}
              aria-pressed={story === !!i}
              className={story === !!i ? 'primary' : 'small'}
              onClick={() => show(!!i)}
            >
              {name}
            </button>
          ))}
        </div>
        {image && (
          <>
            <img
              alt="Prévia do pódio e das estatísticas"
              src={image}
              style={{
                margin: '0 auto 14px',
                display: 'block',
                maxWidth: '100%',
                maxHeight: '55dvh',
                borderRadius: 12,
              }}
            />
            <a
              className="primary"
              style={{ display: 'inline-flex', textDecoration: 'none' }}
              download={'copa-musical-' + (story ? 'stories' : 'feed') + '.png'}
              href={image}
            >
              Baixar PNG · 1080 × {story ? 1920 : 1350}
            </a>
          </>
        )}
      </dialog>
    </div>
  )
}
