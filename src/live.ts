import { useEffect, useRef, useState } from 'react'
import type { DataConnection, Peer } from 'peerjs'
import { type Room, type Action, type Person, HOST, COLORS, transition, visibleRoom } from './engine'
import { read, write } from './library'

export type Playback = { id: string; position: number; playing: boolean }
export type Entry = { code: string; name: string; color: string; initial?: Room }
type Wire = {
  send: (message: unknown) => void
  close: () => void
  last: number
  id?: string
  local?: boolean
}
type Secrets = Record<string, string>
const label = (s: string) => 'musical-v3-' + s
const valid = (s: unknown) => typeof s === 'string' && /^[0-9a-f-]{36}$/.test(s)
const now = () => Date.now()
export function useLive(entry: Entry) {
  const host = !!entry.initial
  const [room, setRoom] = useState<Room | undefined>(entry.initial)
  const [me, setMe] = useState(host ? HOST : '')
  const [status, setStatus] = useState('Conectando…')
  const [online, setOnline] = useState(false)
  const [saved, setSaved] = useState(true)
  const [audio, setAudio] = useState<Playback>()
  const send = useRef<(a: Action) => void>(() => {})
  const play = useRef<(p: Playback) => void>(() => {})
  const offset = useRef(0)
  useEffect(() => {
    let disposed = false,
      peer: Peer | undefined,
      linked: Wire | undefined,
      connecting = false,
      joined = false
    const timers = new Set<ReturnType<typeof setTimeout>>()
    function later(fn: () => void, ms: number) {
      const t = setTimeout(() => {
        timers.delete(t)
        if (!disposed) fn()
      }, ms)
      timers.add(t)
    }
    const code = entry.code
    const key = label(code)
    const guests = new Map<string, Wire>()
    const localWires = new Map<string, Wire>()
    const savedEntry = read<{ room: Room; secrets: Secrets } | null>('last', null)
    const secrets: Secrets = host && savedEntry?.room?.code === code ? savedEntry.secrets : {}
    const token = read('token:' + code, '') || crypto.randomUUID()
    if (!host) write('token:' + code, token)
    let current = entry.initial
    let latest: Playback | undefined
    let stamp = 0
    const bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(key) : null
    const tab = crypto.randomUUID()
    function broadcast(p: Playback) {
      if (!host || !current?.settings.sync) return
      // A pausa do vídeo anterior pode chegar depois do início do próximo.
      if (!p.playing && latest?.playing && latest.id !== p.id) return
      latest = p
      stamp = now()
      guests.forEach((w) => w.send({ type: 'audio', data: p }))
    }
    play.current = broadcast
    function snapshot(w: Wire) {
      if (!current || !w.id) return
      w.send({ type: 'state', data: visibleRoom(current, w.id), me: w.id, at: now() })
    }
    function update(r: Room) {
      if (disposed || !host) return
      if (current?.index !== r.index || !r.settings.sync || r.stage === 'done') latest = undefined
      current = { ...r, revision: r.revision + 1 }
      setRoom(current)
      const ok = write('last', { room: current, secrets })
      setSaved(ok)
      guests.forEach(snapshot)
    }
    function dispatch(a: Action) {
      if (disposed || !current) return
      if (host) {
        const r = transition(current, a)
        if (r !== current) update(r)
      } else if (a.type === 'vote') linked?.send({ type: 'vote', track: a.track, key: a.key })
    }
    send.current = dispatch
    function drop(w: Wire) {
      if (disposed) return
      if (host) {
        if (w.id && guests.get(w.id) === w) {
          guests.delete(w.id)
          dispatch({ type: 'leave', id: w.id })
        }
      } else if (linked === w) {
        linked = undefined
        joined = false
        setOnline(false)
        setStatus('Reconectando à sala…')
      }
    }
    function receive(w: Wire, msg: any) {
      if (disposed || !msg || typeof msg !== 'object') return
      w.last = now()
      if (host) {
        if (!current) return
        if (msg.type === 'hello' && !w.id && valid(msg.token) && typeof msg.name === 'string') {
          const id = Object.keys(secrets).find((id) => secrets[id] === msg.token) || crypto.randomUUID()
          const person: Person = {
            id,
            name: msg.name.trim().slice(0, 22) || 'Convidado',
            color: COLORS.includes(msg.color) ? msg.color : COLORS[0],
            online: true,
          }
          const prev = guests.get(id)
          secrets[id] = msg.token
          w.id = id
          guests.set(id, w)
          if (prev && prev !== w) {
            prev.send({ type: 'replaced' })
            prev.close()
          }
          dispatch({ type: 'join', person })
          if (latest && current.settings.sync)
            w.send({
              type: 'audio',
              data: {
                ...latest,
                position: latest.position + (latest.playing ? (now() - stamp) / 1000 : 0),
              },
            })
        }
        if (!w.id || guests.get(w.id) !== w) return
        if (msg.type === 'bye') {
          drop(w)
          w.close()
        }
        if (msg.type === 'ping') w.send({ type: 'pong', at: now() })
        if (msg.type === 'vote' && typeof msg.track === 'string' && typeof msg.key === 'string')
          dispatch({ type: 'vote', person: w.id, track: msg.track, key: msg.key })
        return
      }
      if (linked && linked !== w) return
      if (msg.type === 'state' && msg.data?.code === code) {
        if (joined && current && current.revision > msg.data.revision) return
        if (current?.index !== msg.data.index || !msg.data.settings.sync || msg.data.stage === 'done')
          setAudio(undefined)
        linked = w
        joined = true
        setOnline(true)
        setStatus(w.local ? 'Conexão entre abas' : 'Conexão WebRTC')
        offset.current = msg.at - now()
        setMe(msg.me)
        current = msg.data
        setRoom(current)
      }
      if (msg.type === 'audio' && current?.settings.sync) setAudio({ ...msg.data })
      if (msg.type === 'replaced') {
        setStatus('Este apelido foi reconectado em outra aba.')
        setOnline(false)
        joined = false
        disposed = true
        peer?.destroy()
        bc?.close()
      }
    }
    const hello = { type: 'hello', name: entry.name, color: entry.color, token }
    const local: Wire = {
      send: (data) => bc?.postMessage({ to: 'host', from: tab, data }),
      close: () => {},
      last: now(),
      local: true,
    }
    if (bc)
      bc.onmessage = ({ data: m }) => {
        if (disposed || !m) return
        if (host && m.to === 'host') {
          let w = localWires.get(m.from)
          if (!w && m.data?.type === 'hello') {
            w = {
              send: (data) => bc.postMessage({ to: m.from, data }),
              close: () => {
                localWires.delete(m.from)
              },
              last: now(),
              local: true,
            }
            localWires.set(m.from, w)
          }
          if (w) receive(w, m.data)
        } else if (!host && m.to === tab) receive(local, m.data)
      }
    function bind(c: DataConnection) {
      const w: Wire = {
        send: (data) => {
          try {
            if (c.open) c.send(data)
          } catch {
            drop(w)
          }
        },
        close: () => c.close(),
        last: now(),
      }
      c.on('data', (data: unknown) => receive(w, data))
      c.on('close', () => {
        connecting = false
        drop(w)
      })
      c.on('error', () => {
        connecting = false
        drop(w)
      })
      c.on('open', () => {
        connecting = false
        if (!host) {
          if (joined) c.close()
          else {
            linked = w
            w.send(hello)
          }
        }
      })
      later(() => {
        if (!w.id && host) c.close()
        if (!host && !joined && linked === w) {
          drop(w)
          c.close()
        }
      }, 12000)
    }
    function dial() {
      if (host || !peer?.open || connecting || joined || disposed) return
      connecting = true
      const c = peer.connect(key, { reliable: true, serialization: 'binary' })
      bind(c)
      later(() => {
        if (!c.open) {
          connecting = false
          c.close()
        }
      }, 8500)
    }
    let loading = false,
      collision = false
    async function connect() {
      if (disposed || loading || collision || (!host && joined)) return
      if (peer && !peer.destroyed) {
        if (peer.disconnected) {
          try {
            peer.reconnect()
          } catch {
            peer.destroy()
          }
        } else dial()
        return
      }
      loading = true
      try {
        const { Peer } = await import('peerjs')
        if (disposed || (!host && joined)) return
        const config = { debug: 0 as const }
        const p = host ? new Peer(key, config) : new Peer(config)
        peer = p
        p.on('open', () => {
          if (disposed) return
          if (host) {
            setOnline(true)
            setStatus('Sala online')
          } else dial()
        })
        p.on('connection', (c: DataConnection) => {
          if (host) bind(c)
          else c.close()
        })
        p.on('disconnected', () => {
          if (host && !disposed) {
            setOnline(false)
            setStatus('Reconectando a sala…')
          }
        })
        p.on('error', (e: { type: string }) => {
          if (disposed) return
          connecting = false
          if (host && e.type === 'unavailable-id') {
            collision = true
            setOnline(false)
            setStatus('Código ocupado. Feche a outra aba ou crie outra sala.')
            return
          }
          if (!joined) {
            setStatus(
              host
                ? 'Modo local · tentando conectar'
                : 'Sala indisponível. Confira o código e se o anfitrião está online.',
            )
            setOnline(false)
          }
        })
      } catch {
        if (!disposed)
          setStatus(
            host ? 'Modo local · rede indisponível' : 'Sem conexão com a sala. Tentando novamente…',
          )
      } finally {
        loading = false
      }
    }
    if (host && current) {
      update({ ...current, players: current.players.map((p) => ({ ...p, online: p.id === HOST })) })
      later(connect, 80)
    } else {
      // Tenta o mesmo transporte das conexões entre aparelhos primeiro.
      later(connect, 80)
    }
    const tick = setInterval(() => {
      if (!disposed && host && current?.deadline && now() >= current.deadline)
        dispatch({ type: 'clock' })
    }, 200)
    const heartbeat = setInterval(() => {
      if (disposed) return
      if (host) {
        guests.forEach((w) => {
          if (now() - w.last > 22000) {
            drop(w)
            w.close()
          }
        })
        if (!peer?.open) void connect()
      } else if (joined && linked) {
        if (now() - linked.last > 22000) {
          const w = linked
          drop(w)
          w.close()
        } else linked.send({ type: 'ping' })
      } else {
        if (!linked && !connecting) local.send(hello)
        void connect()
      }
    }, 3500)
    const leave = () => {
      if (!host && !disposed) linked?.send({ type: 'bye' })
    }
    window.addEventListener('pagehide', leave)
    return () => {
      leave()
      disposed = true
      clearInterval(tick)
      clearInterval(heartbeat)
      timers.forEach(clearTimeout)
      window.removeEventListener('pagehide', leave)
      bc?.close()
      peer?.destroy()
    }
  }, [entry, host])
  return { host, room, me, status, online, saved, audio, offset, send, play }
}
