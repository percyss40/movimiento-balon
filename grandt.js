// =====================================================================
// Mini Gran DT y notas del partido. Ver supabase-grandt.sql.
// Cada uno arma un equipo por mes: 7 titulares y 3 suplentes.
// El titular que jugó suma el 100 %. Si no jugó, entra un suplente que sí
// jugó y suma el 75 %: el arquero suplente solo por el arquero, y los de
// campo en el orden en que están puestos.
// Los puntos de cada partido y los precios los calcula la base.
// =====================================================================
const DT_SUPLENTE = 0.75;
const dt = {
  loaded: false, error: "",
  estado: null,        // { hoy, abierta, mes, presupuesto, precios, proxima, cierra, armados }
  puntos: [],          // { matchId, fecha, id, nota, goles, res, mvp, valla, pts }
  equipos: [],         // { mes, dt, dia, t, s, c }
  session: null,       // { code, id, equipo }
  t: Array(7).fill(null), s: Array(3).fill(null), c: null,
  sel: null,           // lugar tocado: "t0".."t6", "s0".."s2"
  sucio: false, busy: false, msg: { text: "", tone: "" },
  verFecha: "", verDt: "", vista: "mes",
  demo: false
};

const dtMesNombre = (mes) => { const n = monthLong[Number(mes.slice(5)) - 1]; return `${n} de ${mes.slice(0, 4)}`; };
const dtNum = (n) => String(Math.round(n * 10) / 10).replace(".", ",");
const dtPrecio = (id) => dt.estado?.precios.find((p) => p.id === id);
const dtArq = (id) => Boolean(dtPrecio(id)?.arquero ?? voteIsKeeper({ id }));
const dtDiaMes = (iso) => { const [, m, d] = iso.split("-").map(Number); return `${d} de ${monthLong[m - 1]}`; };
const dtGasto = () => [...dt.t, ...dt.s].filter(Boolean).reduce((a, id) => a + (dtPrecio(id)?.precio || 0), 0);
function dtSetMsg(text, tone = "") { dt.msg = { text, tone }; }

// ---------------------------------------------------------------------
// Cálculo de una fecha
// ---------------------------------------------------------------------
// Para cada partido vale lo último guardado antes de ese día. Si no lo cambió este mes, sigue el del mes anterior.
function dtEquipoPara(id, fecha) {
  const mes = fecha.slice(0, 7), mios = dt.equipos.filter((e) => e.dt === id);
  return mios.filter((e) => e.mes === mes && e.dia < fecha).at(-1) || mios.filter((e) => e.mes < mes).at(-1) || null;
}

function dtCalcular(equipo, matchId) {
  const jugo = new Map(dt.puntos.filter((p) => p.matchId === matchId).map((p) => [p.id, p]));
  const libres = [...equipo.s];
  const filas = equipo.t.map((id, i) => {
    const p = jugo.get(id);
    if (p) return { id, lugar: `t${i}`, p, cap: id === equipo.c, pts: p.pts * (id === equipo.c ? 2 : 1) };
    const k = libres.findIndex((s) => s && jugo.has(s) && dtArq(s) === dtArq(id));
    if (k < 0) return { id, lugar: `t${i}`, falto: true, pts: 0 };
    const s = libres.splice(k, 1)[0], q = jugo.get(s);
    return { id: s, lugar: `t${i}`, p: q, por: id, pts: q.pts * DT_SUPLENTE };
  });
  return { filas, total: Math.round(filas.reduce((a, f) => a + f.pts, 0) * 10) / 10 };
}

function dtFechas() {
  const m = new Map(dt.puntos.map((p) => [p.matchId, p.fecha]));
  return [...m].map(([id, fecha]) => ({ id, fecha })).sort((a, b) => a.fecha.localeCompare(b.fecha));
}

function dtTabla(mes) {   // mes "" = toda la temporada
  const fechas = dtFechas().filter((f) => !mes || f.fecha.startsWith(mes));
  const ultima = fechas.at(-1);
  return [...new Set(dt.equipos.map((e) => e.dt))].map((id) => {
    let total = 0, ult = null, jugadas = 0;
    for (const f of fechas) {
      const e = dtEquipoPara(id, f.fecha);
      if (!e) continue;
      const x = dtCalcular(e, f.id).total;
      total += x; jugadas++;
      if (f === ultima) ult = x;
    }
    return { id, total: Math.round(total * 10) / 10, ult, jugadas };
  }).filter((r) => r.jugadas && byId(r.id)).sort((a, b) => b.total - a.total || byId(a.id).nickname.localeCompare(byId(b.id).nickname, "es"));
}

