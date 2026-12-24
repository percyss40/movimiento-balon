-- Movimiento Balón: formaciones en la cancha (correr después de supabase-modo-prueba.sql).
-- lineups = {"A": {"f": "3-2-1", "s": [arquero, 6 jugadores]}, "B": {...}}
alter table public.mb_drafts add column if not exists lineups jsonb not null default '{}'::jsonb;

-- Cada capitán ubica solo a su equipo; el admin, a los dos.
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
         updated_at = clock_timestamp()
   where id = p_id returning * into v_d;
  return v_d;
end $$;

grant execute on function public.mb_draft_lineup(uuid, text, text, text, text[]) to anon, authenticated;
notify pgrst, 'reload schema';
