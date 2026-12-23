-- =====================================================================
-- Movimiento Balón: MVP del partido y draft de capitanes
-- Pegá todo esto en Supabase > SQL Editor > New query y tocá Run.
-- Se puede ejecutar más de una vez sin romper nada.
-- Usa los códigos personales de la votación (mb_vote_codes).
-- =====================================================================

-- ---------------------------------------------------------------------
-- MVP DEL PARTIDO
-- Votan solo los que jugaron, con su código, un voto por partido,
-- nunca a sí mismos. Se puede cambiar el voto mientras está abierta.
-- ---------------------------------------------------------------------
create table if not exists public.mb_motm (
  match_id  text primary key,
  season    text not null,
  team_a    text[] not null,
  team_b    text[] not null,
  opens_at  timestamptz not null default now(),
  closes_at timestamptz not null
);

create table if not exists public.mb_motm_votes (
  match_id   text not null references public.mb_motm(match_id) on delete cascade,
  voter_id   text not null,
  player_id  text not null,
  updated_at timestamptz not null default now(),
  primary key (match_id, voter_id),
  check (voter_id <> player_id)
);

alter table public.mb_motm       enable row level security;
alter table public.mb_motm_votes enable row level security;

-- Las formaciones y las fechas de cada votación son públicas. Los votos no.
drop policy if exists "mb_motm lectura publica" on public.mb_motm;
create policy "mb_motm lectura publica" on public.mb_motm for select to anon, authenticated using (true);
grant select on public.mb_motm to anon, authenticated;

-- El admin abre la votación de un partido (48 h por defecto).
-- Si se vuelve a abrir, actualiza las formaciones y respeta las fechas.
create or replace function public.mb_motm_open(p_match_id text, p_season text, p_team_a text[], p_team_b text[], p_hours int default 48)
returns public.mb_motm
language plpgsql security definer set search_path = public
as $$
declare
  v public.mb_motm;
begin
  if auth.uid() is null then raise exception 'Solo el admin puede abrir la votación del MVP'; end if;
  if coalesce(cardinality(p_team_a), 0) = 0 or coalesce(cardinality(p_team_b), 0) = 0 then
    raise exception 'Faltan las formaciones del partido';
  end if;
  insert into mb_motm (match_id, season, team_a, team_b, opens_at, closes_at)
  values (p_match_id, p_season, p_team_a, p_team_b, now(), now() + make_interval(hours => greatest(1, least(coalesce(p_hours, 48), 168))))
  on conflict (match_id) do update set team_a = excluded.team_a, team_b = excluded.team_b
  returning * into v;
  -- Si cambió una formación, se borran los votos que ya no corresponden.
  delete from mb_motm_votes
  where match_id = p_match_id
    and not (voter_id = any(v.team_a || v.team_b) and player_id = any(v.team_a || v.team_b));
  return v;
end $$;

