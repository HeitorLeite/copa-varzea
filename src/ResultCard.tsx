import React, { useEffect, useRef, useState } from 'react'
import type { Room } from './engine'
import { drawPoster, palettes, prepareArt, recap, type Recap } from './poster'

type Export = { url: string; file: File; shareable: boolean }
type Session = { data: Recap; art: ReturnType<typeof prepareArt> }

function encode(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('PNG'))), 'image/png')
  })
}

async function png({ data, art }: Session, story: boolean, theme: number) {
  const covers = await art
  try {
    return await encode(drawPoster(data, story, palettes[theme], covers))
  } catch (error) {
    // A browser can reject cross-origin art during encoding even after it loads.
    if (!covers.size) throw error
    return encode(drawPoster(data, story, palettes[theme], new Map()))
  }
}

export function ResultCard({ room }: { room: Room }) {
  const modal = useRef<HTMLDialogElement>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [image, setImage] = useState<Export | null>(null)
  const [story, setStory] = useState(false)
  const [theme, setTheme] = useState(0)
  const [message, setMessage] = useState('')

  function open() {
    const data = recap(room)
    setSession({ data, art: prepareArt(data.tracks) })
    modal.current?.showModal()
  }

  useEffect(() => {
    if (!session) return
    let active = true
    let url = ''
    setMessage('')
    setImage(null)
    png(session, story, theme)
      .then((blob) => {
        if (!active) return
        const file = new File([blob], 'copa-musical-' + (story ? 'stories' : 'feed') + '.png', {
          type: 'image/png',
        })
        url = URL.createObjectURL(blob)
        setImage({
          url,
          file,
          shareable: !!navigator.share && !!navigator.canShare?.({ files: [file] }),
        })
      })
      .catch(() => {
        if (active) setMessage('Não foi possível preparar o PNG. Feche a prévia e tente novamente.')
      })
    return () => {
      active = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [session, story, theme])

  async function share(file: File) {
    try {
      await navigator.share({ files: [file] })
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError'))
        setMessage('O compartilhamento não abriu. Baixe o PNG para postar pelo Instagram.')
    }
  }
  return (
    <div className="resultExport">
      <button className="primary" onClick={open}>
        Exportar pódio para Instagram
      </button>
      <dialog
        ref={modal}
        className="posterModal"
        aria-label="Exportar pódio"
        onClose={() => {
          setSession(null)
          setImage(null)
          setMessage('')
        }}
      >
        <div className="posterHeader">
          <strong>Seu pódio</strong>
          <button className="small" onClick={() => modal.current?.close()}>
            Fechar
          </button>
        </div>
        <div className="posterChoices" role="group" aria-label="Formato">
          {['Feed · 4:5', 'Stories · 9:16'].map((name, i) => (
            <button key={name} aria-pressed={story === !!i} onClick={() => setStory(!!i)}>
              {name}
            </button>
          ))}
        </div>
        <div className="posterPreview" aria-busy={!image && !message}>
          {image ? (
            <img
              alt={
                'Pódio da Copa Musical com ' + session?.data.tracks[0].title + ' em primeiro lugar'
              }
              src={image.url}
            />
          ) : (
            <span role="status">{message || 'Preparando seu pódio…'}</span>
          )}
        </div>
        <div className="posterChoices" role="group" aria-label="Cores da arte">
          {palettes.map((p, i) => (
            <button key={p.name} aria-pressed={theme === i} onClick={() => setTheme(i)}>
              <i
                aria-hidden="true"
                style={{
                  background:
                    'linear-gradient(135deg,' +
                    p.halo +
                    ' 34%,' +
                    p.flare +
                    ' 62%,' +
                    p.light +
                    ' 63%)',
                }}
              />
              {p.name}
            </button>
          ))}
        </div>
        {image && message && <p role="status">{message}</p>}
        <div className="posterActions">
          {image?.shareable && (
            <button className="small" onClick={() => share(image.file)}>
              Compartilhar
            </button>
          )}
          {image && (
            <a className="primary" download={image.file.name} href={image.url}>
              Baixar PNG <small>1080 × {story ? 1920 : 1350}</small>
            </a>
          )}
        </div>
      </dialog>
    </div>
  )
}
