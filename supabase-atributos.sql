-- Votación de atributos 2027. No borra votos ni códigos existentes.
begin;
alter table public.mb_votes add column if not exists stats jsonb;
alter table public.mb_votes add column if not exists legacy_overall smallint;
update public.mb_votes set legacy_overall=overall where stats is null and legacy_overall is null;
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
      select jsonb_agg(jsonb_build_object('player_id', v.player_id, 'overall', v.overall, 'stats', v.stats, 'tags', v.tags))
      from mb_votes v
      where v.season = p_season and v.voter_id = v_voter
    ), '[]'::jsonb)
  );
end $$;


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
  v_stats jsonb;
  v_overall integer;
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
    v_stats := v_item->'stats';
    if v_stats is null or jsonb_typeof(v_stats) <> 'object' then raise exception 'Completá los seis atributos de 40 a 99'; end if;
    if (select count(*) from jsonb_object_keys(v_stats)) <> 6 or exists (
      select 1 from unnest(array['pace','shooting','passing','dribbling','defense','physical']) k
      where v_stats->k is null or jsonb_typeof(v_stats->k) <> 'number'
         or not (v_stats->>k ~ '^[0-9]{2}$') or (v_stats->>k)::int not between 40 and 99
    ) then raise exception 'Completá los seis atributos con números enteros de 40 a 99'; end if;
    if v_item->>'player_id' in ('player-zapana-daniel','player-conil-nahuel') then
      v_overall := round(((v_stats->>'pace')::numeric * 15 + (v_stats->>'shooting')::numeric * 25 + (v_stats->>'passing')::numeric * 5 + (v_stats->>'dribbling')::numeric * 15 + (v_stats->>'defense')::numeric * 20 + (v_stats->>'physical')::numeric * 20)/100);
    else
      v_overall := round(((v_stats->>'pace')::numeric + (v_stats->>'shooting')::numeric + (v_stats->>'passing')::numeric + (v_stats->>'dribbling')::numeric + (v_stats->>'defense')::numeric + (v_stats->>'physical')::numeric)/6);
    end if;
    insert into mb_votes (season, voter_id, player_id, overall, updated_at, tags, stats)
    values (p_season, v_voter, v_item->>'player_id',
            v_overall, now(), v_tags, v_stats)
    on conflict (season, voter_id, player_id)
    do update set stats = excluded.stats, overall = excluded.overall, updated_at = now(), tags = case when v_item ? 'tags' then excluded.tags else mb_votes.tags end;

    v_count := v_count + 1;
  end loop;

  return v_count;
end $$;


create or replace function public.mb_vote_participation(p_season text)
returns jsonb
language sql security definer set search_path = public
as $$
  select jsonb_build_object(
    'voters', (select count(distinct v.voter_id) from mb_votes v where v.season = p_season and v.stats is not null),
    'codes',  (select count(*) from mb_vote_codes c where c.season = p_season)
  );
$$;



create or replace function public.mb_vote_stat_results(p_season text)
returns table (r_player_id text, r_stats jsonb, r_votos integer)
language plpgsql security definer set search_path = public
as $$
declare v_win record;
begin
  select * into v_win from mb_vote_windows w where w.season = p_season;
  if not found then raise exception 'No hay votación para esa temporada'; end if;
  if now() < v_win.closes_at and auth.uid() is null then
    raise exception 'Los resultados se ven cuando cierra la votación';
  end if;
  return query select v.player_id, jsonb_build_object('pace', round(avg((v.stats->>'pace')::numeric))::int, 'shooting', round(avg((v.stats->>'shooting')::numeric))::int, 'passing', round(avg((v.stats->>'passing')::numeric))::int, 'dribbling', round(avg((v.stats->>'dribbling')::numeric))::int, 'defense', round(avg((v.stats->>'defense')::numeric))::int, 'physical', round(avg((v.stats->>'physical')::numeric))::int), count(*)::integer
  from mb_votes v where v.season = p_season and v.stats is not null group by v.player_id;
end $$;
revoke all on function public.mb_vote_stat_results(text) from public;
grant execute on function public.mb_vote_stat_results(text) to anon, authenticated;

commit;
select count(*) filter (where stats is null) as votos_anteriores, count(distinct voter_id) filter (where stats is null) as votantes_anteriores from public.mb_votes where season='2027';
