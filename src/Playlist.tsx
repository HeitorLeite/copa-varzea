import React, { useEffect, useRef, useState } from 'react'
import {
  X,
  Play,
  ChevronRight,
  Download,
  Link2,
  Search,
  Check,
  Disc3,
  FileSpreadsheet,
  ExternalLink,
  Library,
  RotateCcw,
  Trash2,
  Plus,
} from 'lucide-react'
import { motion } from 'framer-motion'
import { type Track } from './engine'
import {
  library,
  demo,
  apiEnabled,
  mergeKnown,
  saveEdit,
  request,
  searchLink,
  catalogue,
} from './library'
import { time, youtube, PLAYLIST, spotify, links, parseCSV, exportCSV, unique } from './import'
import { Player } from './Player'

export function Modal({
  close,
  children,
  title,
  wide = false,
}: {
  close: () => void
  children: React.ReactNode
  title: string
  wide?: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = dialog.current
    d?.showModal()
    return () => d?.close()
  }, [])
  return (
    <dialog
      className={wide ? 'wide' : ''}
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === dialog.current) close()
      }}
      aria-label={title}
    >
      <motion.div className="modal" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}>
        <div className="mhead">
          <h2>{title}</h2>
          <button className="icon" aria-label="Fechar" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </motion.div>
    </dialog>
  )
}
export function Art({ t }: { t: Track }) {
  return (
    <span className="art">
      <Disc3 />
      {(t.cover || t.youtubeVideoId) && (
        <img
          loading="lazy"
          alt=""
          src={t.cover || 'https://i.ytimg.com/vi/' + t.youtubeVideoId + '/mqdefault.jpg'}
          onError={(e) => (e.currentTarget.style.display = 'none')}
        />
      )}
    </span>
  )
}
export function Song({
  t,
  n,
  open,
  children,
}: {
  t: Track
  n?: number
  open?: () => void
  children?: React.ReactNode
}) {
  return (
    <div className="song">
      <button className="songBtn" disabled={!open} onClick={open} title={t.title + ' • ' + t.artist}>
        {!!n && <span className="index">{String(n).padStart(2, '0')}</span>}
        <Art t={t} />
        <span className="name">
          <strong>{t.title}</strong>
          <small>{t.artist}</small>
        </span>
        {!t.youtubeVideoId && <small className="amber">Sem vídeo</small>}
        {t.durationSeconds > 0 && <time>{time(t.durationSeconds)}</time>}
        {open && <ChevronRight size={15} />}
      </button>
      {children}
    </div>
  )
}
function useConfig() {
  const [cfg, C] = useState({ youtube: false, spotify: false })
  useEffect(() => {
    if (apiEnabled)
      request('config', {})
        .then(C)
        .catch(() => {})
  }, [])
  return cfg
}
export function Editor({
  t,
  close,
  save,
  preview = true,
}: {
  t: Track
  close: () => void
  save: (t: Track) => void
  preview?: boolean
}) {
  const [track, D] = useState(t),
    [input, I] = useState(t.youtubeVideoId ? 'https://youtu.be/' + t.youtubeVideoId : ''),
    [busy, B] = useState(false),
    [err, E] = useState('')
  const cfg = useConfig()
  function change(s: string) {
    I(s)
    E('')
    const id = youtube(s),
      sp = spotify(s)
    if (id || !s) D({ ...track, youtubeVideoId: id })
    else if (sp) {
      const known = catalogue.find((x) => x.spotifyTrackId === sp)
      if (known?.youtubeVideoId) {
        D({ ...track, youtubeVideoId: known.youtubeVideoId })
        I('https://youtu.be/' + known.youtubeVideoId)
      } else E('Este link do Spotify não tem vídeo associado. Cole o link do YouTube.')
    } else E('Use um link de vídeo ou um ID de 11 caracteres.')
  }
  async function lookup() {
    B(true)
    try {
      const result = await request('youtube', { q: track.title + ' ' + track.artist })
      change(result.youtubeVideoId)
    } catch (e) {
      E((e as Error).message)
    } finally {
      B(false)
    }
  }
  return (
    <Modal close={close} title="Editar música">
      <div className="form">
        <div className="pair">
          <label>
            Título
            <input
              value={track.title}
              maxLength={240}
              onChange={(e) => D({ ...track, title: e.target.value })}
            />
          </label>
          <label>
            Artista
            <input
              value={track.artist}
              maxLength={320}
              onChange={(e) => D({ ...track, artist: e.target.value })}
            />
          </label>
        </div>
        <label>
          Trocar link/embed
          <input
            placeholder="Link do YouTube ou ID do vídeo"
            value={input}
            onChange={(e) => change(e.target.value)}
          />
        </label>
        {err && (
          <p role="alert" className="danger">
            {err}
          </p>
        )}
        <div className="row wrap">
          <a href={searchLink(track)} className="subtle" target="_blank" rel="noreferrer">
            <ExternalLink />
            Procurar no YouTube
          </a>
          {cfg.youtube && (
            <button disabled={busy} onClick={lookup} className="subtle">
              <Search />
              {busy ? 'Buscando…' : 'Buscar vídeo oficial no YouTube'}
            </button>
          )}
        </div>
        {preview && <Player track={track} edit={D} />}
        <button
          className="primary w-full"
          disabled={busy || !!err || !track.title.trim()}
          onClick={() => {
            save(track)
            close()
          }}
        >
          <Check />
          Salvar alterações
        </button>
      </div>
    </Modal>
  )
}
export function PlaylistModal({
  list,
  apply,
  close,
  startImport = false,
}: {
  list: Track[]
  apply: (t: Track[]) => void
  close: () => void
  startImport?: boolean
}) {
  const [tab, T] = useState(startImport ? 1 : 0),
    [term, Q] = useState(''),
    [edit, D] = useState<Track>(),
    [only, O] = useState(false)
  const [url, U] = useState(PLAYLIST),
    [raw, R] = useState(''),
    [msg, M] = useState(''),
    [busy, B] = useState(false),
    [append, A] = useState(false)
  const [staged, S] = useState(list),
    cfg = useConfig()
  const missing = staged.filter((t) => !t.youtubeVideoId).length
  const filtered = staged.filter(
    (t) =>
      (!only || !t.youtubeVideoId) &&
      (t.title + ' ' + t.artist).toLowerCase().includes(term.toLowerCase()),
  )
  function load(items: Track[], replace = false) {
    if (!items.length) throw Error('Nenhuma faixa válida encontrada.')
    const total = append && !replace ? unique([...staged, ...mergeKnown(items)]) : mergeKnown(items)
    S(total)
    M('')
    Q('')
    O(false)
    T(0)
  }
  function run(f: () => void) {
    try {
      f()
    } catch (e) {
      M((e as Error).message)
    }
  }
  async function fromSpotify() {
    B(true)
    M('')
    const normal = spotify(url, 'playlist') === spotify(PLAYLIST, 'playlist')
    try {
      if (!cfg.spotify && normal) {
        load(library)
        return
      }
      const data = await request('spotify', { url })
      load(data.tracks)
      if (data.skipped) M('Itens locais ou indisponíveis ignorados · ' + data.skipped)
    } catch (e) {
      if (normal) {
        load(library)
        M('Não foi possível atualizar pelo Spotify. A lista salva está disponível.')
      } else M((e as Error).message)
    } finally {
      B(false)
    }
  }
  function download() {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([exportCSV(staged)], { type: 'text/csv;charset=utf-8' }))
    a.download = 'Copa-Musical.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  }
  return (
    <Modal close={close} title="Playlist da copa" wide>
      <div className="tabs">
        {['Revisar', 'Spotify', 'Importar CSV', 'Colar links'].map((label, i) => (
          <button
            key={i}
            className={tab === i ? 'selected' : ''}
            onClick={() => {
              T(i)
              M('')
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === 0 ? (
        <div className="form">
          <div className="row wrap">
            <div className="search flex-1">
              <Search size={16} />
              <input
                autoFocus
                placeholder="Buscar música ou artista"
                value={term}
                onChange={(e) => Q(e.target.value)}
              />
            </div>
            <button className="small" onClick={download} disabled={!staged.length}>
              <Download />
              CSV
            </button>
            <button
              className="small"
              onClick={() => {
                T(3)
                A(true)
              }}
            >
              <Plus />
              Adicionar
            </button>
          </div>
          <div className="between">
            <small>
              {filtered.length} de {staged.length} músicas
            </small>
            {(!!missing || only) && (
              <button className="subtle amber" onClick={() => O(!only)}>
                {only ? 'Ver todas' : missing + ' sem vídeo'}
              </button>
            )}
          </div>
          <div className="scrollSongs">
            {filtered.map((t) => (
              <Song t={t} open={() => D(t)} key={t.id}>
                <button
                  className="icon remove"
                  onClick={() => S(staged.filter((x) => x.id !== t.id))}
                  aria-label={'Excluir ' + t.title}
                >
                  <Trash2 size={15} />
                </button>
              </Song>
            ))}
            {!filtered.length && <p className="muted">Nenhuma música encontrada.</p>}
          </div>
          <div className="between wrap">
            <button className="subtle" onClick={() => load(library, true)}>
              <RotateCcw />
              Restaurar as 128
            </button>
            <button
              className="primary"
              onClick={() => {
                apply(staged)
                staged.filter((t) => list.find((l) => l.id === t.id && l !== t)).forEach(saveEdit)
                close()
              }}
              disabled={staged.length < 2}
            >
              <Check />
              Usar {staged.length} músicas
            </button>
          </div>
        </div>
      ) : (
        <div className="form">
          {tab === 1 && (
            <>
              <label>
                URL da playlist do Spotify
                <input value={url} type="url" onChange={(e) => U(e.target.value)} />
              </label>
              <p className="muted">
                {cfg.spotify
                  ? 'A busca usa a API oficial do Spotify.'
                  : 'A playlist original já está salva com 128 músicas. Para carregar outra sem credenciais, importe o CSV ou cole os links.'}{' '}
                A reprodução é sempre pelo YouTube.
              </p>
              <button className="primary" disabled={busy} onClick={fromSpotify}>
                <Library />
                {busy ? 'Buscando músicas…' : cfg.spotify ? 'Importar do Spotify' : 'Carregar playlist'}
              </button>
              <button className="small" onClick={() => load(demo, true)}>
                <Play />
                Experimentar com 8 músicas de exemplo
              </button>
            </>
          )}
          {tab === 2 && (
            <>
              <p className="muted">
                Escolha um CSV do Exportify ou uma lista exportada pela Copa Musical. Os dados são lidos
                no seu navegador.
              </p>
              <label className="file">
                <FileSpreadsheet size={38} />
                Selecionar arquivo CSV
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={async (e) => {
                    const file = e.target.files?.[0]
                    if (!file) return
                    e.target.value = ''
                    if (file.size > 5e6) {
                      M('Escolha um CSV de até 5 MB.')
                      return
                    }
                    const text = await file.text()
                    run(() => load(parseCSV(text)))
                  }}
                />
              </label>
            </>
          )}
          {tab === 3 && (
            <>
              <label>
                Um vídeo ou faixa por linha
                <textarea
                  value={raw}
                  rows={7}
                  placeholder={
                    'https://youtu.be/JGwWNGJdvx8 | Shape of You | Ed Sheeran\nhttps://open.spotify.com/track/7qiZfU4dY1lWllzX7mPBI3'
                  }
                  onChange={(e) => R(e.target.value)}
                />
              </label>
              <p className="muted">
                Aceita IDs do YouTube e links do Spotify. Se quiser, separe o título, o artista e o
                refrão (mm:ss) com uma barra vertical |.
              </p>
              <button className="primary" onClick={() => run(() => load(links(raw)))}>
                <Link2 />
                Carregar links
              </button>
            </>
          )}
          <label className="row">
            <input type="checkbox" checked={append} onChange={(e) => A(e.target.checked)} />
            Adicionar à lista atual
          </label>
        </div>
      )}
      {msg && (
        <p className="amber" role="alert">
          {msg}
        </p>
      )}
      {edit && (
        <Editor
          t={edit}
          close={() => D(undefined)}
          save={(t) => S(staged.map((v) => (v.id === t.id ? t : v)))}
        />
      )}
    </Modal>
  )
}
