'use client'
import React, { useEffect, useState } from 'react'
import {
  Trophy,
  ArrowRight,
  LogIn,
  CircleHelp,
  Plus,
  ChevronDown,
  Check,
  Copy,
  Shuffle,
  ListMusic,
  Play,
  Youtube,
  Users,
  ChevronRight,
  AudioLines,
  Gavel,
  Timer,
  Swords,
  GitFork,
  UserRound,
  Radio,
  LogOut,
  RefreshCw,
  Music2,
  SlidersHorizontal,
  RadioTower,
} from 'lucide-react'
import { MotionConfig } from 'framer-motion'
import {
  type Track,
  type Settings,
  type Room,
  COLORS,
  DEFAULTS,
  createRoom,
  rounds,
  sizeFor,
} from './engine'
import { library, mergeKnown, read, write, saveEdit } from './library'
import { Modal, PlaylistModal, Song, Editor } from './Playlist'
import { type Entry, useLive } from './live'
import { Arena, Final, Bracket, People } from './Arena'

type Profile = { name: string; color: string }
function Brand() {
  return (
    <div className="brand">
      <span aria-hidden="true">
        <AudioLines strokeWidth={2.7} />
      </span>
      Copa Musical
    </div>
  )
}
function Banner({ n }: { n: number }) {
  return (
    <section className="hero">
      <div className="heroType">
        <div className="kicker">
          <span />
          Torneio mata-mata
        </div>
        <h1>
          {n} músicas.
          <br />
          <i>Uma campeã.</i>
        </h1>
        <div className="facts">
          <span>
            <Swords />
            {n - 1} duelos
          </span>
          <b />
          <span>
            <GitFork />
            {rounds(n).length} fases
          </span>
          <b />
          <span>
            <Users />
            Multiplayer
          </span>
        </div>
      </div>
      <div className="duelArt" aria-hidden="true">
        <svg viewBox="0 0 720 230" preserveAspectRatio="none" className="wave">
          {Array.from({ length: 146 }, (_, i) => {
            const x = i * 5,
              h =
                4 +
                (Math.sin(i * 0.75) ** 2 * 25 + Math.cos(i * 0.137) ** 4 * 44) *
                  (0.3 + 0.7 * Math.sin(i * 4.9) ** 2)
            return (
              <path
                key={i}
                d={'M' + x + ' ' + (115 - h) + 'v' + 2 * h}
                stroke={i < 74 ? '#2bdcff' : '#ff51b0'}
                strokeWidth="2.3"
                strokeLinecap="round"
              />
            )
          })}
        </svg>
        {['blue', 'pink'].map((side, i) => (
          <div key={side} className={'lp ' + side}>
            <div className="vinyl">
              <div className="groove" />
              <div className="label">
                <div className="recordPrint">COPA MUSICAL</div>
                <b />
                <small>STEREO　0{i + 1}</small>
              </div>
            </div>
          </div>
        ))}
        <div className="slash" />
        <span className="versus">VS</span>
      </div>
    </section>
  )
}
function Identity({ value, onChange }: { value: Profile; onChange: (v: Profile) => void }) {
  return (
    <div className="identity">
      <label className="flex-1">
        Seu apelido
        <div className="search">
          <UserRound />
          <input
            aria-label="Seu apelido"
            value={value.name}
            placeholder="Digite seu nome"
            maxLength={22}
            onChange={(e) => onChange({ ...value, name: e.target.value })}
          />
        </div>
      </label>
      <fieldset>
        <legend>Sua cor</legend>
        <div className="colors">
          {COLORS.map((color, i) => (
            <button
              key={color}
              aria-label={['Ciano', 'Rosa', 'Dourado', 'Verde', 'Roxo', 'Laranja'][i]}
              className={color === value.color ? 'chosen' : ''}
              style={{ backgroundColor: color, color }}
              aria-pressed={color === value.color}
              onClick={() => onChange({ ...value, color })}
            >
              {value.color === color && <Check size={14} strokeWidth={3} />}
            </button>
          ))}
        </div>
      </fieldset>
    </div>
  )
}
function Options({
  value,
  onChange,
  n,
}: {
  value: Settings
  onChange: (s: Settings) => void
  n: number
}) {
  const [more, expand] = useState(false)
  function update(change: Partial<Settings>) {
    onChange({ ...value, ...change })
  }
  const m = value.size || n,
    byes = sizeFor(m) - m
  return (
    <>
      <fieldset>
        <legend>Tamanho da chave</legend>
        <div className="segments">
          {[8, 16, 32, 64, 128, 0].map((i) => (
            <button
              key={i}
              disabled={n < i}
              className={value.size === i ? 'selected' : ''}
              aria-pressed={i === value.size}
              onClick={() => update({ size: i })}
            >
              {i || 'Auto'}
            </button>
          ))}
        </div>
        {!!byes && <p className="note">{byes} avançam direto para a fase seguinte.</p>}
      </fieldset>
      <div className="pair selects">
        <label>
          <span>
            <Timer />
            Tempo de votação
          </span>
          <select value={value.timer} onChange={(e) => update({ timer: Number(e.target.value) })}>
            {[0, 15, 30, 60].map((t) => (
              <option key={t} value={t}>
                {t ? t + ' segundos' : 'Sem limite'}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>
            <Gavel />
            Desempate
          </span>
          <select value={value.tie} onChange={(e) => update({ tie: e.target.value as Settings['tie'] })}>
            <option value="host">Voto do anfitrião</option>
            <option value="wheel">Roleta</option>
            <option value="revote">Nova votação</option>
          </select>
        </label>
      </div>
      <div>
        <button className="advanced" aria-expanded={more} onClick={() => expand(!more)}>
          <SlidersHorizontal />
          Ajustes da partida
          <ChevronDown className={more ? 'rotate' : ''} />
        </button>
        {more && (
          <div className="extra">
            {(
              [
                ['sync', 'Sincronizar vídeos com o anfitrião'],
                ['shuffle', 'Embaralhar as músicas'],
                ['auto', 'Avançar após 4 segundos'],
              ] as const
            ).map(([field, text]) => (
              <label className="row" key={field}>
                <input
                  type="checkbox"
                  checked={value[field]}
                  onChange={() => update({ [field]: !value[field] })}
                />
                {text}
              </label>
            ))}
          </div>
        )}
      </div>
    </>
  )
}
function Help({ close }: { close: () => void }) {
  return (
    <Modal close={close} title="Como jogar">
      <div className="help">
        {[
          [
            'Crie a sala',
            'Escolha as músicas e o tamanho da chave. Em Auto, entram todas. Se faltarem adversárias, algumas passam direto.',
          ],
          [
            'Convide a galera',
            'Envie o código ou o link. Mantenha a aba do anfitrião aberta e em primeiro plano. Os participantes se conectam diretamente a ela.',
          ],
          [
            'Compare os vídeos',
            'Aperte play para começar no refrão estimado ou use 0:00. O navegador pode exigir um toque para liberar o som em cada dispositivo.',
          ],
          [
            'Vote com 1 ou 2',
            'Seu voto pode mudar até todos os conectados votarem, o tempo acabar ou o anfitrião revelar. A escolha só aparece no resultado.',
          ],
          [
            'Decida a campeã',
            'Avance pela chave. Na revanche há 15 segundos. Se o empate persistir, o anfitrião decide.',
          ],
        ].map(([a, b], i) => (
          <article key={a}>
            <b>{i + 1}</b>
            <div>
              <strong>{a}</strong>
              <p>{b}</p>
            </div>
          </article>
        ))}
      </div>
    </Modal>
  )
}
function Home({
  start,
  invited,
  clear,
}: {
  start: (entry: Entry) => void
  invited: string
  clear: () => void
}) {
  const [list, L] = useState<Track[]>(library),
    [profile, P] = useState<Profile>({ name: '', color: COLORS[0] })
  const [options, C] = useState(DEFAULTS),
    [modal, M] = useState(invited ? 'join' : ''),
    [edit, E] = useState<Track>(),
    [code, K] = useState(invited),
    [error, err] = useState('')
  const [resume, Z] = useState<Room>()

  useEffect(() => {
    P(read('profile', { name: '', color: COLORS[0] }))
    const cached = read<Track[] | null>('selection', null)
    // Replace only the retired copies in saved selections, never an ongoing room.
    const replacements = new Map([
      ['72m54VmBbdjPyuMhHdqUEJ', '7wW8HwFnKatnDBIFmbOLc5'],
      ['1aAF2xWL9xuD6X3JjiljnR', '5pgi3SjJBTZWKBZ7wj0ZCc'],
    ])
    const selection = (cached || library).flatMap(t => {
      const id = replacements.get(t.id)
      if (!id || !cached) return [t]
      const old = t.title.toLowerCase()
      if (!cached.some(other => other.id !== t.id && other.title.toLowerCase() === old &&
        other.youtubeVideoId === t.youtubeVideoId)) return [t]
      if (cached.some(other => other.id === id)) return []
      return [library.find(track => track.id === id) || t]
    })
    L(mergeKnown(selection))
    const prev = read<{ room: Room } | null>('last', null)
    if (prev?.room && prev.room.stage !== 'done') Z(prev.room)
  }, [])
  useEffect(() => {
    if (invited) {
      M('join')
      K(invited)
    }
  }, [invited])
  function close() {
    M('')
    clear()
    err('')
  }
  function submit(join = false) {
    const name = profile.name.trim() || (join ? '' : 'Anfitrião')
    if (!name) {
      err('Digite seu apelido para entrar.')
      return
    }
    if (join && !/^[A-Z0-9]{6}$/.test(code)) {
      err('O código precisa ter 6 caracteres.')
      return
    }
    write('profile', { ...profile, name })
    try {
      const initial = join ? undefined : createRoom(list, options, name, profile.color)
      start({ code: initial?.code || code, name, color: profile.color, initial })
    } catch (e) {
      err((e as Error).message)
    }
  }
  function choose(tracks: Track[]) {
    L(tracks)
    C({ ...options, size: 0 })
    write('selection', tracks)
  }
  const count = options.size || list.length
  const missing = list.filter((t) => !t.youtubeVideoId).length
  return (
    <div className="home">
      <header>
        <div className="bar shell">
          <Brand />
          <nav>
            <button className="quiet how" onClick={() => M('help')} aria-label="Como jogar">
              <CircleHelp />
              <span>Como jogar</span>
            </button>
            <button
              className="outline"
              onClick={() => {
                err('')
                M('join')
              }}
            >
              <LogIn />
              Entrar com código
            </button>
          </nav>
        </div>
      </header>
      <main className="shell">
        <Banner n={count} />
        {resume && (
          <div className="resume">
            <span>
              <RefreshCw />
              Sala salva <b>{resume.code}</b>
            </span>
            <button
              className="subtle"
              onClick={() =>
                start({
                  initial: resume,
                  name: resume.players[0].name,
                  color: resume.players[0].color,
                  code: resume.code,
                })
              }
            >
              Retomar copa
              <ArrowRight />
            </button>
          </div>
        )}
        <div className="homeGrid">
          <section className="panel setup">
            <div className="panelTitle">
              <h2>
                <Trophy />
                Criar sala
              </h2>
              <span className="liveBadge">
                <span />
                Tempo real
              </span>
            </div>
            <div className="form">
              <Identity value={profile} onChange={P} />
              <Options value={options} onChange={C} n={list.length} />
              {error && modal !== 'join' && (
                <p className="danger" role="alert">
                  {error}
                </p>
              )}
              <button className="primary launch w-full" onClick={() => submit(false)}>
                <Plus />
                Criar sala <ArrowRight />
              </button>
            </div>
          </section>
          <section className="panel preview">
            <div className="panelTitle">
              <h2>
                <ListMusic />
                Playlist da copa
              </h2>
              <button className="small" onClick={() => M('import')}>
                <RefreshCw />
                Trocar
              </button>
            </div>
            <div className="playlistSource">
              <span className="youtube">
                <Youtube />
              </span>
              <div className="name">
                <strong>
                  {list.map((t) => t.id).join() === library.map((t) => t.id).join()
                    ? 'Copa Musical 2026'
                    : 'Minha seleção'}
                </strong>
                <small>
                  {list.length} músicas <span>·</span> Vídeos do YouTube
                </small>
              </div>
              <button className="icon" onClick={() => M('review')} aria-label="Editar playlist">
                <ChevronRight />
              </button>
            </div>
            <div className="songPreview">
              {list.slice(0, 4).map((t, i) => (
                <Song key={t.id} t={t} n={i + 1} open={() => E(t)} />
              ))}
            </div>
            {missing > 0 && (
              <button className="note amber" onClick={() => M('review')}>
                {missing} música(s) sem vídeo · Revisar
              </button>
            )}
            <button className="review" onClick={() => M('review')}>
              Ver e editar playlist <ChevronRight />
            </button>
          </section>
        </div>
        <footer>
          <span>
            <Youtube />
            Reprodução pelo YouTube
          </span>
          <span>
            <Shuffle />
            {options.shuffle ? 'Ordem aleatória' : 'Ordem da playlist'}
          </span>
        </footer>
      </main>
      {modal === 'help' && <Help close={close} />}
      {modal === 'join' && (
        <Modal title="Entrar na sala" close={close}>
          <div className="form joining">
            <label>
              Código da sala
              <input
                autoFocus={!code}
                value={code}
                onChange={(e) =>
                  K(
                    e.target.value
                      .toUpperCase()
                      .replace(/[^A-Z0-9]/g, '')
                      .slice(0, 6),
                  )
                }
                className="code"
                placeholder="A7K2P9"
              />
            </label>
            <Identity value={profile} onChange={P} />
            {error && (
              <p className="danger" role="alert">
                {error}
              </p>
            )}
            <button className="primary" onClick={() => submit(true)}>
              Entrar na sala
              <ArrowRight />
            </button>
          </div>
        </Modal>
      )}
      {['review', 'import'].includes(modal) && (
        <PlaylistModal list={list} close={close} startImport={modal === 'import'} apply={choose} />
      )}
      {edit && (
        <Editor
          t={edit}
          close={() => E(undefined)}
          save={(t) => {
            saveEdit(t)
            const list2 = list.map((x) => (x === edit ? t : x))
            L(list2)
            write('selection', list2)
          }}
        />
      )}
    </div>
  )
}
function CopyButton({
  value,
  label,
  style = 'small',
}: {
  value: string
  label: string
  style?: string
}) {
  const [done, set] = useState(false)
  return (
    <button
      className={style}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value)
          set(true)
          setTimeout(() => set(false), 1800)
        } catch {
          prompt('Copie o convite', value)
        }
      }}
    >
      {done ? <Check /> : <Copy />}
      {done ? 'Copiado!' : label}
    </button>
  )
}
function Session({ entry, exit }: { entry: Entry; exit: () => void }) {
  const live = useLive(entry),
    { room: r, host, status, online, saved, send, me } = live
  const [show, V] = useState(false),
    [edit, E] = useState<Track>(),
    [leaving, F] = useState(false),
    [discard, setDiscard] = useState(false)
  const link = location.origin + location.pathname + '?sala=' + entry.code
  if (!r)
    return (
      <main className="centerPage">
        <Brand />
        <div className="panel loading">
          <RadioTower />
          <h2>Sala {entry.code}</h2>
          <p aria-live="polite">{status}</p>
          <button className="small" onClick={exit}>
            Voltar ao início
          </button>
        </div>
      </main>
    )
  const m = r.matches[r.index],
    played = r.matches.filter((x) => !x.bye && x.winner).length
  function editTrack(t: Track) {
    if (host) {
      saveEdit(t)
      send.current({ type: 'edit', track: t })
    }
  }
  return (
    <div className="session">
      <header>
        <div className="bar full">
          <Brand />
          {r.stage !== 'lobby' && (
            <div className="steps">
              {rounds(r.tracks.length).map((s, i) => {
                const all = r.matches.filter((x) => x.round === s),
                  progress = all.filter((x) => x.winner).length
                return (
                  <div key={s} className={m.round === s ? 'current' : ''}>
                    <div>
                      <b style={{ width: (100 * progress) / all.length + '%' }} />
                    </div>
                    {({ 2: 'Final', 4: 'Semi', 8: 'Quartas', 16: 'Oitavas' } as Record<number, string>)[
                      s
                    ] || s}
                  </div>
                )
              })}
            </div>
          )}
          <nav>
            {r.stage !== 'lobby' && (
              <span className="matchNum">
                Jogo {Math.min(played + (m.winner ? 0 : 1), r.tracks.length - 1)} de{' '}
                {r.tracks.length - 1}
              </span>
            )}
            <CopyButton label={r.code} value={link} />
            <button
              className="icon"
              title="Sair da sala"
              aria-label="Sair da sala"
              onClick={() => F(true)}
            >
              <LogOut />
            </button>
          </nav>
        </div>
      </header>
      {!saved && <p className="danger">Sem espaço para salvar o progresso neste navegador.</p>}
      {!online && (
        <p className="notice" role="status">
          {status}
        </p>
      )}
      {r.stage === 'lobby' ? (
        <main className="shell lobby">
          <section className="panel invite">
            <div className="kicker">
              <Radio />
              Sala de espera
            </div>
            <h1>{r.code}</h1>
            <p>Compartilhe o código ou o convite para jogar em grupo.</p>
            <div className="row wrap">
              <CopyButton label="Copiar convite" value={link} style="primary" />
              <CopyButton label="Copiar código" value={r.code} />
            </div>
            <div className="facts">
              <span>
                <Music2 />
                {r.tracks.length} músicas
              </span>
              <b />
              <span>
                <Timer />
                {r.settings.timer ? r.settings.timer + 's' : 'Sem limite'}
              </span>
              <b />
              <span>
                <Radio />
                {r.settings.sync ? 'Sincronizado' : 'Independente'}
              </span>
            </div>
          </section>
          <div className="lobbyGrid">
            <section className="panel">
              <div className="panelTitle">
                <h2>
                  <Swords />
                  Primeiro confronto
                </h2>
                <button className="subtle" onClick={() => V(true)}>
                  <GitFork />
                  Ver chaveamento
                </button>
              </div>
              {[m.a, m.b].map((id, i) => (
                <Song
                  key={id}
                  n={i + 1}
                  t={r.tracks.find((t) => t.id === id)!}
                  open={host ? () => E(r.tracks.find((t) => t.id === id)) : undefined}
                />
              ))}
              {host ? (
                <>
                  <button className="primary w-full" onClick={() => send.current({ type: 'start' })}>
                    <Play />
                    Iniciar torneio
                  </button>
                  <p className="note">Mantenha esta aba aberta para receber os votos.</p>
                </>
              ) : (
                <p className="note">{online && status + ' · '} Aguardando o anfitrião iniciar.</p>
              )}
            </section>
            <People room={r} me={me} online={online} />
          </div>
        </main>
      ) : (
        <main className="full playArea">
          {r.stage === 'done' ? (
            <Final r={r} live={live} leave={exit} bracket={() => V(true)} />
          ) : (
            <Arena
              r={r}
              live={live}
              open={E}
              edit={editTrack}
              bracket={() => V(true)}
              blocked={show || !!edit || leaving}
            />
          )}
        </main>
      )}
      {show && <Bracket room={r} close={() => V(false)} />}
      {host && edit && (
        <Editor t={edit} preview={r.stage === 'lobby'} close={() => E(undefined)} save={editTrack} />
      )}
      {leaving && (
        <Modal
          title="Sair da sala?"
          close={() => {
            F(false)
            setDiscard(false)
          }}
        >
          <div className="form">
            <p>
              {host
                ? 'Os convidados serão desconectados. Você pode retomar a última sala neste navegador.'
                : 'Você poderá voltar usando o mesmo código.'}
            </p>
            {host && (
              <label className="row">
                <input
                  type="checkbox"
                  checked={discard}
                  onChange={(e) => setDiscard(e.target.checked)}
                />
                Apagar o progresso desta sala ao sair
              </label>
            )}
            <button
              className="primary"
              onClick={() => {
                if (
                  host &&
                  discard &&
                  read<{ room: Room } | null>('last', null)?.room?.code === entry.code
                )
                  write('last', null)
                exit()
              }}
            >
              {host && discard ? 'Encerrar e apagar progresso' : 'Sair da sala'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
export default function App() {
  const [entry, S] = useState<Entry>(),
    [invite, I] = useState('')
  useEffect(() => {
    const c = new URLSearchParams(location.search).get('sala')?.toUpperCase()
    if (c && /^[A-Z0-9]{6}$/.test(c)) I(c)
  }, [])
  function clear() {
    if (location.search) history.replaceState(null, '', location.pathname)
    I('')
  }
  return (
    <MotionConfig reducedMotion="user">
      {entry ? (
        <Session
          entry={entry}
          exit={() => {
            clear()
            S(undefined)
          }}
        />
      ) : (
        <Home
          invited={invite}
          clear={clear}
          start={(e) => {
            clear()
            S(e)
          }}
        />
      )}
    </MotionConfig>
  )
}