// ---------------------------------------------------------------------
// Datos
// ---------------------------------------------------------------------
async function dtLoad() {
  if (MB_TEST) { dtDemo(); return; }
  if (!supabaseClient) return;
  try {
    const [estado, puntos, equipos] = await Promise.all([voteRpc("mb_dt_estado", {}), voteRpc("mb_dt_puntos", {}), voteRpc("mb_dt_equipos_mes", {})]);
    dt.estado = estado;
    dt.puntos = (puntos || []).map((r) => ({ matchId: r.r_match_id, fecha: r.r_fecha, id: r.r_player_id, nota: Number(r.r_nota), goles: r.r_goles, res: r.r_resultado, mvp: r.r_mvp, valla: r.r_valla, pts: Number(r.r_puntos) }));
    dt.equipos = (equipos || []).map((r) => ({ mes: r.r_mes, dt: r.r_dt_id, dia: r.r_dia, t: r.r_titulares, s: r.r_suplentes, c: r.r_capitan }));
    dt.error = "";
  } catch (e) { console.error("Gran DT", e); dt.error = "No se pudo cargar el Gran DT. Probá recargar la página."; }
  dt.loaded = true;
  dtRender();
  renderMotm();
}

function dtUsar(equipo) {
  dt.t = equipo ? [...equipo.t] : Array(7).fill(null);
  dt.s = equipo ? [...equipo.s] : Array(3).fill(null);
  dt.c = equipo?.c || null;
  dt.sel = null; dt.sucio = false;
}

async function dtEntrar(code) {
  if (dt.demo) return;
  dt.busy = true; dtSetMsg(""); dtRenderEquipo();
  try {
    const d = await voteRpc("mb_dt_session", { p_code: code }), e = d.equipo;
    const equipo = e ? { mes: e.mes, dt: d.dt_id, dia: e.dia, t: e.titulares, s: e.suplentes, c: e.capitan } : null;
    dt.session = { code, id: d.dt_id, equipo };
    dtUsar(equipo);
    try { sessionStorage.setItem(motmCodeKey, code); } catch {}
  } catch (e) { dtSetMsg(/incorrecto/i.test(e.message) ? "Ese código no existe. Revisalo y probá de nuevo." : e.message, "error"); }
  dt.busy = false; dtRender();
}

function dtProblema() {
  const faltan = [...dt.t, ...dt.s].filter((x) => !x).length;
  if (!dt.t[0]) return "Falta el arquero titular";
  if (faltan) return `Te ${faltan === 1 ? "falta 1 jugador" : `faltan ${faltan} jugadores`}`;
  if (dtGasto() > dt.estado.presupuesto) return "Te pasaste del presupuesto";
  if (!dt.c) return "Elegí un capitán";
  return "";
}

async function dtGuardar() {
  if (dtProblema() || dt.busy) return;
  dt.busy = true; dt.sel = null; dtSetMsg(""); dtRenderEquipo();
  try {
    const hoy = dt.estado.hoy, mes = dt.estado.mes;
    if (!dt.demo) await voteRpc("mb_dt_guardar", { p_code: dt.session.code, p_titulares: dt.t, p_suplentes: dt.s, p_capitan: dt.c });
    dt.session.equipo = { mes, dt: dt.session.id, dia: hoy, t: [...dt.t], s: [...dt.s], c: dt.c };
    if (dt.demo) dt.equipos = [...dt.equipos.filter((e) => e.dt !== dt.session.id), dt.session.equipo];
    dt.sucio = false;
    dtSetMsg(`Equipo guardado para ${dtMesNombre(mes)}. Podés cambiarlo hasta el ${dtDiaMes(dt.estado.cierra)}.`, "ok");
  } catch (e) { dtSetMsg(e.message, "error"); }
  dt.busy = false; dtRender();
}

// ---------------------------------------------------------------------
// Armado
// ---------------------------------------------------------------------
const dtLugar = (k) => (k[0] === "t" ? dt.t : dt.s)[Number(k.slice(1))];
function dtPoner(k, id) { (k[0] === "t" ? dt.t : dt.s)[Number(k.slice(1))] = id; }
// t0 es el arco. En el banco puede ir cualquiera, pero un solo arquero.
function dtVa(k, id) { return !id || (k[0] === "s" || (k === "t0") === dtArq(id)); }

function dtSumar(id) {
  const libre = (l, desde = 0) => { const i = l.findIndex((x, n) => n >= desde && !x); return i; };
  let k = null;
  if (dtArq(id)) {
    if (!dt.t[0]) k = "t0";
    else if (dt.s.some((x) => x && dtArq(x))) return dtSetMsg("Ya tenés dos arqueros.", "error");
  } else if (libre(dt.t, 1) > 0) k = `t${libre(dt.t, 1)}`;
  if (!k) { const i = libre(dt.s); if (i < 0) return dtSetMsg("Ya tenés los 10. Sacá a uno para sumar a otro.", "error"); k = `s${i}`; }
  dtPoner(k, id); dtTocado();
}
function dtTocado() { if (dt.c && !dt.t.includes(dt.c)) dt.c = null; dt.sel = null; dt.sucio = true; dtSetMsg(""); }

