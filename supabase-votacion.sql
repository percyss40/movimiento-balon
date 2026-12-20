-- =====================================================================
-- Movimiento Balón: votación de medias
-- Pegá todo esto en Supabase > SQL Editor > New query y tocá Run.
-- Se puede ejecutar más de una vez sin romper nada.
-- =====================================================================

-- Fechas de cada votación. Para otro año, agregá una fila nueva.
-- 2027: abre el 20 de diciembre de 2026 y cierra al terminar el 10 de enero de 2027.
create table if not exists public.mb_vote_windows (
  season    text primary key,
  opens_at  timestamptz not null,
  closes_at timestamptz not null
);

insert into public.mb_vote_windows (season, opens_at, closes_at)
values ('2027', '2026-12-20 00:00:00-03', '2027-01-11 00:00:00-03')
on conflict (season) do update set opens_at = excluded.opens_at, closes_at = excluded.closes_at;

-- Un código personal por jugador y temporada.
create table if not exists public.mb_vote_codes (
  season     text not null,
  player_id  text not null,
  code       text not null unique,
  created_at timestamptz not null default now(),
  primary key (season, player_id)
);

-- Un solo voto por votante y por jugador votado. Votar de nuevo corrige el anterior.
create table if not exists public.mb_votes (
  season     text not null,
  voter_id   text not null,
  player_id  text not null,
  overall    smallint not null check (overall between 40 and 99),
  updated_at timestamptz not null default now(),
  primary key (season, voter_id, player_id),
  check (voter_id <> player_id)
);

alter table public.mb_votes add column if not exists tags text[] not null default ARRAY[]::text[];

-- Nadie lee ni escribe estas tablas directamente: todo pasa por las funciones de abajo.
alter table public.mb_vote_windows enable row level security;
alter table public.mb_vote_codes  enable row level security;
alter table public.mb_votes       enable row level security;


