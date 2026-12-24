-- Movimiento Balón: votación mensual de cartas especiales (correr después de supabase-modo-prueba.sql y supabase-partido.sql).
-- Del 1 al 5 de cada mes se vota el mes anterior. Se abre sola: los jugadores salen de los partidos cargados.
create table if not exists public.mb_mes (
  mes       text primary key,
  jugadores text[] not null,
  capitanes text[] not null default ARRAY[]::text[],
  opens_at  timestamptz not null,
  closes_at timestamptz not null,
  is_test   boolean not null default false
);
create table if not exists public.mb_mes_votes (
  mes        text not null references public.mb_mes(mes) on delete cascade,
  voter_id   text not null,
  tipo       text not null check (tipo in ('mes', 'muralla', 'capitan', 'baja')),
  player_id  text not null,
  updated_at timestamptz not null default now(),
  primary key (mes, voter_id, tipo),
  check (voter_id <> player_id)
);
alter table public.mb_mes       enable row level security;
alter table public.mb_mes_votes enable row level security;
revoke all on public.mb_mes, public.mb_mes_votes from anon, authenticated;
drop policy if exists "mb_mes lectura publica" on public.mb_mes;
create policy "mb_mes lectura publica" on public.mb_mes for select to anon, authenticated using (true);
grant select on public.mb_mes to anon, authenticated;

-- Abre (o actualiza) la votación del mes anterior. La puede llamar cualquiera: no recibe datos, los calcula.
create or replace function public.mb_mes_abrir()
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
  v_ini date := date_trunc('month', v_hoy)::date;
  v_mes text := to_char(v_ini - 1, 'YYYY-MM');
  v_jug text[];
  v_cap text[];
begin
  if v_hoy > v_ini + 4 or v_mes < '2027-01' then return; end if;
  select array_agg(distinct x order by x) into v_jug
  from app_state s
  cross join lateral jsonb_array_elements(s.data->'matches') m
  cross join lateral jsonb_array_elements_text(coalesce(m->'teamA', '[]'::jsonb) || coalesce(m->'teamB', '[]'::jsonb)) x
  where s.id = 'main' and left(m->>'date', 7) = v_mes and x not like 'invitado-%';
  if coalesce(cardinality(v_jug), 0) = 0 then return; end if;
  select coalesce(array_agg(distinct c), ARRAY[]::text[]) into v_cap
  from mb_drafts d cross join lateral unnest(ARRAY[d.captain_a, d.captain_b]) c
  where not d.is_test and d.match_status = 'played' and to_char(d.match_date, 'YYYY-MM') = v_mes and c = any(v_jug);
  insert into mb_mes (mes, jugadores, capitanes, opens_at, closes_at)
  values (v_mes, v_jug, v_cap, v_ini::timestamp at time zone 'America/Argentina/Buenos_Aires',
          (v_ini + 5)::timestamp at time zone 'America/Argentina/Buenos_Aires')
  on conflict (mes) do update set jugadores = excluded.jugadores, capitanes = excluded.capitanes
  where mb_mes.jugadores is distinct from excluded.jugadores or mb_mes.capitanes is distinct from excluded.capitanes;
end $$;

-- Interna: quién es el dueño del código.
create or replace function public.mb_mes_voter(p_code text, p_test boolean)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  v_voter text;
begin
  select c.player_id into v_voter from mb_vote_codes c
  where c.code = upper(trim(p_code)) and (c.season = 'PRUEBA') = p_test;
  if v_voter is null then
    perform pg_sleep(1);
    raise exception 'Código incorrecto';
  end if;
  return v_voter;
end $$;

