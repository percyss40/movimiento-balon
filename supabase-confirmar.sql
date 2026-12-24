-- Movimiento Balón: confirmar equipos y elecciones definitivas (correr después de supabase-cancha.sql).
alter table public.mb_drafts add column if not exists confirmed text[] not null default '{}';

-- Una elección no se puede deshacer, ni siquiera el admin.
drop function if exists public.mb_draft_undo(uuid, text);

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
     or exists (select 1 from unnest(p_slots) x where x is not null and not x = any(v_d.pool || v_d.captain_a || v_d.captain_b))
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