function dtTocarLugar(k) {
  if (dt.sel === k) { dt.sel = null; return; }
  if (dt.sel) {
    const a = dtLugar(dt.sel), b = dtLugar(k);
    if (!dtVa(k, a) || !dtVa(dt.sel, b)) { dtSetMsg("Al arco solo va un arquero, y un arquero no juega en el campo.", "error"); dt.sel = null; return; }
    dtPoner(k, a); dtPoner(dt.sel, b); dtTocado(); return;
  }
  if (dtLugar(k)) { dt.sel = k; dtSetMsg(""); }
}

// ---------------------------------------------------------------------
// Pantallas
// ---------------------------------------------------------------------
const DT_POS = [[50, 87], [25, 67], [75, 67], [17, 42], [50, 44], [83, 42], [50, 15]];
function dtCancha(slot) {
  return `<div class="dt-cancha">${DT_POS.map(([x, y], i) => `<div class="dt-lugar" style="left:${x}%;top:${y}%">${slot(`t${i}`)}</div>`).join("")}</div>`;
}
function dtFicha(id, pie, { cap = false, cls = "", attrs = "" } = {}) {
  const p = byId(id);
  return `<div class="cancha-card dt-ficha ${cls}${cap ? " cap" : ""}" ${attrs}>${cap ? '<em aria-label="Capitán">C</em>' : ""}${p ? fifaCard(p, { interactive: false }) : ""}<span class="dt-pie">${pie}</span></div>`;
}

function dtCodigoHtml() {
  let saved = "";
  try { saved = sessionStorage.getItem(motmCodeKey) || ""; } catch {}
  return `<form class="vote-code" id="dt-code-form"><label for="dt-code">Tu código personal</label>
    <div class="vote-code-row"><input id="dt-code" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="MB-XXXX-XXXX" value="${saved}" required><button class="btn" type="submit"${dt.busy ? " disabled" : ""}>${dt.busy ? "Entrando…" : "Entrar"}</button></div>
    <p class="hint">Es el mismo código de la votación de medias.</p></form>`;
}

function dtReglasHtml() {
  return `<details class="dt-reglas"><summary>Cómo se juega</summary>
    <ul>
      <li>Elegís 7 titulares y 3 suplentes con ${dt.estado.presupuesto} de presupuesto. El equipo queda fijo todo el mes.</li>
      <li>Se cambia los últimos 3 días de cada mes y los primeros 3 del siguiente. Si hay partido uno de esos días, lo que cambies ese mismo día cuenta desde el partido siguiente. Si no lo tocás, sigue el que tenías.</li>
      <li>El titular que jugó suma el 100 %. Si no jugó, entra un suplente que sí jugó y suma el 75 %. El arquero suplente solo entra por el arquero, y los de campo entran en el orden del banco.</li>
      <li>El capitán suma doble. Podés elegirte a vos, pero no de capitán. Si el capitán falta, su suplente no suma doble.</li>
    </ul>
    <table class="mini-table dt-puntaje"><tbody>
      <tr><td>Nota del partido</td><td>el promedio</td></tr><tr><td>Cada gol</td><td>+2</td></tr><tr><td>Ganar / empatar</td><td>+3 / +1</td></tr><tr><td>MVP</td><td>+5</td></tr><tr><td>Arquero que recibe hasta 3 goles / de 4 a 6</td><td>+6 / +3</td></tr>
    </tbody></table>
    <p class="muted">La nota la ponen los que jugaron, junto con el MVP. Con menos de 3 notas cuenta un 6. Los precios cambian una vez por mes, hasta 2 para arriba o para abajo, según cuánto sumó cada uno.</p>
  </details>`;
}