create or replace function public.mb_mes_session(p_code text, p_mes text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_m public.mb_mes;
  v_voter text;
begin
  select * into v_m from mb_mes where mes = p_mes;
  if not found then raise exception 'No hay votación para ese mes'; end if;
  v_voter := mb_mes_voter(p_code, v_m.is_test);
  return jsonb_build_object('voter_id', v_voter, 'played', v_voter = any(v_m.jugadores),
    'votes', coalesce((select jsonb_object_agg(v.tipo, v.player_id) from mb_mes_votes v where v.mes = p_mes and v.voter_id = v_voter), '{}'::jsonb));
end $$;

-- Guarda la boleta entera: lo que queda en blanco se borra.
create or replace function public.mb_mes_vote(p_code text, p_mes text, p_votes jsonb)
returns int
language plpgsql security definer set search_path = public
as $$
declare
  v_m public.mb_mes;
  v_voter text;
  r record;
  v_n int := 0;
begin
  select * into v_m from mb_mes where mes = p_mes;
  if not found then raise exception 'No hay votación para ese mes'; end if;
  if now() < v_m.opens_at or now() >= v_m.closes_at then raise exception 'La votación del mes está cerrada'; end if;
  if p_votes is null or jsonb_typeof(p_votes) <> 'object' then raise exception 'Votos inválidos'; end if;
  v_voter := mb_mes_voter(p_code, v_m.is_test);
  if not v_voter = any(v_m.jugadores) then raise exception 'Solo votan los que jugaron ese mes'; end if;
  delete from mb_mes_votes where mes = p_mes and voter_id = v_voter;
  for r in select key, value from jsonb_each_text(p_votes) where coalesce(value, '') <> '' loop
    if r.key not in ('mes', 'muralla', 'capitan', 'baja') then raise exception 'Carta inválida'; end if;
    if r.value = v_voter then raise exception 'No te podés votar a vos mismo'; end if;
    if not r.value = any(case when r.key = 'capitan' then v_m.capitanes else v_m.jugadores end) then raise exception 'Ese jugador no se puede votar para esa carta'; end if;
    insert into mb_mes_votes (mes, voter_id, tipo, player_id) values (p_mes, v_voter, r.key, r.value);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

create or replace function public.mb_mes_participation(p_mes text)
returns int
language sql security definer set search_path = public
as $$ select count(distinct voter_id)::int from mb_mes_votes where mes = p_mes $$;

-- Ganadores de los meses ya cerrados. Nunca devuelve cuántos votos sacó cada uno, tampoco al admin.
-- Cartas buenas: el más votado con 2 votos o más (si empatan, ganan todos).
-- En baja: 3 votos o más, al menos la mitad de los que votaron, y sin empate.
create or replace function public.mb_mes_results(p_test boolean default false)
returns table (r_mes text, r_tipo text, r_player_id text, r_desde timestamptz)
language sql security definer set search_path = public
as $$
  with c as (
    select v.mes, v.tipo, v.player_id, count(*) as n
    from mb_mes_votes v join mb_mes m on m.mes = v.mes
    where m.is_test = coalesce(p_test, false) and now() >= m.closes_at
    group by 1, 2, 3
  ), t as (
    select c.*, rank() over w as pos, count(*) over (partition by c.mes, c.tipo, c.n) as iguales
    from c window w as (partition by c.mes, c.tipo order by c.n desc)
  )
  select t.mes, t.tipo, t.player_id, m.closes_at
  from t join mb_mes m on m.mes = t.mes
  where t.pos = 1 and case when t.tipo = 'baja'
    then t.iguales = 1 and t.n >= 3 and t.n * 2 >= (select count(distinct x.voter_id) from mb_mes_votes x where x.mes = t.mes)
    else t.n >= 2 end
  order by t.mes, t.tipo, t.player_id
$$;

-- ---------- modo prueba ----------
create or replace function public.mb_test_mes_open(p_players text[], p_capitanes text[])
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Solo el admin puede usar el modo prueba'; end if;
  if coalesce(cardinality(p_players), 0) = 0 then raise exception 'Faltan los jugadores'; end if;
  delete from mb_mes where is_test;
  insert into mb_mes (mes, jugadores, capitanes, opens_at, closes_at, is_test)
  values ('PRUEBA', p_players, coalesce(p_capitanes, ARRAY[]::text[]), now(), now() + interval '48 hours', true);
  insert into mb_vote_codes (season, player_id, code)
  select 'PRUEBA', x, 'PRUEBA-' || upper(substr(md5(gen_random_uuid()::text), 1, 6))
  from (select distinct unnest(p_players) as x) s
  on conflict (season, player_id) do nothing;
end $$;

create or replace function public.mb_test_mes_close()
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Solo el admin puede usar el modo prueba'; end if;
  update mb_mes set closes_at = now() where is_test and closes_at > now();
end $$;

create or replace function public.mb_test_clear()
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Solo el admin puede usar el modo prueba'; end if;
  delete from mb_motm where is_test;
  delete from mb_drafts where is_test;
  delete from mb_mes where is_test;
  delete from mb_vote_codes where season = 'PRUEBA';
end $$;

revoke execute on function public.mb_mes_voter(text, boolean) from public, anon, authenticated;
revoke execute on function public.mb_test_mes_open(text[], text[]), public.mb_test_mes_close(), public.mb_test_clear() from public, anon;
grant execute on function public.mb_test_mes_open(text[], text[]), public.mb_test_mes_close(), public.mb_test_clear() to authenticated;
grant execute on function public.mb_mes_abrir(), public.mb_mes_session(text, text), public.mb_mes_vote(text, text, jsonb),
  public.mb_mes_participation(text), public.mb_mes_results(boolean) to anon, authenticated;
notify pgrst, 'reload schema';
