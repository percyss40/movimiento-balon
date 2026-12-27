-- Movimiento Balón: notas por partido y mini Gran DT (correr después de supabase-heroe.sql).
-- Cada uno arma un equipo por mes: 7 titulares y 3 suplentes. Se cambia los últimos 3 días de un mes y los primeros 3 del siguiente.

-- ---------- notas del partido (1 a 10), en la misma ventana que el MVP ----------
create table if not exists public.mb_notas (
  match_id   text not null references public.mb_motm(match_id) on delete cascade,
  voter_id   text not null,
  player_id  text not null,
  nota       smallint not null check (nota between 1 and 10),
  updated_at timestamptz not null default now(),
  primary key (match_id, voter_id, player_id),
  check (voter_id <> player_id)
);
alter table public.mb_notas enable row level security;
revoke all on public.mb_notas from anon, authenticated;

create or replace function public.mb_notas_session(p_code text, p_match_id text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare v_voter text;
begin
  v_voter := mb_motm_session(p_code, p_match_id)->>'voter_id';
  return coalesce((select jsonb_object_agg(player_id, nota) from mb_notas where match_id = p_match_id and voter_id = v_voter), '{}'::jsonb);
end $$;

-- Guarda todas las notas juntas: las que no vienen se borran.
create or replace function public.mb_notas_vote(p_code text, p_match_id text, p_notas jsonb)
returns int
language plpgsql security definer set search_path = public
as $$
declare
  v_m public.mb_motm;
  v_s jsonb;
  v_voter text;
  r record;
  v_n int := 0;
begin
  v_s := mb_motm_session(p_code, p_match_id);
  v_voter := v_s->>'voter_id';
  select * into v_m from mb_motm where match_id = p_match_id;
  if now() < v_m.opens_at or now() >= v_m.closes_at then raise exception 'La votación del partido está cerrada'; end if;
  if not (v_s->>'played')::boolean then raise exception 'Solo ponen notas los que jugaron este partido'; end if;
  if p_notas is null or jsonb_typeof(p_notas) <> 'object' then raise exception 'Notas inválidas'; end if;
  delete from mb_notas where match_id = p_match_id and voter_id = v_voter;
  for r in select key, value from jsonb_each_text(p_notas) loop
    if r.value !~ '^([1-9]|10)$' then raise exception 'Las notas van del 1 al 10'; end if;
    if r.key = v_voter then raise exception 'No te podés poner nota a vos mismo'; end if;
    if not r.key = any(v_m.team_a || v_m.team_b) then raise exception 'Ese jugador no jugó este partido'; end if;
    insert into mb_notas (match_id, voter_id, player_id, nota) values (p_match_id, v_voter, r.key, r.value::int);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

-- ---------- Gran DT ----------
create table if not exists public.mb_dt_precios (
  mes       text not null,
  player_id text not null,
  precio    int not null,
  arquero   boolean not null default false,
  primary key (mes, player_id)
);
-- Una fila por día en que se guardó: para cada partido vale lo último guardado antes de ese día.
create table if not exists public.mb_dt_equipos (
  mes        text not null,
  dt_id      text not null,
  dia        date not null,
  titulares  text[] not null,
  suplentes  text[] not null,
  capitan    text not null,
  updated_at timestamptz not null default now(),
  primary key (mes, dt_id, dia)
);
alter table public.mb_dt_precios enable row level security;
alter table public.mb_dt_equipos enable row level security;
revoke all on public.mb_dt_precios, public.mb_dt_equipos from anon, authenticated;

create or replace function public.mb_dt_hoy() returns date
language sql stable set search_path = public
as $$ select (now() at time zone 'America/Argentina/Buenos_Aires')::date $$;

-- Mes que se puede editar ese día, o null si está cerrado.
-- Excepción: como la temporada arranca en enero de 2027, todo diciembre de 2026 queda abierto.
create or replace function public.mb_dt_ventana(p_dia date) returns text
language sql immutable set search_path = public
as $$
  select case when x.mes >= '2027-01' then x.mes end from (select case
    when to_char(p_dia, 'YYYY-MM') = '2026-12' then '2027-01'
    when extract(day from p_dia) <= 3 then to_char(p_dia, 'YYYY-MM')
    when p_dia + 3 >= (date_trunc('month', p_dia) + interval '1 month')::date then to_char(p_dia + 3, 'YYYY-MM')
  end as mes) x
$$;

-- Puntos de cada jugador en cada partido con la votación ya cerrada.
-- Nota promedio (6 si tuvo menos de 3), +2 por gol, +3 ganar, +1 empatar, +5 MVP,
-- y el arquero +6 si recibió hasta 3 goles o +3 si recibió de 4 a 6.
create or replace function public.mb_dt_puntos()
returns table (r_match_id text, r_fecha date, r_player_id text, r_nota numeric, r_goles int, r_resultado int, r_mvp boolean, r_valla int, r_puntos numeric)
language sql stable security definer set search_path = public
as $$
  with est as (select data from app_state where id = 'main'),
  arq as (
    select p->>'id' as id from est, jsonb_array_elements(est.data->'players') p
    where p->>'position' = 'Arquero' or p->>'id' in ('player-zapana-daniel', 'player-conil-nahuel')
  ),
  par as (
    select m->>'id' as id, (m->>'date')::date as fecha, m,
      coalesce((m->>'scoreA')::int, 0) as sa, coalesce((m->>'scoreB')::int, 0) as sb,
      coalesce(nullif(m->>'mvp', ''), (
        select t.player_id from (select v.player_id, rank() over w as pos, count(*) over (partition by count(*)) as iguales
          from mb_motm_votes v where v.match_id = m->>'id' group by v.player_id window w as (order by count(*) desc)) t
        where t.pos = 1 and t.iguales = 1)) as mvp
    from est, jsonb_array_elements(est.data->'matches') m
    join mb_motm mm on mm.match_id = m->>'id' and not mm.is_test and now() >= mm.closes_at
    where m->>'date' >= '2027-01-01'
  ),
  jug as (
    select distinct par.id, par.fecha, par.m, par.mvp, x.pid, x.lado,
      case when par.sa = par.sb then 1 when (par.sa > par.sb) = (x.lado = 'A') then 3 else 0 end as res
    from par cross join lateral (
      select jsonb_array_elements_text(par.m->'teamA') as pid, 'A' as lado
      union all select jsonb_array_elements_text(par.m->'teamB'), 'B') x
    where x.pid not like 'invitado-%'
  ),
  c as (
    select j.*,
      (select count(*)::int from jsonb_array_elements_text(j.m->'scorers') s where s = j.pid) as goles,
      case when j.pid in (select id from arq) and jsonb_array_length(coalesce(j.m->'scorers', '[]'::jsonb)) > 0 then
        (select case when count(*) <= 3 then 6 when count(*) <= 6 then 3 else 0 end from jsonb_array_elements_text(j.m->'scorers') s
         where (j.m->(case j.lado when 'A' then 'teamB' else 'teamA' end)) ? s) else 0 end::int as valla,
      (select case when count(*) >= 3 then round(avg(n.nota), 1) else 6 end from mb_notas n where n.match_id = j.id and n.player_id = j.pid) as nota
    from jug j
  )
  select id, fecha, pid, nota, goles, res, coalesce(mvp = pid, false), valla,
    nota + goles * 2 + res + case when mvp = pid then 5 else 0 end + valla
  from c
$$;

-- Precio de cada uno para un mes. El primero sale de la media. Después sube o baja hasta 2
-- según cuánto sumó en el mes anterior comparado con el resto.
create or replace function public.mb_dt_calcular(p_mes text)
returns table (player_id text, precio int, arquero boolean)
language sql stable security definer set search_path = public
as $$
  with ant as (select to_char(to_date(p_mes || '-01', 'YYYY-MM-DD') - 1, 'YYYY-MM') as mes),
  jug as (
    select p->>'id' as id, coalesce(nullif(p->>'overall', '')::numeric, 70) as media,
      (p->>'position' = 'Arquero' or p->>'id' in ('player-zapana-daniel', 'player-conil-nahuel')) as arq
    from app_state s, jsonb_array_elements(s.data->'players') p where s.id = 'main'
  ),
  suma as (
    select j.id, coalesce(sum(x.r_puntos), 0) as total
    from jug j left join mb_dt_puntos() x on x.r_player_id = j.id and to_char(x.r_fecha, 'YYYY-MM') = (select mes from ant)
    group by j.id
  ),
  st as (select avg(total) as media, stddev_pop(total) as desvio from suma)
  select j.id,
    case when a.precio is null
      then case when j.media < 70 then 4 when j.media < 75 then 6 when j.media < 80 then 8 when j.media < 85 then 11 when j.media < 90 then 14 else 17 end
      else greatest(4, least(20, a.precio + case when st.desvio > 0 then greatest(-2, least(2, round((suma.total - st.media) / st.desvio)::int)) else 0 end))
    end, coalesce(j.arq, false)
  from jug j join suma on suma.id = j.id cross join st
  left join mb_dt_precios a on a.player_id = j.id and a.mes = (select mes from ant)
$$;

-- Estado general. También deja fijos los precios del mes la primera vez que se abre.
create or replace function public.mb_dt_estado()
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_hoy date := mb_dt_hoy();
  v_edita text := mb_dt_ventana(v_hoy);
  v_actual text := to_char(v_hoy, 'YYYY-MM');
  v_mes text := greatest(coalesce(v_edita, v_actual), '2027-01');
  v_ini date := to_date(v_mes || '-01', 'YYYY-MM-DD');
  v_precios jsonb;
begin
  if v_edita is not null or v_mes = v_actual then
    insert into mb_dt_precios (mes, player_id, precio, arquero)
    select v_mes, c.player_id, c.precio, c.arquero from mb_dt_calcular(v_mes) c
    where not exists (select 1 from mb_dt_precios x where x.mes = v_mes and x.player_id = c.player_id)
    on conflict do nothing;
    select jsonb_agg(jsonb_build_object('id', p.player_id, 'precio', p.precio, 'arquero', p.arquero, 'antes', a.precio)) into v_precios
    from mb_dt_precios p left join mb_dt_precios a on a.player_id = p.player_id and a.mes = to_char(v_ini - 1, 'YYYY-MM') where p.mes = v_mes;
  else
    select jsonb_agg(jsonb_build_object('id', c.player_id, 'precio', c.precio, 'arquero', c.arquero)) into v_precios from mb_dt_calcular(v_mes) c;
  end if;
  return jsonb_build_object('hoy', v_hoy, 'abierta', v_edita is not null, 'mes', v_mes, 'presupuesto', 85, 'precios', coalesce(v_precios, '[]'::jsonb),
    'proxima', case when v_edita is null then case when v_hoy < v_ini - 3 then v_ini - 3 else (v_ini + interval '1 month')::date - 3 end end,
    'cierra', v_ini + 2,
    'armados', (select count(distinct e.dt_id) from mb_dt_equipos e where e.mes = v_mes));
end $$;

create or replace function public.mb_dt_session(p_code text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_dt text := mb_mes_voter(p_code, false);
  e public.mb_dt_equipos;
begin
  select * into e from mb_dt_equipos where dt_id = v_dt order by mes desc, dia desc limit 1;
  return jsonb_build_object('dt_id', v_dt, 'equipo', case when e.dt_id is null then null
    else jsonb_build_object('mes', e.mes, 'dia', e.dia, 'titulares', e.titulares, 'suplentes', e.suplentes, 'capitan', e.capitan) end);
end $$;

create or replace function public.mb_dt_guardar(p_code text, p_titulares text[], p_suplentes text[], p_capitan text)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  v_hoy date := mb_dt_hoy();
  v_mes text := mb_dt_ventana(v_hoy);
  v_dt text;
  v_todos text[] := p_titulares || p_suplentes;
  v_n int; v_gasto int; v_arq_t int; v_arq_s int;
begin
  if v_mes is null then raise exception 'Los cambios están cerrados. Se abren los últimos 3 días de cada mes'; end if;
  v_dt := mb_mes_voter(p_code, false);
  if coalesce(cardinality(p_titulares), 0) <> 7 or coalesce(cardinality(p_suplentes), 0) <> 3 then raise exception 'Tienen que ser 7 titulares y 3 suplentes'; end if;
  if (select count(distinct x) from unnest(v_todos) x) <> 10 then raise exception 'Hay un jugador repetido'; end if;
  perform mb_dt_estado();
  select count(*), sum(precio), count(*) filter (where arquero and player_id = any(p_titulares)), count(*) filter (where arquero and player_id = any(p_suplentes))
    into v_n, v_gasto, v_arq_t, v_arq_s from mb_dt_precios where mes = v_mes and player_id = any(v_todos);
  if v_n <> 10 then raise exception 'Hay un jugador que no es del plantel'; end if;
  if v_arq_t <> 1 then raise exception 'Tiene que haber un arquero titular'; end if;
  if v_arq_s > 1 then raise exception 'Puede haber un solo arquero suplente'; end if;
  if v_gasto > 85 then raise exception 'Te pasaste del presupuesto'; end if;
  if p_capitan is null or not p_capitan = any(p_titulares) then raise exception 'El capitán tiene que ser titular'; end if;
  if p_capitan = v_dt then raise exception 'No podés ser tu propio capitán'; end if;
  insert into mb_dt_equipos (mes, dt_id, dia, titulares, suplentes, capitan) values (v_mes, v_dt, v_hoy, p_titulares, p_suplentes, p_capitan)
  on conflict (mes, dt_id, dia) do update set titulares = excluded.titulares, suplentes = excluded.suplentes, capitan = excluded.capitan, updated_at = now();
  return v_mes;
end $$;

-- Los equipos de todos se ven recién cuando cierran los cambios del mes.
create or replace function public.mb_dt_equipos_mes()
returns table (r_mes text, r_dt_id text, r_dia date, r_titulares text[], r_suplentes text[], r_capitan text)
language sql stable security definer set search_path = public
as $$
  select mes, dt_id, dia, titulares, suplentes, capitan from mb_dt_equipos
  where mb_dt_hoy() > to_date(mes || '-03', 'YYYY-MM-DD') order by mes, dt_id, dia
$$;

revoke execute on function public.mb_dt_calcular(text) from public, anon, authenticated;
grant execute on function public.mb_notas_session(text, text), public.mb_notas_vote(text, text, jsonb), public.mb_dt_puntos(), public.mb_dt_estado(),
  public.mb_dt_session(text), public.mb_dt_guardar(text, text[], text[], text), public.mb_dt_equipos_mes() to anon, authenticated;
notify pgrst, 'reload schema';