function dtRenderEquipo() {
  const el = $("dt-equipo-content");
  if (!el || (el.contains(document.activeElement) && document.activeElement.id === "dt-code" && !dt.busy && !dt.session)) return;
  if (!dt.loaded) { el.innerHTML = `<p class="muted">Cargando…</p>`; return; }
  if (!dt.estado) { el.innerHTML = `<p class="vote-msg error">${dt.error}</p>`; return; }
  const e = dt.estado, msg = dt.msg.text ? `<p class="vote-msg ${dt.msg.tone}" role="status">${dt.msg.text}</p>` : "";
  const cuando = e.abierta ? `Equipo para ${dtMesNombre(e.mes)}. Podés cambiarlo hasta el ${dtDiaMes(e.cierra)} inclusive.`
    : `Los cambios están cerrados. Se abren el ${dtDiaMes(e.proxima)}.`;
  const armados = e.armados ? ` ${e.armados === 1 ? "Ya armó 1" : `Ya armaron ${e.armados}`}.` : "";
  const head = `<p class="hint">${cuando}${armados}</p>`;
  if (!dt.session) { el.innerHTML = `${head}${dtCodigoHtml()}${msg}${dtReglasHtml()}${dtPreciosHtml(false)}`; return; }

  const yo = byId(dt.session.id), edita = e.abierta, gasto = dtGasto(), queda = e.presupuesto - gasto, problema = dtProblema();
  const guardado = dt.session.equipo;
  const lugar = (k) => {
    const id = dtLugar(k), attrs = edita ? `data-dt-lugar="${k}" role="button" tabindex="0"` : "";
    if (!id) return `<div class="dt-vacio" ${attrs} aria-label="Lugar libre">${k === "t0" ? "Arquero" : k[0] === "s" ? `${Number(k[1]) + 1}º` : "Libre"}</div>`;
    return dtFicha(id, cardName(byId(id) || { nickname: "?" }), { cap: dt.c === id, cls: dt.sel === k ? "held" : "", attrs: `${attrs} aria-label="${byId(id)?.nickname}${dt.c === id ? ", capitán" : ""}"` });
  };
  const sel = dt.sel && dtLugar(dt.sel), selP = sel && byId(sel);
  const acciones = sel ? `<div class="dt-acciones"><p><strong>${selP.nickname}</strong>. Tocá otro lugar para cambiarlos.</p><div>
      ${dt.sel[0] === "t" ? (sel === dt.session.id ? `<span class="muted">No podés ser tu propio capitán</span>` : dt.c === sel ? "" : `<button class="btn small" type="button" data-dt="cap">Hacer capitán</button>`) : ""}
      <button class="btn small btn-line" type="button" data-dt="sacar">Sacar</button></div></div>`
    : edita ? `<p class="hint dt-ayuda">Tocá un jugador para hacerlo capitán, cambiarlo de lugar o sacarlo.</p>` : "";
  el.innerHTML = `
    <div class="ballot-head"><p>Sos <strong>${yo?.nickname || "jugador"}</strong>. ${guardado ? (guardado.mes === e.mes ? `Tenés equipo para ${dtMesNombre(e.mes)}.` : `Seguís con el equipo de ${dtMesNombre(guardado.mes)}.`) : "Todavía no armaste equipo."}</p>${dt.demo ? "" : `<button class="link-btn" type="button" data-dt="salir">Salir</button>`}</div>
    ${head}
    <div class="dt-armado">
      <div>
        ${edita ? `<div class="dt-plata${queda < 0 ? " pasado" : ""}"><p><span>${queda < 0 ? "Te pasaste por" : "Te quedan"}</span><b>${Math.abs(queda)} <small>de ${e.presupuesto}</small></b></p><i style="--w:${Math.min(100, gasto / e.presupuesto * 100)}%"></i></div>` : ""}
        ${edita || guardado ? "" : `<p class="hint">Mientras tanto podés mirar los precios.</p>`}
        ${!edita && !guardado ? "" : `${dtCancha(lugar)}
        <div class="dt-banco"><p>Suplentes, en orden de entrada</p><div>${[0, 1, 2].map((i) => lugar(`s${i}`)).join("")}</div></div>`}
        ${acciones}
        ${edita ? `<div class="ballot-bar dt-guardar">${msg}<button class="btn" type="button" data-dt="guardar"${problema || dt.busy || !dt.sucio ? " disabled" : ""}>${dt.busy ? "Guardando…" : !dt.sucio && guardado ? "Equipo guardado" : problema || "Guardar equipo"}</button></div>` : msg}
      </div>
      <div>${dtPreciosHtml(edita)}</div>
    </div>
    ${dtReglasHtml()}`;
}

function dtPreciosHtml(edita) {
  const mios = new Set([...dt.t, ...dt.s]);
  const lista = dt.estado.precios.map((x) => ({ ...x, p: byId(x.id) })).filter((x) => x.p)
    .sort((a, b) => b.arquero - a.arquero || b.precio - a.precio || rating(b.p) - rating(a.p) || a.p.nickname.localeCompare(b.p.nickname, "es"));
  const fila = (x) => {
    const cambio = x.antes ? x.precio - x.antes : 0, esta = mios.has(x.id);
    return `<li>${playerAvatar(x.p, "lg")}<div><button class="link-btn" type="button" data-open-player="${x.id}">${cardName(x.p)}</button><span class="muted">Media ${rating(x.p)}</span></div>
      <b class="dt-precio">${x.precio}${cambio ? `<small class="${cambio > 0 ? "up" : "down"}">${cambio > 0 ? "+" : "−"}${Math.abs(cambio)}</small>` : ""}</b>
      ${edita ? `<button class="btn small ${esta ? "dt-tuyo" : "btn-line"}" type="button" data-dt-jugador="${x.id}" aria-pressed="${esta}">${esta ? "Sacar" : "Sumar"}</button>` : ""}</li>`;
  };
  return `<section class="dt-lista${edita ? " edita" : ""}"><h3>${edita ? "Arqueros" : `Precios de ${dtMesNombre(dt.estado.mes)}`}</h3><ul>${lista.filter((x) => x.arquero).map(fila).join("")}</ul>
    <h3>${edita ? "Jugadores de campo" : "&nbsp;"}</h3><ul>${lista.filter((x) => !x.arquero).map(fila).join("")}</ul></section>`;
}