-- Entrar con el código: devuelve quién vota y los votos que ya guardó.
create or replace function public.mb_vote_session(p_season text, p_code text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_voter text;
begin
  select c.player_id into v_voter
  from mb_vote_codes c
  where c.season = p_season and c.code = upper(trim(p_code));

  if v_voter is null then
    perform pg_sleep(1);  -- frena a quien quiera adivinar códigos
    raise exception 'Código incorrecto';
  end if;

  return jsonb_build_object(
    'voter_id', v_voter,
    'votes', coalesce((
      select jsonb_agg(jsonb_build_object('player_id', v.player_id, 'overall', v.overall, 'tags', v.tags))
      from mb_votes v
      where v.season = p_season and v.voter_id = v_voter
    ), '[]'::jsonb)
  );
end $$;


-- Guardar votos. Solo dentro de las fechas, nunca a uno mismo, y uno por jugador.
create or replace function public.mb_vote_submit(p_season text, p_code text, p_votes jsonb)
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  v_win   record;
  v_voter text;
  v_item  jsonb;
  v_count integer := 0;
  v_tags text[];
begin
  select * into v_win from mb_vote_windows w where w.season = p_season;
  if not found then raise exception 'No hay votación para esa temporada'; end if;
  if now() < v_win.opens_at then raise exception 'La votación todavía no abrió'; end if;
  if now() >= v_win.closes_at then raise exception 'La votación ya cerró'; end if;

  select c.player_id into v_voter
  from mb_vote_codes c
  where c.season = p_season and c.code = upper(trim(p_code));
  if v_voter is null then
    perform pg_sleep(1);
    raise exception 'Código incorrecto';
  end if;

  for v_item in select * from jsonb_array_elements(p_votes) loop
    -- solo jugadores del plantel con código, y nunca a uno mismo
    continue when (v_item->>'player_id') = v_voter;
    continue when not exists (
      select 1 from mb_vote_codes c where c.season = p_season and c.player_id = v_item->>'player_id'
    );

    v_tags := ARRAY[]::text[];
    if v_item ? 'tags' then
      if jsonb_typeof(v_item->'tags') <> 'array' then raise exception 'Etiquetas inválidas'; end if;
      select coalesce(array_agg(distinct t), ARRAY[]::text[]) into v_tags from jsonb_array_elements_text(v_item->'tags') t;
      if cardinality(v_tags) > 3 or array_position(v_tags, null) is not null or not (v_tags <@ ARRAY['Defensor', 'Goleador', 'Toda la cancha', 'Lateral / extremo', 'Creador de juego', 'Enérgico', 'Corredor', 'Posicional', 'Confiable', '9 de área', 'Comodín', 'Recuperador', 'Asistidor', 'Regateador', 'Buen posicionamiento', 'Líder', 'Atajador', 'Buenos reflejos', 'Buen juego con los pies', 'Seguro en las salidas']::text[]) then raise exception 'Etiquetas inválidas: elegí hasta tres'; end if;
    end if;
    insert into mb_votes (season, voter_id, player_id, overall, updated_at, tags)
    values (p_season, v_voter, v_item->>'player_id',
            least(99, greatest(40, (v_item->>'overall')::int)), now(), v_tags)
    on conflict (season, voter_id, player_id)
    do update set overall = excluded.overall, updated_at = now(), tags = case when v_item ? 'tags' then excluded.tags else mb_votes.tags end;

    v_count := v_count + 1;
  end loop;

  return v_count;
end $$;


-- Cuántos votaron (público, sin decir quiénes).
create or replace function public.mb_vote_participation(p_season text)
returns jsonb
language sql security definer set search_path = public
as $$
  select jsonb_build_object(
    'voters', (select count(distinct v.voter_id) from mb_votes v where v.season = p_season),
    'codes',  (select count(*) from mb_vote_codes c where c.season = p_season)
  );
$$;


-- Promedios por jugador. Públicos recién cuando cierra; el admin los ve siempre.
create or replace function public.mb_vote_results(p_season text)
returns table (r_player_id text, r_promedio numeric, r_votos integer)
language plpgsql security definer set search_path = public
as $$
declare
  v_win record;
begin
  select * into v_win from mb_vote_windows w where w.season = p_season;
  if not found then raise exception 'No hay votación para esa temporada'; end if;
  if now() < v_win.closes_at and auth.uid() is null then
    raise exception 'Los resultados se ven cuando cierra la votación';
  end if;

  return query
    select v.player_id, round(avg(v.overall), 1), count(*)::integer
    from mb_votes v
    where v.season = p_season
    group by v.player_id;
end $$;


-- Admin: crea los códigos que falten y devuelve la lista completa.
create or replace function public.mb_vote_admin_codes(p_season text, p_player_ids text[])
returns table (r_player_id text, r_code text)
language plpgsql security definer set search_path = public
as $$
declare
  v_id   text;
  v_code text;
begin
  if auth.uid() is null then raise exception 'Solo el admin puede ver los códigos'; end if;

  foreach v_id in array p_player_ids loop
    if not exists (select 1 from mb_vote_codes c where c.season = p_season and c.player_id = v_id) then
      loop
        v_code := 'MB-' || upper(substr(md5(gen_random_uuid()::text), 1, 4))
               || '-' || upper(substr(md5(gen_random_uuid()::text), 1, 4));
        begin
          insert into mb_vote_codes (season, player_id, code) values (p_season, v_id, v_code);
          exit;
        exception when unique_violation then
          -- código repetido: probar otro
        end;
      end loop;
    end if;
  end loop;

  return query
    select c.player_id, c.code
    from mb_vote_codes c
    where c.season = p_season and c.player_id = any (p_player_ids);
end $$;


-- Admin: invalida el código de un jugador (por si se filtró). Sus votos se mantienen.
create or replace function public.mb_vote_admin_reset_code(p_season text, p_player_id text)
returns boolean
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Solo el admin puede cambiar códigos'; end if;
  delete from mb_vote_codes c where c.season = p_season and c.player_id = p_player_id;
  return true;
end $$;


-- Quién puede llamar a cada función.
revoke all on function public.mb_vote_session(text, text)              from public;
revoke all on function public.mb_vote_submit(text, text, jsonb)        from public;
revoke all on function public.mb_vote_participation(text)              from public;
revoke all on function public.mb_vote_results(text)                    from public;
revoke all on function public.mb_vote_admin_codes(text, text[])        from public;
revoke all on function public.mb_vote_admin_reset_code(text, text)     from public;

grant execute on function public.mb_vote_session(text, text)           to anon, authenticated;
grant execute on function public.mb_vote_submit(text, text, jsonb)     to anon, authenticated;
grant execute on function public.mb_vote_participation(text)           to anon, authenticated;
grant execute on function public.mb_vote_results(text)                 to anon, authenticated;
grant execute on function public.mb_vote_admin_codes(text, text[])     to authenticated;
grant execute on function public.mb_vote_admin_reset_code(text, text)  to authenticated;

-- Resultados agregados de etiquetas, protegidos igual que las medias.
create or replace function public.mb_vote_tag_results(p_season text)
returns table (r_player_id text, r_tag text, r_count integer)
language plpgsql security definer set search_path = public
as $$
declare v_win record;
begin
  select * into v_win from mb_vote_windows w where w.season = p_season;
  if not found then raise exception 'No hay votación para esa temporada'; end if;
  if now() < v_win.closes_at and auth.uid() is null then raise exception 'Los resultados se ven cuando cierra la votación'; end if;
  return query select v.player_id, t.label, count(*)::integer from mb_votes v cross join lateral unnest(v.tags) as t(label) where v.season = p_season group by v.player_id, t.label;
end $$;
revoke all on function public.mb_vote_tag_results(text) from public;
grant execute on function public.mb_vote_tag_results(text) to anon, authenticated;