-- Entrar con el código: dice quién vota, si jugó y a quién votó.
create or replace function public.mb_motm_session(p_code text, p_match_id text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_m public.mb_motm;
  v_voter text;
begin
  select * into v_m from mb_motm where match_id = p_match_id;
  if not found then raise exception 'No hay votación de MVP para ese partido'; end if;
  select c.player_id into v_voter from mb_vote_codes c
  where c.season = v_m.season and c.code = upper(trim(p_code));
  if v_voter is null then
    perform pg_sleep(1);
    raise exception 'Código incorrecto';
  end if;
  return jsonb_build_object(
    'voter_id', v_voter,
    'played', v_voter = any(v_m.team_a || v_m.team_b),
    'vote', (select v.player_id from mb_motm_votes v where v.match_id = p_match_id and v.voter_id = v_voter)
  );
end $$;

-- Votar (o cambiar el voto) mientras está abierta.
create or replace function public.mb_motm_vote(p_code text, p_match_id text, p_player_id text)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  v_m public.mb_motm;
  v_voter text;
begin
  select * into v_m from mb_motm where match_id = p_match_id;
  if not found then raise exception 'No hay votación de MVP para ese partido'; end if;
  if now() < v_m.opens_at or now() >= v_m.closes_at then raise exception 'La votación del MVP está cerrada'; end if;
  select c.player_id into v_voter from mb_vote_codes c
  where c.season = v_m.season and c.code = upper(trim(p_code));
  if v_voter is null then
    perform pg_sleep(1);
    raise exception 'Código incorrecto';
  end if;
  if not v_voter = any(v_m.team_a || v_m.team_b) then raise exception 'Solo votan los que jugaron este partido'; end if;
  if not p_player_id = any(v_m.team_a || v_m.team_b) then raise exception 'Ese jugador no jugó este partido'; end if;
  if p_player_id = v_voter then raise exception 'No te podés votar a vos mismo'; end if;
  insert into mb_motm_votes (match_id, voter_id, player_id, updated_at)
  values (p_match_id, v_voter, p_player_id, now())
  on conflict (match_id, voter_id) do update set player_id = excluded.player_id, updated_at = now();
  return p_player_id;
end $$;

-- Cuántos votaron (público).
create or replace function public.mb_motm_participation(p_match_id text)
returns int
language sql security definer set search_path = public
as $$ select count(*)::int from mb_motm_votes where match_id = p_match_id $$;

-- Resultado: público cuando cierra, el admin lo ve siempre.
create or replace function public.mb_motm_results(p_match_id text)
returns table (r_player_id text, r_votes int)
language plpgsql security definer set search_path = public
as $$
declare
  v_m public.mb_motm;
begin
  select * into v_m from mb_motm where match_id = p_match_id;
  if not found then raise exception 'No hay votación de MVP para ese partido'; end if;
  if now() < v_m.closes_at and auth.uid() is null then raise exception 'El MVP se conoce cuando cierra la votación'; end if;
  return query
    select v.player_id, count(*)::int from mb_motm_votes v
    where v.match_id = p_match_id group by v.player_id order by 2 desc, 1;
end $$;

grant execute on function public.mb_motm_open(text, text, text[], text[], int) to authenticated;
grant execute on function public.mb_motm_session(text, text)                to anon, authenticated;
grant execute on function public.mb_motm_vote(text, text, text)             to anon, authenticated;
grant execute on function public.mb_motm_participation(text)                to anon, authenticated;
grant execute on function public.mb_motm_results(text)                      to anon, authenticated;


-- ---------------------------------------------------------------------
-- DRAFT DE CAPITANES (orden 1-2-2-2-2-2-1)
-- El admin elige los dos capitanes y los jugadores. Cada capitán entra
-- con su link privado. Todos pueden mirar el draft en vivo.
-- Capitán A = Blanco, capitán B = Negro. La moneda decide quién arranca.
-- ---------------------------------------------------------------------
create table if not exists public.mb_drafts (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  captain_a  text not null,
  captain_b  text not null,
  pool       text[] not null,
  first_team text not null check (first_team in ('A', 'B')),
  picks      text[] not null default ARRAY[]::text[],
  status     text not null default 'picking' check (status in ('picking', 'done', 'cancelled')),
  check (captain_a <> captain_b)
);

-- Los links de capitán se guardan como huella, nunca el link completo.
create table if not exists public.mb_draft_tokens (
  draft_id   uuid not null references public.mb_drafts(id) on delete cascade,
  team       text not null check (team in ('A', 'B')),
  token_hash text not null,
  primary key (draft_id, team)
);

alter table public.mb_drafts       enable row level security;
alter table public.mb_draft_tokens enable row level security;

drop policy if exists "mb_drafts lectura publica" on public.mb_drafts;
create policy "mb_drafts lectura publica" on public.mb_drafts for select to anon, authenticated using (true);
grant select on public.mb_drafts to anon, authenticated;

-- Tiempo real: cada elección le llega al instante a quien esté mirando.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'mb_drafts') then
    execute 'alter publication supabase_realtime add table public.mb_drafts';
  end if;
end $$;

-- A quién le toca la elección número k (empieza en 0): 1-2-2-2-2-2-1.
create or replace function public.mb_draft_turn(p_first text, p_k int)
returns text
language sql immutable
as $$
  select case when p_k = 0 or ((p_k - 1) / 2) % 2 = 1 then p_first
              else case p_first when 'A' then 'B' else 'A' end end
$$;

create or replace function public.mb_draft_team_for_token(p_id uuid, p_token text)
returns text
language sql security definer set search_path = public
as $$
  select t.team from mb_draft_tokens t
  where t.draft_id = p_id and p_token is not null and t.token_hash = md5(p_token)
$$;

-- El admin crea el draft. Cancela cualquier otro que estuviera en curso.
create or replace function public.mb_draft_create(p_captain_a text, p_captain_b text, p_pool text[])
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_pool  text[];
  v_first text;
  v_id    uuid;
  v_ta    text := replace(gen_random_uuid()::text, '-', '');
  v_tb    text := replace(gen_random_uuid()::text, '-', '');
