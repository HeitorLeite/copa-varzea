import React, { useState, useEffect, useRef } from 'react'
import { ResultCard } from './ResultCard'
import {
  Check,
  Crown,
  Users,
  GitFork,
  Link2,
  Radio,
  Eye,
  ArrowRight,
  Trophy,
  Volume2,
  Timer,
  Flag,
  Swords,
  LockKeyhole,
  HeartCrack,
  Flame,
  RotateCcw,
} from 'lucide-react'
import { motion } from 'framer-motion'
import { type Room, type Track, type Match, HOST, keyFor, phase, count, podium, rounds } from './engine'
import type { useLive } from './live'
import { Player } from './Player'
import { Modal, Art } from './Playlist'
type Live = ReturnType<typeof useLive>
const get = (r: Room, id: string) => r.tracks.find((t) => t.id === id)
const title = (r: Room, id: string) => get(r, id)?.title || 'A definir'
export function People({ room: r, me, online }: { room: Room; me: string; online: boolean }) {
  const connected = r.players.filter((p) => p.online)
  return (
    <aside className="panel people">
      <div className="panelTitle">
        <h3>
          <Users />
          Participantes
        </h3>
        <span className="counter">{connected.length}</span>
      </div>
      <div className="roster">
        {r.players.map((p) => (
          <div className={'person ' + (!p.online ? 'offline' : '')} key={p.id}>
            <span
              className="avatar"
              style={{ backgroundColor: p.color + '21', color: p.color, borderColor: p.color + '50' }}
            >
              {p.name.slice(0, 1).toUpperCase()}
            </span>
            <div className="name">
              <strong>
                {p.name}
                {p.id === HOST && <Crown />}
              </strong>
              <small>
                {p.id === me ? 'Você · ' : ''}
                {!p.online
                  ? 'Offline'
                  : r.stage !== 'lobby' && r.voted.includes(p.id)
                    ? 'Votou'
                    : 'Online'}
              </small>
            </div>
            {r.stage !== 'lobby' && r.voted.includes(p.id) ? (
              <Check className="green" size={16} />
            ) : (
              p.online && <span className="dot" />
            )}
          </div>
        ))}
      </div>
      {!online && <small>Conexão pendente</small>}
    </aside>
  )
}
export function Bracket({ room: r, close }: { room: Room; close: () => void }) {
  const [focus, F] = useState<Match>(),
    active = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    active.current?.scrollIntoView({ block: 'center', inline: 'center' })
  }, [])
  return (
    <Modal title="Chaveamento" close={close} wide>
      <div className="tree" tabIndex={0}>
        <div className="branches">
          {rounds(r.tracks.length).map((s, i) => (
            <div className="branch" key={s}>
              <h4>{phase(s)}</h4>
              {r.matches
                .filter((x) => x.round === s)
                .map((m, j) => (
                  <div className={'twig ' + (j % 2 ? 'lower' : 'upper')} key={m.id}>
                    <button
                      ref={m.id === r.index ? active : null}
                      className={
                        'node ' +
                        (m.id === r.index ? 'active ' : '') +
                        (m.id === focus?.id ? 'chosen' : '')
                      }
                      onClick={() => F(m)}
                    >
                      {[m.a, m.b].map((id, k) => (
                        <span
                          key={k}
                          className={m.winner && id === m.winner ? 'winner' : m.winner ? 'out' : ''}
                        >
                          <b>
                            {id
                              ? title(r, id)
                              : m.bye
                                ? 'Passagem direta'
                                : 'Vencedora do jogo ' + (m.number * 2 - 1 + k)}
                          </b>
                          <em>{m.result ? count(m.result, id) : '–'}</em>
                        </span>
                      ))}
                    </button>
                  </div>
                ))}
            </div>
          ))}
        </div>
      </div>
      {focus ? (
        <div className="details">
          <b>
            {phase(focus.round)} · {focus.number}
          </b>
          <p>
            {title(r, focus.a)} {focus.bye ? 'passa direto' : ' × ' + title(r, focus.b)}
          </p>
          <small>
            {focus.winner
              ? 'Classificada · ' + title(r, focus.winner)
              : focus.id === r.index
                ? 'Confronto atual'
                : 'Em breve'}
          </small>
        </div>
      ) : (
        <p className="note">
          Role para ver a árvore completa e selecione um confronto para ver os detalhes.
        </p>
      )}
    </Modal>
  )
}
function Clock({ r, live }: { r: Room; live: Live }) {
  const [now, N] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => N(Date.now()), 250)
    return () => clearInterval(t)
  }, [])
  const seconds = Math.max(0, Math.ceil((r.deadline - now - live.offset.current) / 1000))
  return (
    <strong className={seconds <= 5 ? 'amber' : ''}>
      <Timer size={15} />
      {r.stage === 'result' ? 'Próximo em ' : ''}
      {seconds}s
    </strong>
  )
}
function Scores({ r, id }: { r: Room; id: string }) {
  const n = count(r.ballots, id),
    total = Object.keys(r.ballots).length,
    pct = Math.round((100 * n) / Math.max(1, total))
  return (
    <div className="scores">
      <div className="between">
        <strong>
          {n} {n === 1 ? 'voto' : 'votos'}
        </strong>
        <motion.b initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
          {pct}%
        </motion.b>
      </div>
      <div className="meter">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: pct + '%' }}
          transition={{ duration: 0.75, ease: 'easeOut' }}
        />
      </div>
      <div className="chips">
        {r.players
          .filter((p) => r.ballots[p.id] === id)
          .map((p, i) => (
            <motion.span
              key={p.id}
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.15 + i * 0.05 }}
              style={{ color: p.color, backgroundColor: p.color + '18', borderColor: p.color + '3d' }}
            >
              {p.name}
            </motion.span>
          ))}
      </div>
    </div>
  )
}
function Wheel({ side }: { side: number }) {
  return (
    <div className="rolling" role="status">
      <div className="spinbox">
        <strong>Roleta de desempate</strong>
        <b>▼</b>
        <motion.div
          className="wheel"
          initial={{ rotate: 0 }}
          animate={{ rotate: 1800 + (side === 1 ? 90 : 270) }}
          transition={{ duration: 2.6, ease: [0.12, 0.65, 0.16, 1] }}
        >
          <span>1</span>
          <span>2</span>
        </motion.div>
      </div>
    </div>
  )
}
type ArenaProps = {
  r: Room
  live: Live
  open: (t: Track) => void
  edit: (t: Track) => void
  bracket: () => void
  blocked: boolean
}
export function Arena({ r, live, open, edit, bracket, blocked }: ArenaProps) {
  const { host, me, send, online, play, audio } = live
  const m = r.matches[r.index],
    key = keyFor(m)
  const [spun, spunNow] = useState('')
  const rolling = m.decision === 'wheel' && spun !== key
  useEffect(() => {
    if (!rolling) return
    const timer = setTimeout(() => spunNow(key), 2800)
    return () => clearTimeout(timer)
  }, [rolling, key])
  const voting = r.stage === 'vote',
    tie = r.stage === 'tie',
    sync = r.settings.sync
  const cast = (track: string) => {
    if (voting && (host || online) && !blocked) send.current({ type: 'vote', person: me, track, key })
  }
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.repeat ||
        blocked ||
        (e.target as HTMLElement)?.closest('input,textarea,select,[contenteditable],dialog')
      )
        return
      if (e.key === '1' || e.key === '2') {
        e.preventDefault()
        cast(e.key === '1' ? m.a : m.b)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  const status = voting
    ? m.attempt > 1
      ? 'Nova votação'
      : 'Votação aberta'
    : tie
      ? 'Empate'
      : m.decision === 'host'
        ? 'Voto de Minerva'
        : m.decision === 'wheel'
          ? 'Desempate por roleta'
          : 'Votos revelados'
  const matches = r.matches.filter((x) => x.round === m.round && !x.bye)
  const connected = r.players.filter((x) => x.online)
  const votes = connected.filter((x) => r.voted.includes(x.id)).length
  return (
    <>
      <div className="gameTop">
        <div className="row wrap">
          <strong className={voting ? 'green' : 'amber'}>
            {voting ? <Radio /> : <Flag />}
            {status}
          </strong>
          {r.deadline > 0 && <Clock r={r} live={live} />}
          <span className="muted">
            {voting
              ? votes + ' de ' + connected.length + ' votaram'
              : m.winner && !rolling
                ? 'Venceu · ' + title(r, m.winner)
                : ''}
          </span>
        </div>
        <button className="small" onClick={bracket}>
          <GitFork />
          Ver chaveamento
        </button>
      </div>
      <div className="arena">
        <div className="side">
          <People room={r} me={me} online={online} />
          <div className="panel tip">
            <LockKeyhole />
            {voting
              ? 'Voto secreto. Você pode mudar até a revelação.'
              : 'Confira a escolha de cada participante nos resultados.'}
          </div>
        </div>
        {[m.a, m.b].map((id, i) => {
          const t = get(r, id)!,
            won = m.winner === id && !rolling,
            voted = r.ballots[me] === id
          return (
            <React.Fragment key={m.id + '-' + i}>
              {i === 1 && (
                <div className="versusPanel">
                  <b>{phase(m.round)}</b>
                  <em>VS</em>
                  <small>
                    <span>Confronto</span>
                    <br />
                    <span>
                      {matches.indexOf(m) + 1} de {matches.length}
                    </span>
                  </small>
                </div>
              )}
              <motion.section
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3 }}
                className={'fighter ' + (i ? 'pink' : 'blue') + (won ? ' won' : '')}
              >
                <div className="songHead">
                  <span className="seat">{i + 1}</span>
                  <div className="min-w-0">
                    <h2 title={t.title}>{t.title}</h2>
                    <p title={t.artist}>{t.artist}</p>
                  </div>
                </div>
                <Player
                  track={t}
                  edit={host ? edit : undefined}
                  change={host ? () => open(t) : undefined}
                  sync={!host && sync}
                  command={!host && sync ? audio : undefined}
                  broadcast={host && sync ? (msg) => play.current(msg) : undefined}
                />
                {(host || won) && (
                  <div className="fighterTools">
                    {host && (
                      <button className="subtle" onClick={() => open(t)}>
                        <Link2 />
                        Trocar link/embed
                      </button>
                    )}
                    {won && (
                      <strong>
                        <Crown />
                        Vencedora
                      </strong>
                    )}
                  </div>
                )}
                {voting ? (
                  <button
                    disabled={!host && !online}
                    aria-pressed={voted}
                    className={'vote ' + (voted ? 'picked' : '')}
                    onClick={() => cast(id)}
                  >
                    {voted ? <Check /> : <kbd>{i + 1}</kbd>}
                    {voted ? 'Seu voto' : 'Votar nesta música'}
                  </button>
                ) : (
                  <Scores r={r} id={id} />
                )}
                {tie && host && (
                  <button className="vote" onClick={() => send.current({ type: 'decide', track: id })}>
                    <Crown />
                    Desempatar por esta
                  </button>
                )}
              </motion.section>
            </React.Fragment>
          )
        })}
      </div>
      <div className="panel dock">
        <div className="row wrap">
          <button
            className={'small ' + (sync ? 'synced' : '')}
            disabled={!host}
            onClick={() => send.current({ type: 'sync' })}
          >
            <Volume2 />
            {sync ? 'Sincronizado' : 'Independente'}
          </button>
          {host && (
            <label className="row">
              <input
                type="checkbox"
                checked={r.settings.auto}
                onChange={() => send.current({ type: 'auto' })}
              />
              Avançar em 4s
            </label>
          )}
        </div>
        <div className="row hints">
          <kbd>1</kbd>
          <kbd>2</kbd> para votar
        </div>
        {host && !tie ? (
          <button
            className="primary"
            disabled={rolling}
            onClick={() => send.current({ type: voting ? 'reveal' : 'advance' })}
          >
            {voting ? (
              <>
                <Eye />
                Revelar votos
              </>
            ) : (
              <>
                {m.round === 2 ? 'Ver pódio' : 'Próximo confronto'}
                <ArrowRight />
              </>
            )}
          </button>
        ) : (
          <span className="muted">
            {tie
              ? 'O anfitrião decide o empate.'
              : voting
                ? 'Escolha sua favorita.'
                : 'Aguarde o anfitrião.'}
          </span>
        )}
      </div>
      {rolling && <Wheel side={m.winner === m.a ? 1 : 2} />}
    </>
  )
}
function Battle({ r, m, pct }: { r: Room; m?: Match; pct?: number }) {
  if (!m) return <small>Sem votos</small>
  return (
    <>
      <strong>
        {title(r, m.a)} × {title(r, m.b)}
      </strong>
      <p>
        {count(m.result!, m.a)} a {count(m.result!, m.b)}{' '}
        {pct !== undefined ? ' · ' + Math.round(pct) + ' p.p.' : ''}
      </p>
    </>
  )
}
export function Final({
  r,
  live,
  leave,
  bracket,
}: {
  r: Room
  live: Live
  leave: () => void
  bracket: () => void
}) {
  const data = podium(r),
    top = get(r, data.winner)!
  return (
    <div className="final">
      <div className="confetti" aria-hidden="true">
        {Array.from({ length: 94 }, (_, i) => (
          <i
            key={i}
            style={{
              left: ((i * 47) % 101) + '%',
              background: ['#ffcf5b', '#52e3ff', '#f274c7', '#fff'][i % 4],
              animationDelay: (i % 20) * 0.11 + 's',
              animationDuration: 2.5 + (i % 5) * 0.6 + 's',
            }}
          />
        ))}
      </div>
      <div className="kicker">
        <Trophy />
        Campeã da copa
      </div>
      <h1>{top.title}</h1>
      <p>{top.artist}</p>
      <div className="podium">
        <div className="panel">
          <Player
            track={top}
            sync={!live.host && r.settings.sync}
            broadcast={live.host ? (msg) => live.play.current(msg) : undefined}
            command={live.audio}
          />
        </div>
        <section className="panel">
          <h2>
            <Trophy />
            Pódio
          </h2>
          {[data.winner, data.second, ...data.semis].map((id, i) => {
            const t = get(r, id)!
            return (
              <div className="place" key={id}>
                <b>{[1, 2, 3, 3][i]}º</b>
                <Art t={t} />
                <div className="name">
                  <strong>{t.title}</strong>
                  <small>{t.artist}</small>
                </div>
              </div>
            )
          })}
          <button className="small w-full" onClick={bracket}>
            <GitFork />
            Ver chaveamento
          </button>
        </section>
      </div>
      <ResultCard room={r} />
      <div className="statistics">
        <article className="panel">
          <h3>
            <Swords />
            Batalha mais acirrada
          </h3>
          <Battle r={r} m={data.tight} />
        </article>
        <article className="panel">
          <h3>
            <Flame />
            Maior lavada
          </h3>
          <Battle r={r} m={data.landslide} pct={data.landslide ? data.pct(data.landslide) : 0} />
        </article>
        <article className="panel">
          <h3>
            <HeartCrack />
            Voto do contra
          </h3>
          <strong>{data.against.map((p) => p.name).join(', ') || 'Ninguém'}</strong>
          <p>
            {data.against[0]?.total || 0}{' '}
            {data.against[0]?.total === 1 ? 'voto em eliminada' : 'votos em eliminadas'}
          </p>
        </article>
      </div>
      <div className="row wrap endActions">
        <button className="primary" onClick={leave}>
          <RotateCcw />
          Nova copa
        </button>
        <span>
          {r.tracks.length} músicas · {r.players.length} participantes
        </span>
      </div>
      <People room={r} me={live.me} online={live.online} />
    </div>
  )
}
