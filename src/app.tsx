function advance(g,ids,r){
 if(ids.length===1){g.room.status='done';g.room.champion=ids[0];return}
 let n=2**Math.ceil(Math.log2(ids.length))-ids.length,pos=0;
 while(ids.length){
 let a=ids.shift(),b=n-->0?null:ids.shift();
 g.matches.push({id:r+'-'+pos,round:r,pos:pos++,a,b,status:b?'pending':'closed',winner:b?null:a,voters:[],votes_a:0,votes_b:0})
 }
}
function act(g,k,op,p){
 const m=g.matches.find(x=>x.status!=='closed');
 if(!g.players.some(x=>x.user_id===k))return false;
 if(op==='cast_vote'){
 if(!m||m.id!==p.p_match||m.status!=='open'||Date.now()>=Date.parse(m.ends_at)||![m.a,m.b].includes(p.p_song))return false;
 g.ballots[k]=p.p_song;m.voters=Object.keys(g.ballots);return true
 }
 if(k!==g.room.host_id)return false
 if(op==='start_cup'&&g.room.status==='lobby'){
 let ids=Object.keys(g.songs);
 if(ids.length<2)return false;
 for(let i=ids.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[ids[i],ids[j]]=[ids[j],ids[i]]}
 g.room.status='playing';advance(g,ids.slice(0,p.p_size),1);return true
 }
 if(!m||m.id!==p.p_match)return false;
 if(op==='open_vote'&&m.status==='pending'){
 m.status='open';m.ends_at=new Date(Date.now()+p.p_seconds*1000).toISOString();return true
 }
 if(op!=='close_vote'||m.status!=='open')return false;
 m.votes_a=Object.values(g.ballots).filter(x=>x===m.a).length;m.votes_b=m.voters.length-m.votes_a;
 if(m.votes_a===m.votes_b&&!p.p_minerva){m.ends_at=new Date().toISOString();m.tie=true;return 'tie'}
 m.winner=m.votes_a===m.votes_b?p.p_minerva:m.votes_a>m.votes_b?m.a:m.b;
 m.status='closed';
 for(let id of m.voters)if(g.ballots[id]===m.winner)g.hits[id]=(g.hits[id]||0)+1;
 g.ballots={};
 if(g.matches.every(x=>x.status==='closed'))advance(g,g.matches.filter(x=>x.round===m.round).map(x=>x.winner),m.round+1);
 return true
}
let CLIENT=localStorage['cv-client']||'';
const PLAYLIST = "1W2H5h8wnTzA1VvW6OKilT";
const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");

async function token(body: Record<string, string>) {
  const r = await fetch("https://accounts.spotify.com/api/token", { method: "POST", body: new URLSearchParams({ client_id: CLIENT, ...body }) });
  if (!r.ok) throw new Error("Falha no login do Spotify");
  return (await r.json()).access_token as string;
}
async function spotifyLogin() {
  CLIENT=prompt('Client ID do Spotify para atualizar a playlist. Cadastre o retorno '+location.origin+location.pathname,CLIENT)?.trim();if(!CLIENT)return;localStorage['cv-client']=CLIENT;const verifier = b64(crypto.getRandomValues(new Uint8Array(48)));
  sessionStorage.setItem("verifier", verifier);
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  location.href = "https://accounts.spotify.com/authorize?" + new URLSearchParams({
    client_id: CLIENT, response_type: "code", redirect_uri: location.origin + location.pathname,
    scope: "playlist-read-private playlist-read-collaborative", code_challenge_method: "S256", code_challenge: b64(new Uint8Array(hash)),
  });
}
async function importPlaylist(code: string) {
  const access = await token({ grant_type: "authorization_code", code, redirect_uri: location.origin + location.pathname, code_verifier: sessionStorage.getItem("verifier") ?? "" });
  let url: string | null = `https://api.spotify.com/v1/playlists/${PLAYLIST}/items?limit=50`;
  let total = 0;const list=[];
  while (url) {
    const r: Response = await fetch(url, { headers: { Authorization: `Bearer ${access}` } });
    if (!r.ok) throw new Error(`Spotify respondeu ${r.status}`);
    const page = await r.json();
    const rows = page.items.map((x: any) => x.item ?? x.track).filter((t: any) => t?.id && t.type === "track").map((t: any) => ({
      spotify_id: t.id, title: t.name, artist: t.artists.map((a: any) => a.name).join(", "), cover: t.album.images[0]?.url, url: t.external_urls.spotify,
    }));
    rows.forEach(x=>list.push([x.title,x.artist,x.url,x.cover]));
    total += rows.length; url = page.next;
  }
  if(list.length<2)throw Error('Playlist vazia');localStorage['cv-list']=JSON.stringify(list);return total;
}