function dtRenderPuntos() {
  const el = $("dt-puntos-content");
  if (!el) return;
  if (!dt.loaded) { el.innerHTML = `<p class="muted">Cargando…</p>`; return; }
  const fechas = dtFechas(), ids = [...new Set(dt.equipos.map((e) => e.dt))].filter(byId).sort((a, b) => byId(a).nickname.localeCompare(byId(b).nickname, "es"));
  if (!fechas.length || !ids.length) { el.innerHTML = `<p class="hint">Los puntos salen cuando cierra la votación de cada partido, 48 horas después. Todavía no hay ninguna fecha con puntos.</p>`; return; }
  const f = fechas.find((x) => x.id === dt.verFecha) || fechas.at(-1);
  const quien = ids.includes(dt.verDt) ? dt.verDt : ids.includes(dt.session?.id) ? dt.session.id : ids[0];
  const tabla = ids.map((id) => { const e = dtEquipoPara(id, f.fecha); return e && { id, total: dtCalcular(e, f.id).total }; }).filter(Boolean).sort((a, b) => b.total - a.total);
  const equipo = dtEquipoPara(quien, f.fecha);
  const filtros = `<div class="dt-filtros"><label>Fecha<select id="dt-fecha">${fechas.slice().reverse().map((x) => `<option value="${x.id}"${x === f ? " selected" : ""}>${formatDate(x.fecha, true)}</option>`).join("")}</select></label>
    <label>Equipo de<select id="dt-quien">${ids.map((id) => `<option value="${id}"${id === quien ? " selected" : ""}>${byId(id).nickname}</option>`).join("")}</select></label></div>`;
  if (!equipo) { el.innerHTML = `${filtros}<p class="hint">${byId(quien).nickname} todavía no tenía equipo en esa fecha.</p>`; return; }
  const r = dtCalcular(equipo, f.id), puesto = tabla.findIndex((x) => x.total === r.total) + 1;
  const detalle = (x) => x.falto ? "No jugó y no hubo suplente" : [x.cap ? "Capitán, suma doble" : "", x.por ? `Entró por ${cardName(byId(x.por))}, suma 75 %` : ""].filter(Boolean).join("");
  const extra = (p) => (p.res + (p.mvp ? 5 : 0) + p.valla);
  el.innerHTML = `${filtros}
    <div class="dt-resumen"><div><p>${byId(quien).nickname}</p><p><strong>${puesto}º de ${tabla.length}</strong> en la fecha</p></div><b>${dtNum(r.total)}</b></div>
    <div class="dt-armado">
      <div>${dtCancha((k) => { const x = r.filas[Number(k[1])]; return dtFicha(x.id, x.falto ? "No jugó" : dtNum(x.pts), { cap: x.cap, cls: x.falto ? "falto" : x.por ? "entro" : "" }); })}</div>
      <div class="table-scroll"><table class="mini-table dt-mini dt-detalle"><thead><tr><th scope="col" class="standings-name">Jugador</th><th scope="col">Nota</th><th scope="col">Goles</th><th scope="col">Extra</th><th scope="col">Total</th></tr></thead>
        <tbody>${r.filas.map((x) => `<tr><td class="standings-name">${byId(x.id)?.nickname || "?"}${detalle(x) ? `<small>${detalle(x)}</small>` : ""}</td>${x.p ? `<td>${dtNum(x.p.nota)}</td><td>${x.p.goles || ""}</td><td>${extra(x.p) ? `+${extra(x.p)}` : ""}</td>` : "<td></td><td></td><td></td>"}<td class="pts">${dtNum(x.pts)}</td></tr>`).join("")}</tbody></table>
        <p class="muted">Extra: resultado, MVP y goles recibidos por el arquero. Cada gol suma 2. El total ya incluye el doble del capitán y el 75 % de los suplentes.</p></div>
    </div>`;
}

