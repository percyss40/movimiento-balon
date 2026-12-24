-- Movimiento Balón: carta Héroe (correr después de supabase-cartas.sql).
-- Al votar el MVP, cada uno puede marcar además que ese jugador merece la carta Héroe. Hacen falta 8 marcas para el mismo jugador.
alter table public.mb_motm_votes add column if not exists heroe boolean not null default false;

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
    'vote', (select v.player_id from mb_motm_votes v where v.match_id = p_match_id and v.voter_id = v_voter),
    'heroe', coalesce((select v.heroe from mb_motm_votes v where v.match_id = p_match_id and v.voter_id = v_voter), false)
  );
end $$;

-- Reemplaza a la de tres datos. Con p_heroe por defecto, una página vieja abierta sigue pudiendo votar.
drop function if exists public.mb_motm_vote(text, text, text);
create or replace function public.mb_motm_vote(p_code text, p_match_id text, p_player_id text, p_heroe boolean default false)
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
  insert into mb_motm_votes (match_id, voter_id, player_id, heroe, updated_at)
  values (p_match_id, v_voter, p_player_id, coalesce(p_heroe, false), now())
  on conflict (match_id, voter_id) do update set player_id = excluded.player_id, heroe = excluded.heroe, updated_at = now();
  return p_player_id;
end $$;

-- Resultado del MVP, ahora con cuántos marcaron la carta Héroe.
drop function if exists public.mb_motm_results(text);
create function public.mb_motm_results(p_match_id text)
returns table (r_player_id text, r_votes int, r_heroe int)
language plpgsql security definer set search_path = public
as $$
declare
  v_m public.mb_motm;
begin
  select * into v_m from mb_motm where match_id = p_match_id;
  if not found then raise exception 'No hay votación de MVP para ese partido'; end if;
  if now() < v_m.closes_at and auth.uid() is null then raise exception 'El MVP se conoce cuando cierra la votación'; end if;
  return query
    select v.player_id, count(*)::int, (count(*) filter (where v.heroe))::int from mb_motm_votes v
    where v.match_id = p_match_id group by v.player_id order by 2 desc, 1;
end $$;

-- Quiénes ganaron la carta Héroe en cada partido ya cerrado.
create or replace function public.mb_motm_heroes(p_test boolean default false)
returns table (r_match_id text, r_player_id text)
language sql security definer set search_path = public
as $$
  select v.match_id, v.player_id
  from mb_motm_votes v join mb_motm m on m.match_id = v.match_id
  where m.is_test = coalesce(p_test, false) and now() >= m.closes_at and v.heroe
  group by 1, 2 having count(*) >= 8
$$;

grant execute on function public.mb_motm_vote(text, text, text, boolean), public.mb_motm_results(text), public.mb_motm_heroes(boolean) to anon, authenticated;
notify pgrst, 'reload schema';