const {useRef,useState,useEffect}=React;
type Song = { id: string; title: string; artist: string; cover: string; url: string; chorus: number | null };
type Match = { id: string; round: number; pos: number; a: string; b: string | null; winner: string | null; status: string; ends_at: string | null; votes_a: number; votes_b: number; voters: string[] };
const norm = (s: string) => s.normalize("NFD").toLowerCase().replace(/[^a-z0-9]/g, "");

function Page() {
  const [uid, setUid] = useState(""), [code, setCode] = useState(""), [nick, setNick] = useState(""), [msg, setMsg] = useState("");
  const [room, setRoom] = useState<any>(null), [players, setPlayers] = useState<any[]>([]), [matches, setMatches] = useState<Match[]>([]);
  const [songs, setSongs] = useState<Record<string, Song>>({}), [audio, setAudio] = useState<Record<string, string>>({});
  const [size, setSize] = useState(16), [mine, setMine] = useState("");
  const started = useRef(false);
  const [now, setNow] = useState(Date.now()), [secs, setSecs] = useState(30), [qr, setQr] = useState(""), [award, setAward] = useState("");
  const closed = useRef("");

  const link=useRef<any>({peers:new Map()});
  const net=link.current;
  function show(s){
    setRoom(s.room);setMatches([...s.matches]);setPlayers([...s.players]);setSongs({...s.songs});setMine(s.mine||'');setAward(s.award||'');
    history.replaceState(null,'','?sala='+s.room.code);
    setMsg(s.matches.some(m=>m.tie&&m.status==='open')?'Empate! O anfitrião decide pelo botão da faixa.':'')
  }
  function publish(){
    let g=net.g;
    try{localStorage.setItem('cv-save',JSON.stringify(g))}catch{alert('Sem espaço para salvar a copa.')}
    let best=Math.max(0,...Object.values(g.hits));
    let award=g.room.status==='done'&&best?g.players.filter(x=>g.hits[x.user_id]===best).map(x=>x.nickname).join(', '):'';
    let m=g.matches.find(x=>x.status==='open');
    let view=k=>({room:g.room,players:g.players,matches:g.matches,songs:g.songs,award,mine:m&&g.ballots[k]?m.id+g.ballots[k]:''});
    show(view(g.room.host_id));
    net.peers.forEach((conn,k)=>{if(conn.open)conn.send(view(k))})
  }
  function cue(id,v){
    net.g.songs[id].chorus=v;localStorage.setItem('cue:'+id,JSON.stringify(v));publish()
  }
  function rpc(op,p){
    if(net.g){let result=act(net.g,uid,op,p);if(result)publish();else setMsg('Ação indisponível. Confira as músicas e a votação.');return result}
    if(net.conn?.open)net.conn.send({op,p});else setMsg('Sem conexão com o anfitrião.');return false
  }
  function connect(c,n,g=null){
    if(!/^[A-Z0-9]{6}$/.test(c)||!n.trim())return setMsg('Confira o apelido e o código.');
    localStorage.setItem('cv-name',n);setCode(c);setMsg('Conectando…');
    net.peer?.destroy();net.peers.clear();net.g=g;
    let pid='cvarzea27-'+c,peer=net.peer=g?new Peer(pid):new Peer();
    peer.on('error',e=>setMsg('Falha na conexão. Confira a sala e a rede. '+e.type));
    peer.on('disconnected',()=>{if(!peer.destroyed)peer.reconnect()});
    if(g){
      peer.on('connection',conn=>{
        let k;
        conn.on('data',d=>{
          if(!d||typeof d!=='object')return;
          if(!k){
            if(typeof d.token!=='string'||!/^[a-f0-9-]{36}$/.test(d.token)||typeof d.name!=='string'||!d.name.trim())return;
            g.tokens??={};k=g.tokens[d.token]??=crypto.randomUUID();
            if(!g.players.some(x=>x.user_id===k))g.players.push({user_id:k,nickname:d.name.trim().slice(0,24)});
            net.peers.set(k,conn);publish()
          }else if(net.peers.get(k)===conn&&d.op==='cast_vote'&&d.p&&act(g,k,d.op,d.p))publish()
        });
        conn.on('close',()=>{if(net.peers.get(k)===conn)net.peers.delete(k)})
      });
      peer.on('open',publish);return
    }
    function join(){
      if(peer.destroyed)return;
      let conn=net.conn=peer.connect(pid,{reliable:true});
      conn.on('open',()=>conn.send({name:n,token:uid}));
      conn.on('data',s=>{if(conn===net.conn)show(s)});
      conn.on('close',()=>{if(!peer.destroyed&&net.conn===conn){setMsg('Reconectando…');setTimeout(join,2500)}})
    }
    peer.on('open',join)
  }
  function enter(c,n){connect(c,n)}
  function create(){
    let c=Array.from(crypto.getRandomValues(new Uint8Array(6)),v=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[v%32]).join('');
    let list=JSON.parse(localStorage.getItem('cv-list')||'null')||catalog;
    let songs=Object.fromEntries(list.map(([title,artist,url,cover])=>{let id=url.split('/').pop();return [id,{id,title,artist,url,cover,chorus:JSON.parse(localStorage.getItem('cue:'+id)||'null')}]}));
    connect(c,nick,{room:{id:c,code:c,name:'Copa da Várzea',host_id:uid,status:'lobby'},players:[{user_id:uid,nickname:nick}],matches:[],songs,ballots:{},hits:{}})
  }
  function resume(){let g=JSON.parse(localStorage['cv-save']);setUid(g.room.host_id);connect(g.room.code,g.players[0].nickname,g)}
  useEffect(()=>{
    if(started.current)return;started.current=true;
    setUid(sessionStorage['cv-id']??=crypto.randomUUID());setNick(localStorage['cv-name']||'');
    let q=new URLSearchParams(location.search);setCode(q.get('sala')||'');
    if(q.has('code')){history.replaceState(null,'',location.pathname);importPlaylist(q.get('code')).then(n=>setMsg(n+' faixas importadas')).catch(e=>setMsg(e.message))}
  },[]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t); }, []);
  useEffect(() => { if(room?.code&&window.qrcode){const qr=qrcode(0,"M");qr.addData(location.href);qr.make();setQr(qr.createDataURL(5,4))} }, [room?.code]);
  useEffect(() => {
    const m = matches.find((x) => x.status !== "closed");
    if (room?.host_id !== uid || m?.status !== "open" || m.tie || !m.ends_at || now < Date.parse(m.ends_at) || closed.current === m.id + m.ends_at) return;
    closed.current = m.id + m.ends_at; rpc("close_vote", { p_match: m.id });
  }, [now, matches, room, uid]);
  function loadFiles(files: FileList) {
    const found: Record<string, string> = {};
    for (const s of Object.values(songs))
      for (const f of Array.from(files)) if (norm(f.name).includes(norm(s.title))) found[s.id] = URL.createObjectURL(f);
    setAudio((a) => ({ ...a, ...found })); setMsg(`${Object.keys(found).length} áudios associados.`);
  }

  if (!room) return (
    <main className="home">
      <h1>Copa da Várzea</h1>
      <p>Uma playlist. Vários amigos. Apenas uma campeã.</p><small>{JSON.parse(localStorage.getItem('cv-list')||'null')?.length||catalog.length} músicas disponíveis · sem cadastro</small>{localStorage['cv-save']&&<button onClick={resume}>Retomar minha copa · {JSON.parse(localStorage['cv-save']).room.code}</button>}
      <input placeholder="Seu apelido" maxLength={24} value={nick} onChange={(e) => setNick(e.target.value)} />
      <button disabled={!uid || !nick.trim()} onClick={create}>Criar sala</button>
      <input placeholder="Código da sala" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
      <button disabled={!uid || !nick.trim() || code.length < 6} onClick={() => enter(code, nick)}>Entrar na sala</button>
      <button className="ghost" disabled={!uid} onClick={spotifyLogin}>Atualizar catálogo pelo Spotify</button>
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
      <article className={side} key={match.id+id}>
        {s.cover?<img src={s.cover} alt="" />:<div className="disc">♫</div>}<h2>{s.title}</h2><p>{s.artist}</p>
        <a href={s.url} target="_blank">Abrir no Spotify</a>
        {host && <div>
          <input type="number" min={0} placeholder="Refrão (segundos)" defaultValue={s.chorus ?? ""} key={"c" + s.chorus} onBlur={async (e) => {
            cue(id,e.target.value === "" ? null : Math.max(0,Math.floor(+e.target.value)));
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
              cue(id,Math.floor(player().currentTime));
            }}>Marcar refrão aqui</button>
          </div>
          <small>{s.chorus == null ? "🔴 Sem refrão marcado" : `🟢 Refrão em ${s.chorus}s`}</small>
        </> : <label>Escolher áudio<input type="file" accept="audio/*" onChange={(e) => e.target.files?.[0] && setAudio({ ...audio, [id]: URL.createObjectURL(e.target.files[0]) })} /></label>)}
        {match?.status === "open" && !match.tie && <button onClick={() => vote(id)}>{mine === match.id + id ? "Voto registrado ✓" : "Votar nesta"}</button>}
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
        <p>Mantenha esta aba aberta durante a copa. O progresso fica salvo neste navegador.</p><select value={size} onChange={(e) => setSize(+e.target.value)}>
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
      {champ && <div className="champ"><h1>Campeã da Copa da Várzea</h1>{champ.cover&&<img src={champ.cover} alt="" />}<h2>{champ.title}</h2><p>{champ.artist}</p></div>}
      <ul>{players.map((p) => <li key={p.user_id}>{p.user_id === room.host_id && "👑 "}{p.nickname}{match?.status === "open" && (match.voters.includes(p.user_id) ? " ✓ votou" : " aguardando")}</li>)}</ul>
      {last && <div className="result" key={last.id}><h2>Último resultado</h2>{([[last.a, last.votes_a], [last.b!, last.votes_b]] as [string, number][]).map(([id, n]) => {
        const pct = Math.round((n * 100) / (last.votes_a + last.votes_b || 1));
        return <div key={id} className={id === last.winner ? "win" : ""}>{songs[id]?.title}: {n} votos ({pct}%)<i style={{ width: pct + "%" }} /></div>;
      })}</div>}
      {award && <p>Prêmio O Visionário: <b>{award}</b></p>}
      {room.status === "done" && <button onClick={() => { localStorage.removeItem("sala"); location.href = location.pathname; }}>Criar nova competição</button>}
      <details><summary>Chaveamento</summary>
        <div className="bracket">{[...new Set(matches.map((m) => m.round))].map((r) => <ol key={r}>{matches.filter((m) => m.round === r).map((m) =>
          <li key={m.id}>{[m.a, m.b].map((id, i) => <div key={i} className={id && m.winner === id ? "win" : ""}>{id ? songs[id]?.title : "Classificada direto"}</div>)}</li>)}</ol>)}</div>
      </details>
    </main>
  );
}

ReactDOM.createRoot(document.getElementById("app")).render(<Page/>);