function dtRenderTabla() {
  const el = $("dt-tabla-content");
  if (!el) return;
  if (!dt.loaded) { el.innerHTML = `<p class="muted">Cargando…</p>`; return; }
  const fechas = dtFechas();
  if (!fechas.length || !dt.equipos.length) { el.innerHTML = `<p class="hint">La tabla arranca con la primera fecha que tenga puntos.</p>`; return; }
  const mes = fechas.at(-1).fecha.slice(0, 7), porMes = dt.vista === "mes", tabla = dtTabla(porMes ? mes : "");
  const mejor = tabla.filter((r) => r.ult != null).sort((a, b) => b.ult - a.ult)[0];
  const jug = {};
  dt.puntos.filter((p) => !porMes || p.fecha.startsWith(mes)).forEach((p) => { const j = (jug[p.id] ||= { id: p.id, pts: 0, n: 0 }); j.pts += p.pts; j.n++; });
  const tops = Object.values(jug).filter((j) => byId(j.id)).sort((a, b) => b.pts - a.pts).slice(0, 10);
  el.innerHTML = `
    <div class="dt-vistas" role="group" aria-label="Período"><button type="button" class="btn small ${porMes ? "" : "btn-line"}" data-dt-vista="mes" aria-pressed="${porMes}">${dtMesNombre(mes)}</button><button type="button" class="btn small ${porMes ? "btn-line" : ""}" data-dt-vista="temporada" aria-pressed="${!porMes}">Temporada</button></div>
    ${mejor ? `<p class="dt-mejor"><strong>Técnico de la última fecha: ${byId(mejor.id).nickname}</strong>, con ${dtNum(mejor.ult)} puntos.</p>` : ""}
    <div class="dt-armado">
      <table class="mini-table dt-mini"><thead><tr><th scope="col">#</th><th scope="col" class="standings-name">Técnico</th><th scope="col">Última</th><th scope="col">Total</th></tr></thead><tbody>
        ${tabla.map((r) => `<tr class="${r.id === dt.session?.id ? "dt-yo" : ""}"><td>${tabla.findIndex((x) => x.total === r.total) + 1}</td><td class="standings-name"><button class="link-btn with-avatar" type="button" data-dt-ver="${r.id}">${playerAvatar(byId(r.id))}<span>${byId(r.id).nickname}</span></button></td><td>${r.ult == null ? "" : dtNum(r.ult)}</td><td class="pts">${dtNum(r.total)}</td></tr>`).join("")}</tbody></table>
      <section><h3 class="dt-sub">Los que más puntos dieron</h3><table class="mini-table dt-mini"><thead><tr><th scope="col">#</th><th scope="col" class="standings-name">Jugador</th><th scope="col">Fechas</th><th scope="col">Puntos</th></tr></thead><tbody>
        ${tops.map((j, i) => `<tr><td>${i + 1}</td><td class="standings-name">${byId(j.id).nickname}</td><td>${j.n}</td><td class="pts">${dtNum(j.pts)}</td></tr>`).join("")}</tbody></table></section>
    </div>`;
}

function dtRender() { dtRenderEquipo(); dtRenderPuntos(); dtRenderTabla(); updateAdminVisibility(); }

// ---------------------------------------------------------------------
// Notas del partido (se muestran dentro de la votación del MVP)
// ---------------------------------------------------------------------
const notas = { clave: "", guardadas: {}, mias: {}, busy: false, msg: { text: "", tone: "" } };

async function notasCargar() {
  const s = motm.session, clave = `${motm.win.match_id}:${s.voterId}`;
  if (notas.clave === clave) return;
  Object.assign(notas, { clave, guardadas: {}, mias: {}, msg: { text: "", tone: "" } });
  try {
    const d = await voteRpc("mb_notas_session", { p_code: s.code, p_match_id: motm.win.match_id });
    if (notas.clave !== clave) return;
    notas.guardadas = d || {}; notas.mias = { ...notas.guardadas, ...notas.mias };
  } catch (e) { console.error("Notas", e); }
  renderMotm();
}

