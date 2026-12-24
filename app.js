"use strict";
function advance(g, ids, r) {
    if (ids.length === 1) {
        g.room.status = 'done';
        g.room.champion = ids[0];
        return;
    }
    let n = 2 ** Math.ceil(Math.log2(ids.length)) - ids.length, pos = 0;
    while (ids.length) {
        let a = ids.shift(), b = n-- > 0 ? null : ids.shift();
        g.matches.push({ id: r + '-' + pos, round: r, pos: pos++, a, b, status: b ? 'pending' : 'closed', winner: b ? null : a, voters: [], votes_a: 0, votes_b: 0 });
    }
}
function act(g, k, op, p) {
    const m = g.matches.find(x => x.status !== 'closed');
    if (!g.players.some(x => x.user_id === k))
        return false;
    if (op === 'cast_vote') {
        if (!m || m.id !== p.p_match || m.status !== 'open' || Date.now() >= Date.parse(m.ends_at) || ![m.a, m.b].includes(p.p_song))
            return false;
        g.ballots[k] = p.p_song;
        m.voters = Object.keys(g.ballots);
        return true;
    }
    if (k !== g.room.host_id)
        return false;
    if (op === 'start_cup' && g.room.status === 'lobby') {
        let ids = Object.keys(g.songs);
        if (ids.length < 2)
            return false;
        for (let i = ids.length - 1; i > 0; i--) {
            let j = Math.floor(Math.random() * (i + 1));
            [ids[i], ids[j]] = [ids[j], ids[i]];
        }
        g.room.status = 'playing';
        advance(g, ids.slice(0, p.p_size), 1);
        return true;
    }
    if (!m || m.id !== p.p_match)
        return false;
    if (op === 'open_vote' && m.status === 'pending') {
        m.status = 'open';
        m.ends_at = new Date(Date.now() + p.p_seconds * 1000).toISOString();
        return true;
    }
    if (op !== 'close_vote' || m.status !== 'open')
        return false;
    m.votes_a = Object.values(g.ballots).filter(x => x === m.a).length;
    m.votes_b = m.voters.length - m.votes_a;
    if (m.votes_a === m.votes_b && !p.p_minerva) {
        m.ends_at = new Date().toISOString();
        m.tie = true;
        return 'tie';
    }
    m.winner = m.votes_a === m.votes_b ? p.p_minerva : m.votes_a > m.votes_b ? m.a : m.b;
    m.status = 'closed';
    for (let id of m.voters)
        if (g.ballots[id] === m.winner)
            g.hits[id] = (g.hits[id] || 0) + 1;
    g.ballots = {};
    if (g.matches.every(x => x.status === 'closed'))
        advance(g, g.matches.filter(x => x.round === m.round).map(x => x.winner), m.round + 1);
    return true;
}
let CLIENT = localStorage['cv-client'] || '';
const PLAYLIST = "1W2H5h8wnTzA1VvW6OKilT";
const b64 = (b) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
async function token(body) {
    const r = await fetch("https://accounts.spotify.com/api/token", { method: "POST", body: new URLSearchParams({ client_id: CLIENT, ...body }) });
    if (!r.ok)
        throw new Error("Falha no login do Spotify");
    return (await r.json()).access_token;
}
async function spotifyLogin() {
    CLIENT = prompt('Client ID do Spotify para atualizar a playlist. Cadastre o retorno ' + location.origin + location.pathname, CLIENT)?.trim();
    if (!CLIENT)
        return;
    localStorage['cv-client'] = CLIENT;
    const verifier = b64(crypto.getRandomValues(new Uint8Array(48)));
    sessionStorage.setItem("verifier", verifier);
    const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
    location.href = "https://accounts.spotify.com/authorize?" + new URLSearchParams({
        client_id: CLIENT, response_type: "code", redirect_uri: location.origin + location.pathname,
        scope: "playlist-read-private playlist-read-collaborative", code_challenge_method: "S256", code_challenge: b64(new Uint8Array(hash)),
    });
}
async function importPlaylist(code) {
    const access = await token({ grant_type: "authorization_code", code, redirect_uri: location.origin + location.pathname, code_verifier: sessionStorage.getItem("verifier") ?? "" });
    let url = `https://api.spotify.com/v1/playlists/${PLAYLIST}/items?limit=50`;
    let total = 0;
    const list = [];
    while (url) {
        const r = await fetch(url, { headers: { Authorization: `Bearer ${access}` } });
        if (!r.ok)
            throw new Error(`Spotify respondeu ${r.status}`);
        const page = await r.json();
        const rows = page.items.map((x) => x.item ?? x.track).filter((t) => t?.id && t.type === "track").map((t) => ({
            spotify_id: t.id, title: t.name, artist: t.artists.map((a) => a.name).join(", "), cover: t.album.images[0]?.url, url: t.external_urls.spotify,
        }));
        rows.forEach(x => list.push([x.title, x.artist, x.url, x.cover]));
        total += rows.length;
        url = page.next;
    }
    if (list.length < 2)
        throw Error('Playlist vazia');
    localStorage['cv-list'] = JSON.stringify(list);
    return total;
}
const { useRef, useState, useEffect } = React;
const norm = (s) => s.normalize("NFD").toLowerCase().replace(/[^a-z0-9]/g, "");
function Page() {
    const [uid, setUid] = useState(""), [code, setCode] = useState(""), [nick, setNick] = useState(""), [msg, setMsg] = useState("");
    const [room, setRoom] = useState(null), [players, setPlayers] = useState([]), [matches, setMatches] = useState([]);
    const [songs, setSongs] = useState({}), [audio, setAudio] = useState({});
    const [size, setSize] = useState(16), [mine, setMine] = useState("");
    const started = useRef(false);
    const [now, setNow] = useState(Date.now()), [secs, setSecs] = useState(30), [qr, setQr] = useState(""), [award, setAward] = useState("");
    const closed = useRef("");
    const link = useRef({ peers: new Map() });
    const net = link.current;
    function show(s) {
        setRoom(s.room);
        setMatches([...s.matches]);
        setPlayers([...s.players]);
        setSongs({ ...s.songs });
        setMine(s.mine || '');
        setAward(s.award || '');
        history.replaceState(null, '', '?sala=' + s.room.code);
        setMsg(s.matches.some(m => m.tie && m.status === 'open') ? 'Empate! O anfitrião decide pelo botão da faixa.' : '');
    }
    function publish() {
        let g = net.g;
        try {
            localStorage.setItem('cv-save', JSON.stringify(g));
        }
        catch {
            alert('Sem espaço para salvar a copa.');
        }
        let best = Math.max(0, ...Object.values(g.hits));
        let award = g.room.status === 'done' && best ? g.players.filter(x => g.hits[x.user_id] === best).map(x => x.nickname).join(', ') : '';
        let m = g.matches.find(x => x.status === 'open');
        let view = k => ({ room: g.room, players: g.players, matches: g.matches, songs: g.songs, award, mine: m && g.ballots[k] ? m.id + g.ballots[k] : '' });
        show(view(g.room.host_id));
        net.peers.forEach((conn, k) => { if (conn.open)
            conn.send(view(k)); });
    }
    function cue(id, v) {
        net.g.songs[id].chorus = v;
        localStorage.setItem('cue:' + id, JSON.stringify(v));
        publish();
    }
    function rpc(op, p) {
        if (net.g) {
            let result = act(net.g, uid, op, p);
            if (result)
                publish();
            else
                setMsg('Ação indisponível. Confira as músicas e a votação.');
            return result;
        }
        if (net.conn?.open)
            net.conn.send({ op, p });
        else
            setMsg('Sem conexão com o anfitrião.');
        return false;
    }
    function connect(c, n, g = null) {
        if (!/^[A-Z0-9]{6}$/.test(c) || !n.trim())
            return setMsg('Confira o apelido e o código.');
        localStorage.setItem('cv-name', n);
        setCode(c);
        setMsg('Conectando…');
        net.peer?.destroy();
        net.peers.clear();
        net.g = g;
        let pid = 'cvarzea27-' + c, peer = net.peer = g ? new Peer(pid) : new Peer();
        peer.on('error', e => setMsg('Falha na conexão. Confira a sala e a rede. ' + e.type));
        peer.on('disconnected', () => { if (!peer.destroyed)
            peer.reconnect(); });
        if (g) {
            peer.on('connection', conn => {
                let k;
                conn.on('data', d => {
                    var _a, _b;
                    if (!d || typeof d !== 'object')
                        return;
                    if (!k) {
                        if (typeof d.token !== 'string' || !/^[a-f0-9-]{36}$/.test(d.token) || typeof d.name !== 'string' || !d.name.trim())
                            return;
                        g.tokens ?? (g.tokens = {});
                        k = (_a = g.tokens)[_b = d.token] ?? (_a[_b] = crypto.randomUUID());
                        if (!g.players.some(x => x.user_id === k))
                            g.players.push({ user_id: k, nickname: d.name.trim().slice(0, 24) });
                        net.peers.set(k, conn);
                        publish();
                    }
                    else if (net.peers.get(k) === conn && d.op === 'cast_vote' && d.p && act(g, k, d.op, d.p))
                        publish();
                });
                conn.on('close', () => { if (net.peers.get(k) === conn)
                    net.peers.delete(k); });
            });
            peer.on('open', publish);
            return;
        }
        function join() {
            if (peer.destroyed)
                return;
            let conn = net.conn = peer.connect(pid, { reliable: true });
            conn.on('open', () => conn.send({ name: n, token: uid }));
            conn.on('data', s => { if (conn === net.conn)
                show(s); });
            conn.on('close', () => { if (!peer.destroyed && net.conn === conn) {
                setMsg('Reconectando…');
                setTimeout(join, 2500);
            } });
        }
        peer.on('open', join);
    }
    function enter(c, n) { connect(c, n); }
    function create() {
        let c = Array.from(crypto.getRandomValues(new Uint8Array(6)), v => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[v % 32]).join('');
        let list = JSON.parse(localStorage.getItem('cv-list') || 'null') || catalog;
        let songs = Object.fromEntries(list.map(([title, artist, url, cover]) => { let id = url.split('/').pop(); return [id, { id, title, artist, url, cover, chorus: JSON.parse(localStorage.getItem('cue:' + id) || 'null') }]; }));
        connect(c, nick, { room: { id: c, code: c, name: 'Copa da Várzea', host_id: uid, status: 'lobby' }, players: [{ user_id: uid, nickname: nick }], matches: [], songs, ballots: {}, hits: {} });
    }
    function resume() { let g = JSON.parse(localStorage['cv-save']); setUid(g.room.host_id); connect(g.room.code, g.players[0].nickname, g); }
    useEffect(() => {
        if (started.current)
            return;
        started.current = true;
        setUid(sessionStorage['cv-id'] ?? (sessionStorage['cv-id'] = crypto.randomUUID()));
        setNick(localStorage['cv-name'] || '');
        let q = new URLSearchParams(location.search);
        setCode(q.get('sala') || '');
        if (q.has('code')) {
            history.replaceState(null, '', location.pathname);
            importPlaylist(q.get('code')).then(n => setMsg(n + ' faixas importadas')).catch(e => setMsg(e.message));
        }
    }, []);
    useEffect(() => { const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t); }, []);
    useEffect(() => { if (room?.code && window.qrcode) {
        const qr = qrcode(0, "M");
        qr.addData(location.href);
        qr.make();
        setQr(qr.createDataURL(5, 4));
    } }, [room?.code]);
    useEffect(() => {
        const m = matches.find((x) => x.status !== "closed");
        if (room?.host_id !== uid || m?.status !== "open" || m.tie || !m.ends_at || now < Date.parse(m.ends_at) || closed.current === m.id + m.ends_at)
            return;
        closed.current = m.id + m.ends_at;
        rpc("close_vote", { p_match: m.id });
    }, [now, matches, room, uid]);
    function loadFiles(files) {
        const found = {};
        for (const s of Object.values(songs))
            for (const f of Array.from(files))
                if (norm(f.name).includes(norm(s.title)))
                    found[s.id] = URL.createObjectURL(f);
        setAudio((a) => ({ ...a, ...found }));
        setMsg(`${Object.keys(found).length} áudios associados.`);
    }
    if (!room)
        return (React.createElement("main", { className: "home" },
            React.createElement("h1", null, "Copa da V\u00E1rzea"),
            React.createElement("p", null, "Uma playlist. V\u00E1rios amigos. Apenas uma campe\u00E3."),
            React.createElement("small", null,
                JSON.parse(localStorage.getItem('cv-list') || 'null')?.length || catalog.length,
                " m\u00FAsicas dispon\u00EDveis \u00B7 sem cadastro"),
            localStorage['cv-save'] && React.createElement("button", { onClick: resume },
                "Retomar minha copa \u00B7 ",
                JSON.parse(localStorage['cv-save']).room.code),
            React.createElement("input", { placeholder: "Seu apelido", maxLength: 24, value: nick, onChange: (e) => setNick(e.target.value) }),
            React.createElement("button", { disabled: !uid || !nick.trim(), onClick: create }, "Criar sala"),
            React.createElement("input", { placeholder: "C\u00F3digo da sala", maxLength: 6, value: code, onChange: (e) => setCode(e.target.value.toUpperCase()) }),
            React.createElement("button", { disabled: !uid || !nick.trim() || code.length < 6, onClick: () => enter(code, nick) }, "Entrar na sala"),
            React.createElement("button", { className: "ghost", disabled: !uid, onClick: spotifyLogin }, "Atualizar cat\u00E1logo pelo Spotify"),
            React.createElement("p", { role: "status" }, msg)));
    const host = room.host_id === uid;
    const match = matches.find((m) => m.status !== "closed");
    const last = [...matches].reverse().find((m) => m.status === "closed" && m.b);
    const champ = songs[room.champion];
    async function vote(id) { if (await rpc("cast_vote", { p_match: match.id, p_song: id }))
        setMine(match.id + id); }
    function card(id, side) {
        const s = songs[id];
        if (!s)
            return null;
        const player = () => document.getElementById("au" + id);
        const jump = (t) => { player().currentTime = t; player().play().catch(() => setMsg("O navegador bloqueou. Aperte play.")); };
        return (React.createElement("article", { className: side, key: match.id + id },
            s.cover ? React.createElement("img", { src: s.cover, alt: "" }) : React.createElement("div", { className: "disc" }, "\u266B"),
            React.createElement("h2", null, s.title),
            React.createElement("p", null, s.artist),
            React.createElement("a", { href: s.url, target: "_blank" }, "Abrir no Spotify"),
            host && React.createElement("div", null,
                React.createElement("input", { type: "number", min: 0, placeholder: "Refr\u00E3o (segundos)", defaultValue: s.chorus ?? "", key: "c" + s.chorus, onBlur: async (e) => {
                        cue(id, e.target.value === "" ? null : Math.max(0, Math.floor(+e.target.value)));
                    } })),
            host && (audio[id] ? React.createElement(React.Fragment, null,
                React.createElement("audio", { id: "au" + id, src: audio[id], controls: true, onLoadedMetadata: (e) => { e.currentTarget.currentTime = s.chorus ?? 0; }, onPlay: (e) => { document.querySelectorAll("audio").forEach((x) => x !== e.currentTarget && x.pause()); }, onError: () => setMsg("Não deu para tocar este arquivo.") }),
                React.createElement("div", null,
                    React.createElement("button", { className: "ghost", disabled: s.chorus == null, onClick: () => jump(s.chorus) }, "Ir para o refr\u00E3o"),
                    React.createElement("button", { className: "ghost", onClick: () => jump(0) }, "Do come\u00E7o"),
                    React.createElement("button", { className: "ghost", onClick: async () => {
                            cue(id, Math.floor(player().currentTime));
                        } }, "Marcar refr\u00E3o aqui")),
                React.createElement("small", null, s.chorus == null ? "🔴 Sem refrão marcado" : `🟢 Refrão em ${s.chorus}s`)) : React.createElement("label", null,
                "Escolher \u00E1udio",
                React.createElement("input", { type: "file", accept: "audio/*", onChange: (e) => e.target.files?.[0] && setAudio({ ...audio, [id]: URL.createObjectURL(e.target.files[0]) }) }))),
            match?.status === "open" && !match.tie && React.createElement("button", { onClick: () => vote(id) }, mine === match.id + id ? "Voto registrado ✓" : "Votar nesta"),
            match?.status === "open" && host && React.createElement("button", { className: "ghost", onClick: () => rpc("close_vote", { p_match: match.id, p_minerva: id }) }, "Encerrar (desempate: esta)")));
    }
    return (React.createElement("main", null,
        React.createElement("header", null,
            React.createElement("b", null, room.name),
            React.createElement("button", { className: "ghost", onClick: () => navigator.clipboard.writeText(location.href) },
                "Copiar convite ",
                room.code)),
        React.createElement("p", { role: "status" }, msg),
        room.status === "lobby" && qr && React.createElement("img", { src: qr, alt: "QR Code do convite", width: 180 }),
        host && React.createElement("label", null,
            "Carregar \u00E1udios (nome do arquivo com o t\u00EDtulo)",
            React.createElement("input", { type: "file", accept: "audio/*", multiple: true, onChange: (e) => e.target.files && loadFiles(e.target.files) })),
        room.status === "lobby" && (host ? React.createElement(React.Fragment, null,
            React.createElement("p", null, "Mantenha esta aba aberta durante a copa. O progresso fica salvo neste navegador."),
            React.createElement("select", { value: size, onChange: (e) => setSize(+e.target.value) }, [4, 8, 16, 32, 64, 128, 256, 10000].map((n) => React.createElement("option", { key: n, value: n },
                n === 10000 ? "Todas" : n,
                " m\u00FAsicas"))),
            React.createElement("button", { onClick: () => rpc("start_cup", { p_room: room.id, p_size: size }) }, "Sortear e come\u00E7ar")) : React.createElement("h2", null, "Aguardando o apresentador come\u00E7ar.")),
        room.status === "playing" && match && React.createElement(React.Fragment, null,
            React.createElement("h1", null,
                "Rodada ",
                match.round,
                ", confronto ",
                match.pos + 1),
            React.createElement("section", null,
                card(match.a, "a"),
                React.createElement("strong", null, "VS"),
                card(match.b, "b")),
            host && match.status === "pending" && React.createElement("button", { onClick: () => rpc("open_vote", { p_match: match.id, p_seconds: secs }) }, "Abrir vota\u00E7\u00E3o"),
            host && React.createElement("select", { value: secs, onChange: (e) => setSecs(+e.target.value) }, [10, 15, 30, 45, 60, 90].map((n) => React.createElement("option", { key: n, value: n },
                n,
                " segundos"))),
            match.status === "open" && match.ends_at && React.createElement("div", { className: "timer" }, Math.max(0, Math.ceil((Date.parse(match.ends_at) - now) / 1000))),
            host && match.status === "open" && React.createElement("button", { onClick: () => rpc("close_vote", { p_match: match.id }) }, "Encerrar vota\u00E7\u00E3o")),
        champ && React.createElement("div", { className: "champ" },
            React.createElement("h1", null, "Campe\u00E3 da Copa da V\u00E1rzea"),
            champ.cover && React.createElement("img", { src: champ.cover, alt: "" }),
            React.createElement("h2", null, champ.title),
            React.createElement("p", null, champ.artist)),
        React.createElement("ul", null, players.map((p) => React.createElement("li", { key: p.user_id },
            p.user_id === room.host_id && "👑 ",
            p.nickname,
            match?.status === "open" && (match.voters.includes(p.user_id) ? " ✓ votou" : " aguardando")))),
        last && React.createElement("div", { className: "result", key: last.id },
            React.createElement("h2", null, "\u00DAltimo resultado"),
            [[last.a, last.votes_a], [last.b, last.votes_b]].map(([id, n]) => {
                const pct = Math.round((n * 100) / (last.votes_a + last.votes_b || 1));
                return React.createElement("div", { key: id, className: id === last.winner ? "win" : "" },
                    songs[id]?.title,
                    ": ",
                    n,
                    " votos (",
                    pct,
                    "%)",
                    React.createElement("i", { style: { width: pct + "%" } }));
            })),
        award && React.createElement("p", null,
            "Pr\u00EAmio O Vision\u00E1rio: ",
            React.createElement("b", null, award)),
        room.status === "done" && React.createElement("button", { onClick: () => { localStorage.removeItem("sala"); location.href = location.pathname; } }, "Criar nova competi\u00E7\u00E3o"),
        React.createElement("details", null,
            React.createElement("summary", null, "Chaveamento"),
            React.createElement("div", { className: "bracket" }, [...new Set(matches.map((m) => m.round))].map((r) => React.createElement("ol", { key: r }, matches.filter((m) => m.round === r).map((m) => React.createElement("li", { key: m.id }, [m.a, m.b].map((id, i) => React.createElement("div", { key: i, className: id && m.winner === id ? "win" : "" }, id ? songs[id]?.title : "Classificada direto"))))))))));
}
ReactDOM.createRoot(document.getElementById("app")).render(React.createElement(Page, null));
