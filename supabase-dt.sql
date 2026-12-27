-- Movimiento Balón: DT que eligen en el draft pero no juegan (correr después de supabase-confirmar.sql).
-- Se guardan en captain_a / captain_b como 'dt:<id de jugador>' o 'dt:<nombre>'. No ocupan lugar en el equipo.

-- Quién arranca. Con un DT contra un capitán que juega y cantidad impar, no se sortea:
-- la elección de más le toca al DT, así quedan los dos equipos iguales.
create or replace function public.mb_draft_first(p_captain_a text, p_captain_b text, p_n int)
returns text
language sql volatile set search_path = public
as $$
  select case
    when (p_captain_a like 'dt:%') <> (p_captain_b like 'dt:%') and p_n % 2 = 1
      then case when (p_captain_a like 'dt:%') = (p_n % 4 = 1) then 'A' else 'B' end
    when random() < 0.5 then 'A' else 'B' end
$$;

-- Controla los datos y crea el draft (interna).
create or replace function public.mb_draft_new(p_captain_a text, p_captain_b text, p_pool text[], p_test boolean)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_a     text := btrim(p_captain_a);
  v_b     text := btrim(p_captain_b);
  v_pool  text[];
  v_first text;
  v_id    uuid;
  v_ta    text := replace(gen_random_uuid()::text, '-', '');
  v_tb    text := replace(gen_random_uuid()::text, '-', '');
begin
  if coalesce(regexp_replace(v_a, '^dt:', ''), '') = '' or coalesce(regexp_replace(v_b, '^dt:', ''), '') = ''
     or lower(regexp_replace(v_a, '^dt:', '')) = lower(regexp_replace(v_b, '^dt:', '')) then
    raise exception 'Elegí dos personas distintas para armar los equipos';
  end if;
  if length(v_a) > 80 or length(v_b) > 80 then raise exception 'El nombre del DT es muy largo'; end if;
  select coalesce(array_agg(x order by ord), ARRAY[]::text[]) into v_pool
  from (select x, min(ord) as ord from unnest(p_pool) with ordinality as u(x, ord)
        where x is not null and x not like 'dt:%'
          and x not in (regexp_replace(v_a, '^dt:', ''), regexp_replace(v_b, '^dt:', '')) group by x) s;
  if cardinality(v_pool) < 2 then raise exception 'Faltan jugadores para el draft'; end if;
  v_first := mb_draft_first(v_a, v_b, cardinality(v_pool));
  if p_test then delete from mb_drafts where is_test;
  else update mb_drafts set status = 'cancelled', updated_at = now() where status = 'picking' and not is_test; end if;
  insert into mb_drafts (captain_a, captain_b, pool, first_team, is_test)
  values (v_a, v_b, v_pool, v_first, p_test) returning id into v_id;
  insert into mb_draft_tokens (draft_id, team, token_hash) values (v_id, 'A', md5(v_ta)), (v_id, 'B', md5(v_tb));
  return jsonb_build_object('id', v_id, 'first_team', v_first, 'token_a', v_ta, 'token_b', v_tb);
end $$;
revoke execute on function public.mb_draft_new(text, text, text[], boolean) from public, anon, authenticated;

create or replace function public.mb_draft_create(p_captain_a text, p_captain_b text, p_pool text[])
returns jsonb
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Solo el admin puede armar un draft'; end if;
  return mb_draft_new(p_captain_a, p_captain_b, p_pool, false);
end $$;

create or replace function public.mb_test_draft_create(p_captain_a text, p_captain_b text, p_pool text[])
returns jsonb
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Solo el admin puede usar el modo prueba'; end if;
  return mb_draft_new(p_captain_a, p_captain_b, p_pool, true);
end $$;

-- Igual que en supabase-confirmar.sql, pero el DT no entra en la cancha ni se cuenta.
-- Mover a alguien después de confirmar obliga a confirmar de nuevo.
create or replace function public.mb_draft_lineup(p_id uuid, p_token text, p_team text, p_formation text, p_slots text[])
returns public.mb_drafts
language plpgsql security definer set search_path = public
as $$
declare
  v_team text;
  v_d    public.mb_drafts;
begin
  v_team := mb_draft_team_for_token(p_id, p_token);
  if v_team is null and auth.uid() is null then perform pg_sleep(1); raise exception 'Link de capitán inválido'; end if;
  if p_team is null or p_team not in ('A', 'B') or (auth.uid() is null and v_team <> p_team) then
    raise exception 'Solo podés ubicar a tu equipo';
  end if;
  if p_formation is null or p_formation not in ('3-2-1', '2-2-2', '1-2-3', '3-1-2', '2-3-1', '2-1-3') then
    raise exception 'Formación inválida';
  end if;
  select * into v_d from mb_drafts where id = p_id for update;
  if not found or v_d.status = 'cancelled' then raise exception 'Ese draft se canceló'; end if;
  if coalesce(cardinality(p_slots), 0) <> 7
     or exists (select 1 from unnest(p_slots) x where x is not null and (x like 'dt:%' or not x = any(v_d.pool || v_d.captain_a || v_d.captain_b)))
     or (select count(x) <> count(distinct x) from unnest(p_slots) x) then
    raise exception 'Alineación inválida';
  end if;
  update mb_drafts
     set lineups = jsonb_set(lineups, array[p_team], jsonb_build_object('f', p_formation, 's', to_jsonb(p_slots))),
         confirmed = array_remove(confirmed, p_team),
         updated_at = clock_timestamp()
   where id = p_id returning * into v_d;
  return v_d;
end $$;

-- Confirmar (o reabrir) la formación de un equipo, con el draft terminado.
create or replace function public.mb_draft_confirm(p_id uuid, p_token text, p_team text, p_on boolean)
returns public.mb_drafts
language plpgsql security definer set search_path = public
as $$
declare
  v_team text;
  v_d    public.mb_drafts;
  v_ids  text[];
  v_in   int;
begin
  v_team := mb_draft_team_for_token(p_id, p_token);
  if v_team is null and auth.uid() is null then perform pg_sleep(1); raise exception 'Link de capitán inválido'; end if;
  if p_team is null or p_team not in ('A', 'B') or (auth.uid() is null and v_team <> p_team) then
    raise exception 'Solo podés confirmar tu equipo';
  end if;
  select * into v_d from mb_drafts where id = p_id for update;
  if not found or v_d.status <> 'done' then raise exception 'El draft todavía no terminó'; end if;
  if coalesce(p_on, false) then
    select array_agg(x) || case p_team when 'A' then v_d.captain_a else v_d.captain_b end into v_ids
    from unnest(v_d.picks) with ordinality u(x, k) where mb_draft_turn(v_d.first_team, (k - 1)::int) = p_team;
    v_ids := array(select x from unnest(v_ids) x where x not like 'dt:%');
    select count(*) into v_in from jsonb_array_elements_text(coalesce(v_d.lineups -> p_team -> 's', '[]'::jsonb)) s(x) where x = any(v_ids);
    if v_in < least(7, cardinality(v_ids)) then raise exception 'Falta ubicar jugadores en la cancha'; end if;
  end if;
  update mb_drafts
     set confirmed = array_remove(confirmed, p_team) || case when coalesce(p_on, false) then array[p_team] else '{}'::text[] end,
         updated_at = clock_timestamp()
   where id = p_id returning * into v_d;
  return v_d;
end $$;

grant execute on function public.mb_draft_confirm(uuid, text, text, boolean) to anon, authenticated;
notify pgrst, 'reload schema';