function notasHtml() {
  if (!motm.session?.played) return "";
  notasCargar();
  const grupo = (label, ids) => `<h4>${label}</h4>${motmOrder(ids).filter((p) => p.id !== motm.session.voterId).map((p) => `
    <div class="nota-fila" role="radiogroup" aria-label="Nota de ${p.nickname}">${playerAvatar(p, "lg")}<strong>${p.nickname}</strong>
      <div class="nota-nums">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `<button type="button" role="radio" aria-checked="${Number(notas.mias[p.id]) === n}" data-nota="${n}" data-nota-de="${p.id}">${n}</button>`).join("")}</div></div>`).join("")}`;
  const n = Object.keys(notas.mias).length, igual = JSON.stringify(Object.entries(notas.mias).sort()) === JSON.stringify(Object.entries(notas.guardadas).sort());
  return `<section class="notas"><h3>Poné las notas</h3><p class="hint">Del 1 al 10. El promedio de cada uno suma para el Gran DT. Al que no viste bien, dejalo sin nota.</p>
    ${grupo("Blanco", motm.win.team_a)}${grupo("Negro", motm.win.team_b)}
    <div class="notas-pie">${notas.msg.text ? `<p class="vote-msg ${notas.msg.tone}" role="status">${notas.msg.text}</p>` : ""}
      <button class="btn" type="button" id="notas-guardar"${igual || notas.busy ? " disabled" : ""}>${notas.busy ? "Guardando…" : igual ? (n ? "Notas guardadas" : "Poné alguna nota") : `Guardar ${n} ${n === 1 ? "nota" : "notas"}`}</button></div></section>`;
}

// Con la votación cerrada: el promedio de cada uno.
function notasCerradas(matchId) {
  const l = dt.puntos.filter((p) => p.matchId === matchId && byId(p.id)).sort((a, b) => b.nota - a.nota || b.pts - a.pts);
  return l.length ? `<section class="notas"><h3>Notas del partido</h3><ol class="motm-ranking">${l.map((p) => `<li><span>${byId(p.id).nickname}</span><b>${dtNum(p.nota)}</b></li>`).join("")}</ol></section>` : "";
}

// ---------------------------------------------------------------------
// Eventos
// ---------------------------------------------------------------------
document.addEventListener("click", async (event) => {
  const t = event.target, nota = t.closest("[data-nota]");
  if (nota) {
    const id = nota.dataset.notaDe, v = Number(nota.dataset.nota);
    if (Number(notas.mias[id]) === v) delete notas.mias[id]; else notas.mias[id] = v;
    notas.msg = { text: "", tone: "" };
    renderMotm();
    document.querySelector(`[data-nota-de="${id}"][data-nota="${v}"]`)?.focus({ preventScroll: true });
    return;
  }
  if (t.closest("#notas-guardar")) {
    if (notas.busy || !motm.session) return;
    notas.busy = true; renderMotm();
    try {
      await voteRpc("mb_notas_vote", { p_code: motm.session.code, p_match_id: motm.win.match_id, p_notas: notas.mias });
      notas.guardadas = { ...notas.mias };
      notas.msg = { text: "Notas guardadas. Podés cambiarlas hasta que cierre.", tone: "ok" };
    } catch (e) { notas.msg = { text: e.message, tone: "error" }; }
    notas.busy = false; renderMotm(); return;
  }
  const lugar = t.closest("[data-dt-lugar]");
  if (lugar) { dtTocarLugar(lugar.dataset.dtLugar); dtRenderEquipo(); return; }
  const j = t.closest("[data-dt-jugador]");
  if (j) {
    const id = j.dataset.dtJugador;
    if (dt.t.includes(id)) { dt.t[dt.t.indexOf(id)] = null; dtTocado(); }
    else if (dt.s.includes(id)) { dt.s[dt.s.indexOf(id)] = null; dtTocado(); }
    else dtSumar(id);
    dtRenderEquipo();
    document.querySelector(`[data-dt-jugador="${id}"]`)?.focus({ preventScroll: true });
    return;
  }
  const ver = t.closest("[data-dt-ver]");
  if (ver) { dt.verDt = ver.dataset.dtVer; dt.verFecha = ""; dtRenderPuntos(); showPanel("dt-puntos"); return; }
  const vista = t.closest("[data-dt-vista]");
  if (vista) { dt.vista = vista.dataset.dtVista; dtRenderTabla(); return; }
  const a = t.closest("[data-dt]")?.dataset.dt;
  if (a === "cap" && dt.sel) { dt.c = dtLugar(dt.sel); dtTocado(); }
  else if (a === "sacar" && dt.sel) { dtPoner(dt.sel, null); dtTocado(); }
  else if (a === "guardar") { await dtGuardar(); return; }
  else if (a === "salir") {
    dt.session = null; dtUsar(null); dtSetMsg("");
    try { sessionStorage.removeItem(motmCodeKey); } catch {}
  } else return;
  dtRenderEquipo();
});
document.addEventListener("keydown", (event) => {
  const l = event.target.closest?.("[data-dt-lugar]");
  if (!l || (event.key !== "Enter" && event.key !== " ")) return;
  event.preventDefault();
  const k = l.dataset.dtLugar;
  dtTocarLugar(k); dtRenderEquipo();
  document.querySelector(`[data-dt-lugar="${k}"]`)?.focus({ preventScroll: true });
});
document.addEventListener("submit", (event) => {
  if (event.target.id !== "dt-code-form") return;
  event.preventDefault();
  const code = $("dt-code").value.trim().toUpperCase();
  document.activeElement?.blur();
  if (code && !dt.busy) dtEntrar(code);
});
document.addEventListener("change", (event) => {
  if (event.target.id === "dt-fecha") { dt.verFecha = event.target.value; dtRenderPuntos(); }
  if (event.target.id === "dt-quien") { dt.verDt = event.target.value; dtRenderPuntos(); }
});

