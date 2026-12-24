-- Movimiento Balón: el admin confirma el partido que sale del draft (correr después de supabase-confirmar.sql).
-- null = falta decidir, confirmed = próximo partido, rejected = descartado, played = ya tiene resultado.
alter table public.mb_drafts add column if not exists match_status text check (match_status in ('confirmed', 'rejected', 'played'));
alter table public.mb_drafts add column if not exists match_date date;

create or replace function public.mb_draft_match(p_id uuid, p_status text, p_date date default null)
returns public.mb_drafts
language plpgsql security definer set search_path = public
as $$
declare
  v_d public.mb_drafts;
begin
  if auth.uid() is null then raise exception 'Solo el admin puede confirmar el partido'; end if;
  if p_status is null or p_status not in ('confirmed', 'rejected', 'played') then raise exception 'Estado inválido'; end if;
  select * into v_d from mb_drafts where id = p_id for update;
  if not found or v_d.status <> 'done' then raise exception 'El draft todavía no terminó'; end if;
  if p_status = 'confirmed' then
    if p_date is null then raise exception 'Falta la fecha del partido'; end if;
    if v_d.match_status is distinct from 'confirmed' and cardinality(v_d.confirmed) < 2 then
      raise exception 'Falta que confirmen los dos capitanes';
    end if;
  end if;
  if p_status = 'played' and v_d.match_status is distinct from 'confirmed' then raise exception 'Ese partido no está confirmado'; end if;
  update mb_drafts set match_status = p_status, match_date = coalesce(p_date, match_date), updated_at = clock_timestamp()
   where id = p_id returning * into v_d;
  return v_d;
end $$;

revoke execute on function public.mb_draft_match(uuid, text, date) from public, anon;
grant execute on function public.mb_draft_match(uuid, text, date) to authenticated;
notify pgrst, 'reload schema';
