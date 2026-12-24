-- Movimiento Balón: modo prueba (correr después de supabase-mvp-draft.sql).
-- Lo de prueba lleva is_test = true y la temporada "PRUEBA": no se mezcla con lo real.
alter table public.mb_motm   add column if not exists is_test boolean not null default false;
alter table public.mb_drafts add column if not exists is_test boolean not null default false;

-- Igual que antes, pero un draft real ya no cancela los de prueba.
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
  update mb_drafts set status = 'cancelled', updated_at = now() where status = 'picking' and not is_test;
  insert into mb_drafts (captain_a, captain_b, pool, first_team)
  values (p_captain_a, p_captain_b, v_pool, v_first) returning id into v_id;
  insert into mb_draft_tokens (draft_id, team, token_hash) values (v_id, 'A', md5(v_ta)), (v_id, 'B', md5(v_tb));
  return jsonb_build_object('id', v_id, 'first_team', v_first, 'token_a', v_ta, 'token_b', v_tb);
end $$;

-- Draft de prueba: reemplaza al draft de prueba anterior.
create or replace function public.mb_test_draft_create(p_captain_a text, p_captain_b text, p_pool text[])
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_pool  text[];
  v_first text := case when random() < 0.5 then 'A' else 'B' end;
  v_id    uuid;
  v_ta    text := replace(gen_random_uuid()::text, '-', '');
  v_tb    text := replace(gen_random_uuid()::text, '-', '');
begin
  if auth.uid() is null then raise exception 'Solo el admin puede usar el modo prueba'; end if;
  if p_captain_a is null or p_captain_b is null or p_captain_a = p_captain_b then
    raise exception 'Elegí dos capitanes distintos';
  end if;
  select coalesce(array_agg(distinct x), ARRAY[]::text[]) into v_pool
  from unnest(p_pool) x where x is not null and x not in (p_captain_a, p_captain_b);
  if cardinality(v_pool) < 2 then raise exception 'Faltan jugadores para el draft'; end if;
  delete from mb_drafts where is_test;
  insert into mb_drafts (captain_a, captain_b, pool, first_team, is_test)
  values (p_captain_a, p_captain_b, v_pool, v_first, true) returning id into v_id;
  insert into mb_draft_tokens (draft_id, team, token_hash) values (v_id, 'A', md5(v_ta)), (v_id, 'B', md5(v_tb));
  return jsonb_build_object('id', v_id, 'first_team', v_first, 'token_a', v_ta, 'token_b', v_tb);
end $$;

-- Votación de MVP de prueba, con códigos de prueba (los reales no se tocan).
create or replace function public.mb_test_motm_open(p_team_a text[], p_team_b text[])
returns text
language plpgsql security definer set search_path = public
as $$
declare
  v_match text := 'prueba-' || gen_random_uuid()::text;
begin
  if auth.uid() is null then raise exception 'Solo el admin puede usar el modo prueba'; end if;
  if coalesce(cardinality(p_team_a), 0) = 0 or coalesce(cardinality(p_team_b), 0) = 0 then
    raise exception 'Faltan las formaciones del partido';
  end if;
  delete from mb_motm where is_test;
  delete from mb_vote_codes where season = 'PRUEBA';
  insert into mb_motm (match_id, season, team_a, team_b, closes_at, is_test)
  values (v_match, 'PRUEBA', p_team_a, p_team_b, now() + interval '48 hours', true);
  insert into mb_vote_codes (season, player_id, code)
  select 'PRUEBA', x, 'PRUEBA-' || upper(substr(md5(gen_random_uuid()::text), 1, 6))
  from (select distinct unnest(p_team_a || p_team_b) as x) s;
  return v_match;
end $$;

create or replace function public.mb_test_codes()
returns table (r_player_id text, r_code text)
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Solo el admin puede usar el modo prueba'; end if;
  return query select c.player_id, c.code from mb_vote_codes c where c.season = 'PRUEBA' order by 1;
end $$;

create or replace function public.mb_test_motm_close()
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Solo el admin puede usar el modo prueba'; end if;
  update mb_motm set closes_at = now() where is_test and closes_at > now();
end $$;

create or replace function public.mb_test_clear()
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Solo el admin puede usar el modo prueba'; end if;
  delete from mb_motm where is_test;
  delete from mb_drafts where is_test;
  delete from mb_vote_codes where season = 'PRUEBA';
end $$;

revoke execute on function public.mb_test_draft_create(text, text, text[]), public.mb_test_motm_open(text[], text[]),
  public.mb_test_codes(), public.mb_test_motm_close(), public.mb_test_clear() from public, anon;
grant execute on function public.mb_test_draft_create(text, text, text[]), public.mb_test_motm_open(text[], text[]),
  public.mb_test_codes(), public.mb_test_motm_close(), public.mb_test_clear() to authenticated;
notify pgrst, 'reload schema';