// ---------------------------------------------------------------------
// Modo prueba: todo queda en esta pantalla, no usa la base
// ---------------------------------------------------------------------
function dtDemoPrecio(p) { const m = rating(p); return m < 70 ? 4 : m < 75 ? 6 : m < 80 ? 8 : m < 85 ? 11 : m < 90 ? 14 : 17; }
function dtDemo() {
  dt.demo = true; dt.loaded = true;
  dt.estado = { hoy: "2026-12-30", abierta: true, mes: "2027-01", presupuesto: 85, cierra: "2027-01-03", proxima: null, armados: 0,
    precios: state.players.map((p) => ({ id: p.id, precio: dtDemoPrecio(p), arquero: voteIsKeeper(p) })) };
  dt.puntos = []; dt.equipos = [];
  const yo = state.players.find((p) => p.id === "player-zapana-daniel") || state.players[0];
  dt.session = { code: "", id: yo.id, equipo: null };
  dtUsar(null); dtSetMsg(""); dtRender();
}
function dtDemoEquipo(yo) {
  const mezcla = (l) => l.map((x) => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  const arq = dt.estado.precios.filter((x) => x.arquero), campo = dt.estado.precios.filter((x) => !x.arquero);
  for (let n = 0; ; n++) {
    // Después de muchos intentos se queda con los más baratos, entren o no.
    const a = mezcla(arq), c = (n < 2000 ? mezcla(campo) : campo.slice().sort((x, y) => x.precio - y.precio)).slice(0, 8), diez = [a[0], ...c, a[1]].filter(Boolean);
    if (n < 2000 && diez.reduce((s, x) => s + x.precio, 0) > dt.estado.presupuesto) continue;
    c.sort((x, y) => y.precio - x.precio);
    return { t: [a[0], ...c.slice(0, 6)].map((x) => x.id), s: [a[1], ...c.slice(6)].map((x) => x.id), c: c.find((x) => x.id !== yo).id };
  }
}
function dtDemoFechas() {
  const mio = dt.session.equipo;
  dt.equipos = state.players.slice(0, 14).filter((p) => p.id !== dt.session.id).map((p) => ({ mes: "2027-01", dt: p.id, dia: "2026-12-30", ...dtDemoEquipo(p.id) }));
  dt.equipos.push(mio || { mes: "2027-01", dt: dt.session.id, dia: "2026-12-30", ...dtDemoEquipo(dt.session.id) });
  dt.puntos = [];
  ["2027-01-10", "2027-01-17", "2027-01-24"].forEach((fecha, n) => {
    const ids = pruebaPlayers(14), arq = ids.filter(dtArq);
    if (n === 1 && arq.length > 1) ids.splice(ids.indexOf(arq[0]), 1);   // en la segunda falta un arquero
    const goles = ids.map((id) => (dtArq(id) ? 0 : Math.floor(Math.random() * Math.random() * 6)));
    const lado = (i) => (i < 7 ? "A" : "B"), suma = (l) => goles.reduce((s, g, i) => s + (lado(i) === l ? g : 0), 0), a = suma("A"), b = suma("B");
    const mvp = goles.indexOf(Math.max(...goles));
    ids.forEach((id, i) => {
      const mio = lado(i) === "A" ? a : b, otro = lado(i) === "A" ? b : a, res = mio === otro ? 1 : mio > otro ? 3 : 0;
      const nota = Math.round(Math.min(10, 5 + Math.random() * 2 + goles[i] * 0.6) * 10) / 10, valla = dtArq(id) ? (otro <= 3 ? 6 : otro <= 6 ? 3 : 0) : 0;
      dt.puntos.push({ matchId: `demo-${n}`, fecha, id, nota, goles: goles[i], res, mvp: i === mvp, valla, pts: Math.round((nota + goles[i] * 2 + res + (i === mvp ? 5 : 0) + valla) * 10) / 10 });
    });
  });
  dt.verFecha = ""; dt.verDt = dt.session.id;
  dtRender();
}

// Lo llama renderAll cuando cambian los jugadores o los partidos.
function dtRefrescar() {
  if (!dt.loaded) return;
  if (dt.demo) dt.estado.precios = state.players.map((p) => ({ id: p.id, precio: dtDemoPrecio(p), arquero: voteIsKeeper(p) }));
  dtRender();
}
document.addEventListener("mb:auth", () => dtRender());
dtLoad();
