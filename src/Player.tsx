'use client'
import React, { useEffect, useRef, useState } from 'react'
import {
  ArrowDownToLine,
  FastForward,
  Rewind,
  Play,
  Pause,
  SkipBack,
  AudioLines,
  ExternalLink,
  TimerReset,
  Link2,
  RefreshCw,
} from 'lucide-react'
import { type Track } from './engine'
import { type Playback } from './live'
import { seconds, time } from './import'
import { searchLink } from './library'
type YTPlayer = {
  getCurrentTime: () => number
  getDuration: () => number
  getPlayerState: () => number
  seekTo: (n: number, a: boolean) => void
  playVideo: () => void
  pauseVideo: () => void
  destroy: () => void
}
type YouTube = { Player: new (node: HTMLElement, options: Record<string, any>) => YTPlayer }
declare global {
  interface Window {
    YT?: YouTube
    onYouTubeIframeAPIReady?: () => void
  }
}
let api: Promise<YouTube> | undefined
function getAPI() {
  if (window.YT?.Player) return Promise.resolve(window.YT)
  if (!api)
    api = new Promise((resolve, reject) => {
      const s = document.createElement('script')
      const fail = () => {
        s.remove()
        api = undefined
        reject(Error('YouTube indisponível'))
      }
      const t = setTimeout(fail, 14000)
      window.onYouTubeIframeAPIReady = () => {
        clearTimeout(t)
        resolve(window.YT!)
      }
      s.onerror = () => {
        clearTimeout(t)
        fail()
      }
      s.src = 'https://www.youtube.com/iframe_api'
      document.head.appendChild(s)
    })
  return api
}
let active: YTPlayer | undefined
function take(p: YTPlayer) {
  if (active && active !== p) active.pauseVideo()
  active = p
}
export function Stamp({
  track,
  onSave,
  position,
}: {
  track: Track
  onSave: (seconds: number) => void
  position?: () => number
}) {
  const [value, V] = useState(time(track.chorusStartSeconds))
  useEffect(() => V(time(track.chorusStartSeconds)), [track.chorusStartSeconds, track.id])
  function commit() {
    const n = seconds(value)
    if (n === null) {
      V(time(track.chorusStartSeconds))
      return
    }
    if (n !== track.chorusStartSeconds) onSave(n)
    V(time(n))
  }
  return (
    <div className="stamp">
      <label>
        <TimerReset size={15} />
        Refrão{' '}
        <input
          aria-label="Início do refrão em minutos e segundos"
          value={value}
          maxLength={7}
          onChange={(e) => V(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
          aria-invalid={seconds(value) === null}
        />
      </label>
      {position && (
        <button
          className="subtle"
          onClick={() => {
            const n = Math.floor(position())
            onSave(n)
            V(time(n))
          }}
          title="Definir tempo atual como Refrão"
          aria-label="Definir tempo atual como Refrão"
        >
          <ArrowDownToLine size={15} />
          Usar tempo atual
        </button>
      )}
    </div>
  )
}
type Props = {
  track: Track
  edit?: (t: Track) => void
  change?: () => void
  broadcast?: (p: Playback) => void
  command?: Playback
  sync?: boolean
}
export function Player(props: Props) {
  const { track, edit, change, command, sync } = props
  const { youtubeVideoId: id } = track
  const node = useRef<HTMLDivElement>(null),
    player = useRef<YTPlayer | null>(null),
    latest = useRef(props)
  latest.current = props
  const first = useRef(true),
    last = useRef(0),
    lastTime = useRef(0)
  const [ready, readyNow] = useState(false),
    [playing, playingNow] = useState(false),
    [error, problem] = useState(''),
    [reload, retry] = useState(0),
    [blocked, setBlocked] = useState(false)
  const pos = () => player.current?.getCurrentTime?.() || 0
  function jump(to: number, play = true) {
    const p = player.current
    if (!p || !p.seekTo) return
    first.current = false
    const d = p.getDuration() || Infinity
    const n = Math.max(0, Math.min(to, d - 1))
    last.current = n
    lastTime.current = Date.now()
    if (play) take(p)
    p.seekTo(n, true)
    if (play) p.playVideo()
    else p.pauseVideo()
    props.broadcast?.({ id: track.id, position: n, playing: play })
  }
  useEffect(() => {
    if (!node.current || !id) return
    const root = node.current,
      div = document.createElement('div')
    let gone = false,
      p: YTPlayer | undefined,
      watch: ReturnType<typeof setInterval> | undefined
    root.replaceChildren(div)
    problem('')
    playingNow(false)
    readyNow(false)
    first.current = true
    setBlocked(false)
    const slow = setTimeout(() => {
      if (!gone) problem('O vídeo demorou para responder.')
    }, 20000)
    getAPI()
      .then((YT) => {
        if (gone) return
        p = new YT.Player(div, {
          width: '100%',
          height: '100%',
          videoId: id,
          playerVars: { controls: 1, playsinline: 1, origin: location.origin, rel: 0, enablejsapi: 1 },
          events: {
            onReady: ({ target }: { target: YTPlayer }) => {
              if (gone) return
              clearTimeout(slow)
              problem('')
              player.current = target
              readyNow(true)
              watch = setInterval(() => {
                if (gone || !target.getCurrentTime) return
                const position = target.getCurrentTime() || 0,
                  now = Date.now(),
                  playing = target.getPlayerState() === 1
                const delta = position - last.current - (playing ? (now - lastTime.current) / 1000 : 0)
                if (!first.current && Math.abs(delta) > 1.4 && target.getPlayerState() !== 3)
                  latest.current.broadcast?.({ id: track.id, position, playing })
                last.current = position
                lastTime.current = now
              }, 500)
            },
            onStateChange: ({ target, data }: { target: YTPlayer; data: number }) => {
              if (gone) return
              if (data === 1) {
                take(target)
                playingNow(true)
                setBlocked(false)
                let start = target.getCurrentTime()
                if (first.current) {
                  first.current = false
                  if (start < 2) {
                    const chorus = latest.current.track.chorusStartSeconds
                    start = target.getDuration() && target.getDuration() <= chorus ? 0 : chorus
                    target.seekTo(start, true)
                  }
                }
                last.current = start
                lastTime.current = Date.now()
                latest.current.broadcast?.({ id: track.id, position: start, playing: true })
              } else if (data === 2 || data === 0) {
                playingNow(false)
                if (active === target) active = undefined
                if (!first.current)
                  latest.current.broadcast?.({
                    id: track.id,
                    position: target.getCurrentTime() || 0,
                    playing: false,
                  })
              }
            },
            onAutoplayBlocked: () => {
              if (!gone) setBlocked(true)
            },
            onError: ({ data }: { data: number }) => {
              if (gone) return
              clearTimeout(slow)
              problem(
                [101, 150].includes(data)
                  ? 'O canal restringiu este vídeo em outros sites.'
                  : 'Vídeo indisponível no player (' + data + ').',
              )
              readyNow(false)
            },
          },
        })
      })
      .catch(() => {
        if (!gone) {
          clearTimeout(slow)
          problem('Não foi possível conectar ao YouTube.')
        }
      })
    return () => {
      gone = true
      clearTimeout(slow)
      if (watch) clearInterval(watch)
      if (active === p) active = undefined
      player.current = null
      p?.destroy()
      root.replaceChildren()
    }
  }, [id, track.id, reload])
  useEffect(() => {
    if (!ready || !sync || !command) return
    if (command.id === track.id) jump(command.position, command.playing)
    else if (command.playing) player.current?.pauseVideo()
  }, [command, ready, sync, track.id])
  return (
    <div className="player">
      <div className="screen">
        {id && <div className="frame" ref={node} />}
        {(!id || error) && (
          <div className="video-error">
            <AudioLines size={28} />
            <strong>{error || 'Falta o vídeo desta música'}</strong>
            <div className="row wrap">
              {id && (
                <button className="small" onClick={() => retry((x) => x + 1)}>
                  <RefreshCw />
                  Repetir
                </button>
              )}
              <a
                className="small"
                href={id ? 'https://www.youtube.com/watch?v=' + id : searchLink(track)}
                target="_blank"
                rel="noreferrer"
              >
                <ExternalLink />
                {id ? 'Abrir no YouTube' : 'Procurar no YouTube'}
              </a>
              {change && (
                <button className="small" onClick={change}>
                  <Link2 />
                  Trocar link
                </button>
              )}
            </div>
          </div>
        )}
      </div>
      {blocked && (
        <button className="note amber" onClick={() => jump(command?.position || pos())}>
          Toque para liberar a reprodução sincronizada
        </button>
      )}
      <div className="controls">
        <button
          className="play"
          disabled={!ready}
          aria-label={playing ? 'Pausar' : 'Reproduzir'}
          title={playing ? 'Pausar' : 'Reproduzir'}
          onClick={() =>
            playing
              ? player.current?.pauseVideo()
              : first.current
                ? jump(track.chorusStartSeconds)
                : player.current?.playVideo()
          }
        >
          {playing ? <Pause /> : <Play />}
        </button>
        <button
          title="Do Início (0:00)"
          aria-label="Do Início (0:00)"
          disabled={!ready}
          onClick={() => jump(0)}
        >
          <SkipBack />
          <span>0:00</span>
        </button>
        <button disabled={!ready} onClick={() => jump(pos() - 10)}>
          <Rewind />
          −10s
        </button>
        <button disabled={!ready} onClick={() => jump(pos() + 10)}>
          +10s
          <FastForward />
        </button>
        <button
          className="chorus"
          disabled={!ready}
          title="Ir para o Refrão"
          aria-label="Ir para o Refrão"
          onClick={() => jump(track.chorusStartSeconds)}
        >
          <AudioLines />
          Refrão
        </button>
      </div>
      {edit && (
        <Stamp
          track={track}
          position={ready ? pos : undefined}
          onSave={(n) => edit({ ...track, chorusStartSeconds: n })}
        />
      )}
    </div>
  )
}
