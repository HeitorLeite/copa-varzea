"use client";
import QRCode from "qrcode";
import { useCallback, useEffect, useRef, useState } from "react";
import { db, spotifyLogin, importPlaylist } from "./lib";
type Song = { id: string; title: string; artist: string; cover: string; url: string; chorus: number | null };
type Match = { id: string; round: number; pos: number; a: string; b: string | null; winner: string | null; status: string; ends_at: string | null; votes_a: number; votes_b: number; voters: string[] };
const norm = (s: string) => s.normalize("NFD").toLowerCase().replace(/[^a-z0-9]/g, "");

export default function Page() {
  const [uid, setUid] = useState(""), [code, setCode] = useState(""), [nick, setNick] = useState(""), [msg, setMsg] = useState("");
  const [room, setRoom] = useState<any>(null), [players, setPlayers] = useState<any[]>([]), [matches, setMatches] = useState<Match[]>([]);
  const [songs, setSongs] = useState<Record<string, Song>>({}), [audio, setAudio] = useState<Record<string, string>>({});
  const [size, setSize] = useState(16), [mine, setMine] = useState("");
  const started = useRef(false);
  const [now, setNow] = useState(Date.now()), [secs, setSecs] = useState(30), [qr, setQr] = useState(""), [award, setAward] = useState("");
  const closed = useRef("");

  const load = useCallback(async (id: string) => {
    const [r, p, m, s] = await Promise.all([
      db.from("rooms").select().eq("id", id).single(), db.from("players").select().eq("room_id", id),
      db.from("matches").select().eq("room_id", id).order("round").order("pos"), db.from("songs").select(),
    ]);
    setRoom(r.data); setPlayers(p.data ?? []); setMatches(m.data ?? []);
    setSongs(Object.fromEntries((s.data ?? []).map((x: Song) => [x.id, x])));
  }, []);

  async function enter(c: string, n: string) {
    const { data, error } = await db.rpc("join_room", { p_code: c, p_nick: n });
    if (error) return setMsg(error.message);
    localStorage.setItem("sala", c); localStorage.setItem("nick", n);
    history.replaceState(null, "", "?sala=" + c); load(data);
  }

  useEffect(() => {
    if (started.current) return; started.current = true;
    (async () => {
      let { data: { session } } = await db.auth.getSession();
      if (!session) session = (await db.auth.signInAnonymously()).data.session;
      if (!session) return setMsg("Ative o login anônimo no Supabase.");
      setUid(session.user.id);
      const q = new URLSearchParams(location.search), sp = q.get("code");
      const c = q.get("sala") ?? localStorage.getItem("sala") ?? "", n = localStorage.getItem("nick") ?? "";
      setCode(c); setNick(n);
      if (sp) {
        history.replaceState(null, "", "/");
        try { setMsg(`${await importPlaylist(sp)} músicas importadas.`); } catch (e: any) { setMsg(e.message); }
      }
      if (c && n && c === localStorage.getItem("sala")) enter(c, n);
    })();
  }, []);

  useEffect(() => {
    if (!room?.id) return;
    const ch = db.channel(room.id);
    for (const table of ["rooms", "players", "matches"])
      ch.on("postgres_changes", { event: "*", schema: "public", table }, () => load(room.id));
    ch.subscribe((s) => { if (s === "SUBSCRIBED") load(room.id); });
    return () => { db.removeChannel(ch); };
  }, [room?.id, load]);

  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t); }, []);
  useEffect(() => { if (room?.code) QRCode.toDataURL(`${location.origin}/?sala=${room.code}`).then(setQr); }, [room?.code]);
  useEffect(() => {
    const m = matches.find((x) => x.status !== "closed");
    if (room?.host_id !== uid || m?.status !== "open" || !m.ends_at || now < Date.parse(m.ends_at) || closed.current === m.id + m.ends_at) return;
    closed.current = m.id + m.ends_at; rpc("close_vote", { p_match: m.id });
  }, [now, matches, room, uid]);
  useEffect(() => {
    if (room?.status !== "done") return;
    db.from("votes").select().in("match_id", matches.map((m) => m.id)).then(({ data }) => {
      const hits: Record<string, number> = {};
      for (const v of data ?? []) if (matches.find((m) => m.id === v.match_id)?.winner === v.song_id) hits[v.user_id] = (hits[v.user_id] ?? 0) + 1;
      const best = Math.max(0, ...Object.values(hits));
      setAward(players.filter((x) => best && hits[x.user_id] === best).map((x) => x.nickname).join(", "));
    });
  }, [room?.status, matches, players]);

  async function rpc(fn: string, args: object) {
    const { error } = await db.rpc(fn, args);
    setMsg(error ? error.message : "");
    if (!error) load(room.id);
    return !error;
  }
  async function create() {
    const { data, error } = await db.rpc("create_room", { p_name: "Copa da Várzea", p_nick: nick });
    if (error) return setMsg(error.message);
    setCode(data); enter(data, nick);
  }
  function loadFiles(files: FileList) {
    const found: Record<string, string> = {};
    for (const s of Object.values(songs))
      for (const f of Array.from(files)) if (norm(f.name).includes(norm(s.title))) found[s.id] = URL.createObjectURL(f);
    setAudio((a) => ({ ...a, ...found })); setMsg(`${Object.keys(found).length} áudios associados.`);
  }

  if (!room) return (
    <main className="home">
      <h1>Copa da Várzea</h1>
      <p>Uma playlist. Vários amigos. Apenas uma campeã.</p>
      <input placeholder="Seu apelido" maxLength={24} value={nick} onChange={(e) => setNick(e.target.value)} />
      <button disabled={!uid || !nick.trim()} onClick={create}>Criar sala</button>
      <input placeholder="Código da sala" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
      <button disabled={!uid || !nick.trim() || code.length < 6} onClick={() => enter(code, nick)}>Entrar na sala</button>
      <button className="ghost" disabled={!uid} onClick={spotifyLogin}>Importar playlist (apresentador)</button>
      <p role="status">{msg}</p>
    </main>
  );

  const host = room.host_id === uid;
  const match = matches.find((m) => m.status !== "closed");
  const last = [...matches].reverse().find((m) => m.status === "closed" && m.b);
  const champ = songs[room.champion];

  async function vote(id: string) { if (await rpc("cast_vote", { p_match: match!.id, p_song: id })) setMine(match!.id + id); }

  function card(id: string, side: "a" | "b") {
    const s = songs[id];
    if (!s) return null;
    const player = () => document.getElementById("au" + id) as HTMLAudioElement;
    const jump = (t: number) => { player().currentTime = t; player().play().catch(() => setMsg("O navegador bloqueou. Aperte play.")); };
    return (
      <article className={side} key={id}>
        <img src={s.cover} alt="" /><h2>{s.title}</h2><p>{s.artist}</p>
        <a href={s.url} target="_blank">Abrir no Spotify</a>
        {host && <div>
          <input type="number" min={0} placeholder="Refrão (segundos)" defaultValue={s.chorus ?? ""} key={"c" + s.chorus} onBlur={async (e) => {
            await db.from("songs").update({ chorus: e.target.value === "" ? null : Math.floor(+e.target.value) }).eq("id", id); load(room.id);
          }} />
        </div>}
        {host && (audio[id] ? <>
          <audio id={"au" + id} src={audio[id]} controls
            onLoadedMetadata={(e) => { e.currentTarget.currentTime = s.chorus ?? 0; }}
            onPlay={(e) => {  document.querySelectorAll("audio").forEach((x) => x !== e.currentTarget && x.pause()); }}
            onError={() => setMsg("Não deu para tocar este arquivo.")} />
          <div>
            <button className="ghost" disabled={s.chorus == null} onClick={() => jump(s.chorus!)}>Ir para o refrão</button>
            <button className="ghost" onClick={() => jump(0)}>Do começo</button>
            <button className="ghost" onClick={async () => {
              await db.from("songs").update({ chorus: Math.floor(player().currentTime) }).eq("id", id); load(room.id);
            }}>Marcar refrão aqui</button>
          </div>
          <small>{s.chorus == null ? "🔴 Sem refrão marcado" : `🟢 Refrão em ${s.chorus}s`}</small>
        </> : <label>Escolher áudio<input type="file" accept="audio/*" onChange={(e) => e.target.files?.[0] && setAudio({ ...audio, [id]: URL.createObjectURL(e.target.files[0]) })} /></label>)}
        {match?.status === "open" && <button onClick={() => vote(id)}>{mine === match.id + id ? "Voto registrado ✓" : "Votar nesta"}</button>}
        {match?.status === "open" && host && <button className="ghost" onClick={() => rpc("close_vote", { p_match: match.id, p_minerva: id })}>Encerrar (desempate: esta)</button>}
      </article>
    );
  }

  return (
    <main>
      <header><b>{room.name}</b><button className="ghost" onClick={() => navigator.clipboard.writeText(location.href)}>Copiar convite {room.code}</button></header>
      <p role="status">{msg}</p>
      {room.status === "lobby" && qr && <img src={qr} alt="QR Code do convite" width={180} />}
      {host && <label>Carregar áudios (nome do arquivo com o título)<input type="file" accept="audio/*" multiple onChange={(e) => e.target.files && loadFiles(e.target.files)} /></label>}
      {room.status === "lobby" && (host ? <>
        <select value={size} onChange={(e) => setSize(+e.target.value)}>
          {[4, 8, 16, 32, 64, 128, 256, 10000].map((n) => <option key={n} value={n}>{n === 10000 ? "Todas" : n} músicas</option>)}
        </select>
        <button onClick={() => rpc("start_cup", { p_room: room.id, p_size: size })}>Sortear e começar</button>
      </> : <h2>Aguardando o apresentador começar.</h2>)}
      {room.status === "playing" && match && <>
        <h1>Rodada {match.round}, confronto {match.pos + 1}</h1>
        <section>{card(match.a, "a")}<strong>VS</strong>{card(match.b!, "b")}</section>
        {host && match.status === "pending" && <button onClick={() => rpc("open_vote", { p_match: match.id, p_seconds: secs })}>Abrir votação</button>}
        {host && <select value={secs} onChange={(e) => setSecs(+e.target.value)}>{[10, 15, 30, 45, 60, 90].map((n) => <option key={n} value={n}>{n} segundos</option>)}</select>}
        {match.status === "open" && match.ends_at && <div className="timer">{Math.max(0, Math.ceil((Date.parse(match.ends_at) - now) / 1000))}</div>}
        {host && match.status === "open" && <button onClick={() => rpc("close_vote", { p_match: match.id })}>Encerrar votação</button>}
      </>}
      {champ && <div className="champ"><h1>Campeã da Copa da Várzea</h1><img src={champ.cover} alt="" /><h2>{champ.title}</h2><p>{champ.artist}</p></div>}
      <ul>{players.map((p) => <li key={p.user_id}>{p.user_id === room.host_id && "👑 "}{p.nickname}{match?.status === "open" && (match.voters.includes(p.user_id) ? " ✓ votou" : " aguardando")}</li>)}</ul>
      {last && <div className="result" key={last.id}><h2>Último resultado</h2>{([[last.a, last.votes_a], [last.b!, last.votes_b]] as [string, number][]).map(([id, n]) => {
        const pct = Math.round((n * 100) / (last.votes_a + last.votes_b || 1));
        return <div key={id} className={id === last.winner ? "win" : ""}>{songs[id]?.title}: {n} votos ({pct}%)<i style={{ width: pct + "%" }} /></div>;
      })}</div>}
      {award && <p>Prêmio O Visionário: <b>{award}</b></p>}
      {room.status === "done" && <button onClick={() => { localStorage.removeItem("sala"); location.href = "/"; }}>Criar nova competição</button>}
      <details><summary>Chaveamento</summary>
        <div className="bracket">{[...new Set(matches.map((m) => m.round))].map((r) => <ol key={r}>{matches.filter((m) => m.round === r).map((m) =>
          <li key={m.id}>{[m.a, m.b].map((id, i) => <div key={i} className={id && m.winner === id ? "win" : ""}>{id ? songs[id]?.title : "Classificada direto"}</div>)}</li>)}</ol>)}</div>
      </details>
    </main>
  );
}
