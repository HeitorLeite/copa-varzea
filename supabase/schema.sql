create table rooms(id uuid primary key default gen_random_uuid(), code text unique not null, name text not null, host_id uuid not null, status text not null default 'lobby', champion uuid, created_at timestamptz default now());
create table players(room_id uuid references rooms on delete cascade, user_id uuid, nickname text not null check(char_length(nickname) between 1 and 24), primary key(room_id,user_id));
create table songs(id uuid primary key default gen_random_uuid(), host_id uuid not null default auth.uid(), spotify_id text not null, title text not null, artist text not null, cover text, url text, youtube text, chorus int check(chorus>=0), unique(host_id,spotify_id));
create table matches(id uuid primary key default gen_random_uuid(), room_id uuid references rooms on delete cascade, round int, pos int, a uuid references songs, b uuid references songs, winner uuid, status text default 'pending', votes_a int, votes_b int, voters uuid[] default '{}', ends_at timestamptz, unique(room_id,round,pos));
create table votes(match_id uuid references matches on delete cascade, user_id uuid, song_id uuid not null, primary key(match_id,user_id));

create function is_member(r uuid) returns boolean language sql security definer set search_path=public as
$$select exists(select 1 from players where room_id=r and user_id=auth.uid())$$;
create function is_host(r uuid) returns boolean language sql security definer set search_path=public as
$$select exists(select 1 from rooms where id=r and host_id=auth.uid())$$;

alter table rooms enable row level security; alter table players enable row level security;
alter table songs enable row level security; alter table matches enable row level security;
alter table votes enable row level security;
create policy r on rooms for select using(is_member(id));
create policy r on players for select using(is_member(room_id));
create policy r on matches for select using(is_member(room_id));
create policy own on songs for all using(host_id=auth.uid()) with check(host_id=auth.uid());
create policy play on songs for select using(exists(select 1 from matches m where songs.id in(m.a,m.b) and is_member(m.room_id)));
create policy mine on votes for select using(user_id=auth.uid() or exists(select 1 from matches m where m.id=match_id and m.status='closed' and is_member(m.room_id)));

create function join_room(p_code text, p_nick text) returns uuid language plpgsql security definer set search_path=public as $$
declare r uuid; begin
 if auth.uid() is null then raise 'Sem sessão'; end if;
 select id into r from rooms where code=upper(p_code); if r is null then raise 'Sala não encontrada'; end if;
 insert into players values(r,auth.uid(),trim(p_nick)) on conflict(room_id,user_id) do update set nickname=excluded.nickname;
 return r; end$$;

create function create_room(p_name text, p_nick text) returns text language plpgsql security definer set search_path=public as $$
declare c text := upper(substr(replace(gen_random_uuid()::text,'-',''),1,6)); begin
 insert into rooms(code,name,host_id) values(c,p_name,auth.uid());
 perform join_room(c,p_nick); return c; end$$;

create function start_cup(p_room uuid, p_size int) returns void language plpgsql security definer set search_path=public as $$
declare s uuid[]; n int; slots int := 1; byes int; i int; k int := 1; begin
 perform 1 from rooms where id=p_room and host_id=auth.uid() and status='lobby' for update;
 if not found then raise 'Não permitido'; end if;
 select array_agg(id) into s from (select id from songs where host_id=auth.uid() order by random() limit p_size) x;
 n := coalesce(array_length(s,1),0); if n<2 then raise 'Importe ao menos 2 músicas'; end if;
 while slots<n loop slots := slots*2; end loop; byes := slots-n;
 for i in 0..slots/2-1 loop
  if i<byes then insert into matches(room_id,round,pos,a,winner,status) values(p_room,1,i,s[k],s[k],'closed'); k := k+1;
  else insert into matches(room_id,round,pos,a,b) values(p_room,1,i,s[k],s[k+1]); k := k+2; end if;
 end loop;
 update rooms set status='playing' where id=p_room; end$$;

create function open_vote(p_match uuid, p_seconds int default 30) returns void language sql security definer set search_path=public as
$$update matches set status='open', ends_at=now()+make_interval(secs=>p_seconds) where id=p_match and status='pending' and is_host(room_id)$$;

create function cast_vote(p_match uuid, p_song uuid) returns void language plpgsql security definer set search_path=public as $$
declare m matches; begin
 select * into m from matches where id=p_match for update;
 if m.status is distinct from 'open' or now()>m.ends_at or not is_member(m.room_id) or (p_song is distinct from m.a and p_song is distinct from m.b) then raise 'Voto não permitido'; end if;
 insert into votes values(p_match,auth.uid(),p_song) on conflict(match_id,user_id) do update set song_id=excluded.song_id;
 update matches set voters=array(select user_id from votes where match_id=p_match) where id=p_match; end$$;

create function close_vote(p_match uuid, p_minerva uuid default null) returns void language plpgsql security definer set search_path=public as $$
declare m matches; va int; vb int; w uuid; begin
 select * into m from matches where id=p_match for update;
 if m.status is distinct from 'open' or not is_host(m.room_id) then raise 'Não permitido'; end if;
 select count(*) filter(where song_id=m.a), count(*) filter(where song_id=m.b) into va,vb from votes where match_id=p_match;
 w := case when va>vb then m.a when vb>va then m.b when p_minerva in(m.a,m.b) then p_minerva end;
 if w is null then raise 'EMPATE'; end if;
 update matches set status='closed', winner=w, votes_a=va, votes_b=vb where id=p_match;
 if exists(select 1 from matches where room_id=m.room_id and round=m.round and status<>'closed') then return; end if;
 if (select count(*) from matches where room_id=m.room_id and round=m.round)=1 then
  update rooms set status='done', champion=w where id=m.room_id; return; end if;
 insert into matches(room_id,round,pos,a,b)
  select m.room_id, m.round+1, x.pos/2, x.winner, y.winner from matches x join matches y
  on y.room_id=x.room_id and y.round=x.round and y.pos=x.pos+1
  where x.room_id=m.room_id and x.round=m.round and x.pos%2=0; end$$;

alter publication supabase_realtime add table rooms, players, matches;