begin
  if auth.uid() is null then raise exception 'Solo el admin puede armar un draft'; end if;
  if p_captain_a is null or p_captain_b is null or p_captain_a = p_captain_b then
    raise exception 'Elegí dos capitanes distintos';
  end if;
  select coalesce(array_agg(x order by ord), ARRAY[]::text[]) into v_pool
  from (select x, min(ord) as ord from unnest(p_pool) with ordinality as u(x, ord)
        where x is not null and x not in (p_captain_a, p_captain_b) group by x) s;
  if cardinality(v_pool) < 2 then raise exception 'Faltan jugadores para el draft'; end if;
  v_first := case when random() < 0.5 then 'A' else 'B' end;

  update mb_drafts set status = 'cancelled', updated_at = now() where status = 'picking';

  insert into mb_drafts (captain_a, captain_b, pool, first_team)
  values (p_captain_a, p_captain_b, v_pool, v_first)
  returning id into v_id;
  insert into mb_draft_tokens (draft_id, team, token_hash) values (v_id, 'A', md5(v_ta)), (v_id, 'B', md5(v_tb));

  return jsonb_build_object('id', v_id, 'first_team', v_first, 'token_a', v_ta, 'token_b', v_tb);
end $$;

-- Con el link del capitán: dice si es Blanco (A) o Negro (B).
create or replace function public.mb_draft_whoami(p_id uuid, p_token text)
returns text
language plpgsql security definer set search_path = public
as $$
declare v_team text;
begin
  v_team := mb_draft_team_for_token(p_id, p_token);
  if v_team is null then perform pg_sleep(1); raise exception 'Link de capitán inválido'; end if;
  return v_team;
end $$;

-- Elegir un jugador. Controla el turno, que esté disponible y que no se repita.
create or replace function public.mb_draft_pick(p_id uuid, p_token text, p_player_id text)
returns public.mb_drafts
language plpgsql security definer set search_path = public
as $$
declare
  v_team text;
  v_d    public.mb_drafts;
begin
  v_team := mb_draft_team_for_token(p_id, p_token);
  if v_team is null then perform pg_sleep(1); raise exception 'Link de capitán inválido'; end if;
  select * into v_d from mb_drafts where id = p_id for update;
  if v_d.status <> 'picking' then raise exception 'El draft ya terminó'; end if;
  if mb_draft_turn(v_d.first_team, cardinality(v_d.picks)) <> v_team then raise exception 'No es tu turno'; end if;
  if not p_player_id = any(v_d.pool) then raise exception 'Ese jugador no está en el draft'; end if;
  if p_player_id = any(v_d.picks) then raise exception 'Ese jugador ya fue elegido'; end if;
  update mb_drafts
     set picks = picks || p_player_id,
         status = case when cardinality(picks) + 1 >= cardinality(pool) then 'done' else 'picking' end,
         updated_at = now()
   where id = p_id
   returning * into v_d;
  return v_d;
end $$;

-- Deshacer la última elección: la puede deshacer el capitán que la hizo, o el admin.
create or replace function public.mb_draft_undo(p_id uuid, p_token text)
returns public.mb_drafts
language plpgsql security definer set search_path = public
as $$
declare
  v_team text;
  v_d    public.mb_drafts;
  v_n    int;
begin
  v_team := mb_draft_team_for_token(p_id, p_token);
  if v_team is null and auth.uid() is null then perform pg_sleep(1); raise exception 'Link de capitán inválido'; end if;
  select * into v_d from mb_drafts where id = p_id for update;
  if v_d.status = 'cancelled' then raise exception 'Ese draft se canceló'; end if;
  v_n := cardinality(v_d.picks);
  if v_n = 0 then raise exception 'Todavía no hay elecciones'; end if;
  if auth.uid() is null and mb_draft_turn(v_d.first_team, v_n - 1) <> v_team then
    raise exception 'Solo podés deshacer tu última elección';
  end if;
  update mb_drafts set picks = picks[1:v_n - 1], status = 'picking', updated_at = now()
   where id = p_id returning * into v_d;
  return v_d;
end $$;

create or replace function public.mb_draft_cancel(p_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Solo el admin puede cancelar el draft'; end if;
  update mb_drafts set status = 'cancelled', updated_at = now() where id = p_id;
end $$;

revoke execute on function public.mb_draft_team_for_token(uuid, text) from public, anon, authenticated;
grant execute on function public.mb_draft_turn(text, int)              to anon, authenticated;
grant execute on function public.mb_draft_create(text, text, text[])   to authenticated;
grant execute on function public.mb_draft_whoami(uuid, text)           to anon, authenticated;
grant execute on function public.mb_draft_pick(uuid, text, text)       to anon, authenticated;
grant execute on function public.mb_draft_undo(uuid, text)             to anon, authenticated;
grant execute on function public.mb_draft_cancel(uuid)                 to authenticated;
