// =====================================================================
// Cartas especiales: Héroe del partido, IF / SIF / TIF y las que se votan
// una vez por mes. Ver supabase-cartas.sql.
//
// CAMBIAR UN DISEÑO: solo se toca "arte" en CARTAS, la lógica no.
//   fondo   imagen de 700 x 1000 px, va detrás de la foto. La silueta es la
//           de la imagen: lo que sea transparente no se ve.
//   frente  (opcional) mismo tamaño, con transparencia, va sobre la foto.
//   texto   color de la media, el nombre y los atributos.
//   placa   color del número dentro de la plaquita "+2" (la plaquita usa "texto").
//   foto    (opcional) [izquierda, arriba, ancho, alto] en % de la carta.
// =====================================================================
const CARTAS = {
  heroe:   { nombre: "Héroe del partido", corto: "Héroe", suma: 2, como: "Al votar el MVP, 8 jugadores o más marcan que la merece. Ser MVP solo no alcanza.",
             arte: { fondo: "assets/cartas/heroe.svg", texto: "#000", placa: "#fff" } },
  if:      { nombre: "IF", corto: "IF", suma: 1, como: "MVP en 2 partidos seguidos, más de 4 goles entre 2 partidos seguidos, 3 victorias seguidas o 4 victorias en los últimos 5 que jugó.",
             arte: { fondo: "assets/cartas/2027/if.png", frente: "assets/cartas/2027/if-frente.png", texto: "#f6f4ed", placa: "#17181b" } },
  sif:     { nombre: "SIF", corto: "SIF", suma: 2, como: "Tenía un IF y en el partido siguiente vuelve a cumplir una de esas condiciones.",
             arte: { fondo: "assets/cartas/2027/sif.png", frente: "assets/cartas/2027/sif-frente.png", texto: "#ffdb85", placa: "#141415" } },
  tif:     { nombre: "TIF", corto: "TIF", suma: 3, como: "Cumple por tercera vez seguida. Es el tope.",
             arte: { fondo: "assets/cartas/2027/tif.png", frente: "assets/cartas/2027/tif-frente.png", texto: "#ffda82", placa: "#062018" } },
  mes:     { nombre: "Jugador del mes", corto: "Jugador del mes", suma: 2, mensual: true, como: "El más votado del mes.",
             arte: { fondo: "assets/cartas/mes.svg", texto: "#fff", placa: "#1737d4", foto: [29, 10, 55, 48] } },
  muralla: { nombre: "Muralla del mes", corto: "Muralla", suma: 2, mensual: true, como: "El arquero o defensor más votado del mes.",
             arte: { fondo: "assets/cartas/muralla.svg", texto: "#fff", placa: "#17302c" } },
  capitan: { nombre: "Capitán del mes", corto: "Capitán", suma: 1, mensual: true, como: "El capitán de draft más votado del mes.",
             arte: { fondo: "assets/cartas/capitan.svg", frente: "assets/cartas/capitan-frente.svg", texto: "#06243a", placa: "#9ad8f7" } },
  baja:    { nombre: "En baja", corto: "En baja", suma: -1, mensual: true, como: "Voto secreto. Hace falta que coincida al menos la mitad de los que votaron, y no menos de 3.",
             arte: { fondo: "assets/cartas/baja.svg", frente: "assets/cartas/baja-frente.svg", texto: "#12181a", placa: "#b9c0c1" } }
};
const CARTAS_IF = ["if", "sif", "tif"];
const CARTAS_MES = ["mes", "muralla", "capitan", "baja"];

const cartas = {
  mes: [],              // ganadores mensuales: { mes, tipo, id, desde }
  win: null,            // votación mensual más reciente
  votaron: null,
  session: null,        // { code, voterId, played, votes }
  busy: false,
  msg: { text: "", tone: "" },
  demo: null            // modo prueba: { idJugador: tipo }
};

// ---------------------------------------------------------------------
// Reglas: todo sale de los partidos cargados, no se guarda nada aparte.
// ---------------------------------------------------------------------
function cartasMvp(match) {
  if (match.mvp) return match.mvp;
  if (motm.win?.match_id !== match.id || motmPhase() !== "closed" || !motm.results?.length) return "";
  const [a, b] = motm.results;
  return b && b.votes === a.votes ? "" : a.playerId;
}

// jugados: los partidos del jugador en la temporada, en orden, el último es el que se evalúa.
function cartasMotivos(jugados) {
  const n = jugados.length, x = jugados[n - 1], ant = jugados[n - 2], motivos = [];
  if (!ant) return motivos;
  if (x.mvp && ant.mvp) motivos.push("MVP en 2 partidos seguidos");
  if (x.goles && x.goles + ant.goles > 4) motivos.push(`${x.goles + ant.goles} goles en 2 partidos seguidos`);
  if (x.gano && ant.gano && jugados[n - 3]?.gano) motivos.push("3 victorias seguidas");
  else if (x.gano && n >= 5 && jugados.slice(-5).filter((j) => j.gano).length >= 4) motivos.push("4 victorias en 5 partidos");
  return motivos;
}

let cartasCache = null;
function cartasHistorial() {
  if (cartasCache) return cartasCache;
  const porJugador = {}, jugados = {};
  state.matches.map((m, i) => [m, i]).sort((a, b) => a[0].date.localeCompare(b[0].date) || a[1] - b[1]).forEach(([m]) => {
    const temporada = m.date.slice(0, 4), mvp = cartasMvp(m);
    const lado = m.scoreA > m.scoreB ? "A" : m.scoreB > m.scoreA ? "B" : "";
    [["A", m.teamA], ["B", m.teamB]].forEach(([t, ids]) => ids.forEach((id) => {
      if (isGuest(id)) return;
      const lista = (jugados[`${temporada}:${id}`] ||= []);
      const x = { gano: lado === t, mvp: mvp === id, goles: m.scorers.filter((s) => s === id).length, nivel: 0 };
      const nivelAnterior = lista.at(-1)?.nivel || 0;
      lista.push(x);
      const h = (porJugador[id] ||= { ganadas: [], ultimo: null });
      h.ultimo = m;
      if (motm.heroes.some((c) => c.matchId === m.id && c.id === id)) h.ganadas.push({ tipo: "heroe", fecha: m.date, matchId: m.id, motivos: ["La votaron 8 o más"] });
      const motivos = cartasMotivos(lista);
      if (motivos.length) {
        x.nivel = Math.min(3, nivelAnterior + 1);
        h.ganadas.push({ tipo: CARTAS_IF[x.nivel - 1], fecha: m.date, matchId: m.id, motivos });
      }
    }));
  });
  cartas.mes.forEach((c) => (porJugador[c.id] ||= { ganadas: [], ultimo: null }).ganadas.push({ tipo: c.tipo, mes: c.mes, fecha: cartasFechaLocal(c.desde), motivos: [cartasMesNombre(c.mes)] }));
  cartasCache = porJugador;
  setTimeout(() => { cartasCache = null; }, 0);   // vale para este dibujado y se recalcula en el próximo
  return porJugador;
}

function cartasFechaLocal(iso) { return localIsoDate(new Date(iso)); }

function cartasMesNombre(mes) {
  if (mes === "PRUEBA") return "Mes de prueba";
  const [y, m] = mes.split("-").map(Number);
  const n = monthLong[m - 1];
  return `${n[0].toUpperCase()}${n.slice(1)} de ${y}`;
}

// La carta mensual vale desde que cierra su votación hasta que cierra la del mes siguiente (día 6).
function cartasMesVigente(c) {
  if (c.mes === "PRUEBA") return true;
  const [y, m] = c.mes.split("-").map(Number);
  const fin = new Date(`${m + 2 > 12 ? y + 1 : y}-${String(((m + 1) % 12) + 1).padStart(2, "0")}-06T00:00:00-03:00`);
  return new Date() >= new Date(c.desde) && new Date() < fin;
}

// Carta que tiene puesta hoy. Una sola: gana la que más suma, y "En baja" solo aparece si no tiene ninguna buena.
function cartaActiva(id) {
  if (!id || isGuest(id)) return null;
  if (cartas.demo) return cartas.demo[id] ? { tipo: cartas.demo[id], motivos: ["Carta de ejemplo"] } : null;
  const h = cartasHistorial()[id] || { ganadas: [], ultimo: null };
  const vivas = [
    ...(MB_TEST && motm.heroes.some((c) => c.id === id) ? [{ tipo: "heroe", motivos: ["Votación de prueba"] }] : []),
    ...(h.ultimo?.date.startsWith(`${currentSeason}-`) ? h.ganadas.filter((c) => c.matchId === h.ultimo.id) : []),
    ...cartas.mes.filter((c) => c.id === id && cartasMesVigente(c)).map((c) => ({ tipo: c.tipo, mes: c.mes, motivos: [cartasMesNombre(c.mes)] }))
  ];
  return vivas.sort((a, b) => CARTAS[b.tipo].suma - CARTAS[a.tipo].suma)[0] || null;
}

function cartaSuma(id) {
  const c = cartaActiva(id);
  return c ? CARTAS[c.tipo].suma : 0;
}

function cartaTexto(suma) { return suma > 0 ? `+${suma}` : `−${Math.abs(suma)}`; }

// ---------------------------------------------------------------------
// Piezas que usa fifaCard (app.js)
// ---------------------------------------------------------------------
function cartaEstilo(tipo) {
  const a = CARTAS[tipo].arte, f = a.foto;
  return `--fg:${a.texto};--placa:${a.placa};${f ? `--fx:${f[0]}%;--fy:${f[1]}%;--fw:${f[2]}%;--fh:${f[3]}%;` : ""}`;
}
function cartaFondo(tipo) { return `<img class="fut-fondo" src="${CARTAS[tipo].arte.fondo}" alt="">`; }
function cartaFrente(tipo) {
  const c = CARTAS[tipo];
  return `${c.arte.frente ? `<img class="fut-frente" src="${c.arte.frente}" alt="">` : ""}<span class="fut-tipo">${c.corto}</span>`;
}

// ---------------------------------------------------------------------
// Datos de la votación mensual
// ---------------------------------------------------------------------
async function cartasLoad() {
  if (!supabaseClient) return;
  try {
    if (!MB_TEST) await voteRpc("mb_mes_abrir", {});
    const { data, error } = await supabaseClient.from("mb_mes").select("*").eq("is_test", MB_TEST).order("opens_at", { ascending: false }).limit(1);
    if (error) throw new Error(error.message);
    const win = data?.[0] || null;
    if (win?.mes !== cartas.win?.mes || win?.opens_at !== cartas.win?.opens_at) cartas.session = null;
    cartas.win = win;
    cartas.votaron = win ? await voteRpc("mb_mes_participation", { p_mes: win.mes }) : null;
    cartas.mes = (await voteRpc("mb_mes_results", { p_test: MB_TEST }) || []).map((r) => ({ mes: r.r_mes, tipo: r.r_tipo, id: r.r_player_id, desde: r.r_desde }));
  } catch (e) { console.error("Cartas del mes", e); }
  cartasCache = null;
  if (MB_TEST && typeof renderPrueba === "function") { await pruebaLoadCodes(); renderPrueba(); }
  cartasRefresh();
}

function cartasRefresh() {
  cartasCache = null;
  renderPlayers();
  renderCartas();
  renderMotm();
  if (typeof renderDraft === "function") { renderDraft(); renderPartido(); }
  updateAdminVisibility();
}

function cartasAbierta() { return Boolean(cartas.win) && new Date() < new Date(cartas.win.closes_at); }

function cartasCandidatos(tipo) {
  const w = cartas.win, yo = cartas.session?.voterId;
  let ids = tipo === "capitan" ? w.capitanes : w.jugadores;
  if (tipo === "muralla") ids = ids.filter((id) => { const p = byId(id); return p && (voteIsKeeper(p) || p.tags?.includes("Defensor")); });
  return ids.filter((id) => id !== yo).map(byId).filter(Boolean).sort((a, b) => a.nickname.localeCompare(b.nickname, "es"));
}

// ---------------------------------------------------------------------
// Pantalla: Plantel > Cartas especiales
// ---------------------------------------------------------------------
function cartasVotacionHtml() {
  const w = cartas.win;
  const msg = cartas.msg.text ? `<p class="vote-msg ${cartas.msg.tone}" role="status">${cartas.msg.text}</p>` : "";
  if (!w || !cartasAbierta()) {
    return `<p class="hint">Del 1 al 5 de cada mes se votan las cartas del mes anterior. Se abre sola y votan los que jugaron, con su código personal.</p>${msg}`;
  }
  const head = `<p class="hint">${cartasMesNombre(w.mes)}. Cierra el ${motmWhen(w.closes_at)}. ${cartas.votaron ? `Votaron ${cartas.votaron}.` : "Todavía no votó nadie."}</p>`;
  if (!cartas.session) {
    let saved = "";
    try { saved = sessionStorage.getItem(motmCodeKey) || ""; } catch {}
    return `${head}
      <form class="vote-code" id="mes-code-form">
        <label for="mes-code">Tu código personal</label>
        <div class="vote-code-row">
          <input id="mes-code" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="MB-XXXX-XXXX" value="${saved}" required>
          <button class="btn" type="submit"${cartas.busy ? " disabled" : ""}>${cartas.busy ? "Entrando…" : "Entrar"}</button>
        </div>
      </form>${msg}`;
  }
  const yo = `<div class="ballot-head"><p>Entraste como <strong>${byId(cartas.session.voterId)?.nickname || "jugador"}</strong>${cartas.session.played ? "." : ", pero no jugaste ese mes. Solo votan los que jugaron."}</p><button class="link-btn" type="button" id="mes-logout">Salir</button></div>`;
  if (!cartas.session.played) return head + yo;
  const campos = CARTAS_MES.map((tipo) => {
    const lista = cartasCandidatos(tipo), c = CARTAS[tipo];
    if (!lista.length) return "";
    return `
      <label class="mes-campo"><span class="mes-campo-nombre">${c.nombre} <b>${cartaTexto(c.suma)}</b></span><span class="muted">${tipo === "baja" ? "Es secreto. Si no querés bajar a nadie, dejalo en blanco." : c.como}</span>
        <select data-mes-voto="${tipo}"><option value="">En blanco</option>${lista.map((p) => `<option value="${p.id}"${cartas.session.votes[tipo] === p.id ? " selected" : ""}>${p.nickname}</option>`).join("")}</select>
      </label>`;
  }).join("");
  return `${head}${yo}
    <form id="mes-form"><div class="mes-campos">${campos}</div>${msg}
      <div class="form-actions"><button class="btn" type="submit"${cartas.busy ? " disabled" : ""}>${cartas.busy ? "Guardando…" : "Guardar mis votos"}</button></div>
    </form>`;
}

function renderCartas() {
  const el = $("especiales-content");
  if (!el || (el.contains(document.activeElement) && document.activeElement.matches("#mes-code, [data-mes-voto]"))) return;
  const activas = state.players.map((p) => ({ p, c: cartaActiva(p.id) })).filter((x) => x.c)
    .sort((a, b) => CARTAS[b.c.tipo].suma - CARTAS[a.c.tipo].suma || mediaCarta(b.p) - mediaCarta(a.p));
  const muestra = state.players.slice().sort((a, b) => rating(b) - rating(a)).filter((p) => p.photo);
  const arquero = state.players.find(voteIsKeeper);
  const tipos = Object.keys(CARTAS);
  el.innerHTML = `
    <section class="cartas-bloque">
      <h3>Con carta especial hoy</h3>
      ${activas.length ? `<div class="cards">${activas.map(({ p, c }) => `<div class="fut-slot">${fifaCard(p)}<p class="carta-motivo">${c.motivos.join(". ")}</p></div>`).join("")}</div>`
        : `<p class="muted">Ninguna por ahora. Las primeras salen con los partidos de ${currentSeason}.</p>`}
    </section>
    <section class="cartas-bloque">
      <h3>Votación del mes</h3>
      ${cartasVotacionHtml()}
    </section>
    <section class="cartas-bloque">
      <h3>Cómo se gana cada una</h3>
      <p class="hint">Las de partido duran hasta el próximo partido que juegue. Las del mes, hasta que se eligen las del mes siguiente. Si tiene dos, se usa la que más suma. Las que tuvo quedan guardadas en su ficha.</p>
      <div class="cards cartas-catalogo">${tipos.map((t, i) => {
        const c = CARTAS[t], p = t === "muralla" && arquero ? arquero : muestra[i % muestra.length];
        return `<div class="fut-slot">${p ? fifaCard(p, { interactive: false, carta: t }) : ""}<h4>${c.nombre} <span>${cartaTexto(c.suma)}</span></h4><p>${c.como}</p></div>`;
      }).join("")}</div>
    </section>
    ${MB_TEST ? cartasProbadorHtml() : ""}`;
}

// Ficha del jugador
function cartasColeccion(player) {
  const h = cartasHistorial()[player.id], ganadas = h?.ganadas || [], activa = cartaActiva(player.id);
  const porTipo = Object.keys(CARTAS).map((tipo) => ({ tipo, lista: ganadas.filter((c) => c.tipo === tipo) }));
  const tiene = porTipo.filter((x) => x.lista.length), falta = porTipo.filter((x) => !x.lista.length);
  return `
    <section class="coleccion">
      <h3>Sus cartas</h3>
      ${activa ? `<p class="coleccion-activa"><strong>Ahora: ${CARTAS[activa.tipo].nombre} ${cartaTexto(CARTAS[activa.tipo].suma)}.</strong> ${activa.motivos.join(". ")}. Su media base es ${rating(player)}.</p>` : ""}
      <div class="coleccion-lista">
        <figure>${fifaCard(player, { interactive: false, carta: "base" })}<figcaption><strong>Base</strong></figcaption></figure>
        ${tiene.map(({ tipo, lista }) => {
          const u = lista.at(-1);
          return `<figure>${fifaCard(player, { interactive: false, carta: tipo })}<figcaption><strong>${CARTAS[tipo].corto}${lista.length > 1 ? ` <span class="coleccion-n">×${lista.length}</span>` : ""}</strong><span>${u.mes ? cartasMesNombre(u.mes) : formatDate(u.fecha)}</span></figcaption></figure>`;
        }).join("")}
      </div>
      ${falta.length ? `<p class="muted">Le faltan: ${falta.map((x) => CARTAS[x.tipo].corto).join(", ")}.</p>` : ""}
      ${ganadas.length ? `<details class="coleccion-historia"><summary>Ver las ${ganadas.length} que tuvo</summary><ul>${ganadas.slice().sort((a, b) => b.fecha.localeCompare(a.fecha)).map((c) => `<li><span>${c.mes ? cartasMesNombre(c.mes) : formatDate(c.fecha)}</span><strong>${CARTAS[c.tipo].corto}</strong><span>${c.mes ? "Por votación" : c.motivos.join(". ")}</span></li>`).join("")}</ul></details>` : ""}
    </section>`;
}

// Inicio: cartas que dejó el último partido
function cartasUltimaFecha(match) {
  if (!match.date.startsWith(`${currentSeason}-`)) return "";
  const h = cartasHistorial();
  const lista = [...match.teamA, ...match.teamB].flatMap((id) => (h[id]?.ganadas || []).filter((c) => c.matchId === match.id).map((c) => ({ p: byId(id), c }))).filter((x) => x.p);
  if (!lista.length) return "";
  return `<a class="cartas-fecha" href="#especiales" data-view-link="especiales"><strong>Cartas de la fecha</strong><span>${lista.map(({ p, c }) => `${cardName(p)} (${CARTAS[c.tipo].corto})`).join(", ")}</span></a>`;
}

// ---------------------------------------------------------------------
// Modo prueba: probar un diseño sin publicarlo
// ---------------------------------------------------------------------
function cartasProbadorHtml() {
  const t = cartas.probando || "heroe", a = CARTAS[t].arte;
  return `
    <section class="cartas-bloque">
      <h3>Probar un diseño</h3>
      <p class="hint">Se ve solo en esta pantalla, hasta que la recargues. Las imágenes van en 700 x 1000 px, PNG o WebP con fondo transparente.</p>
      <div class="form-grid">
        <label>Carta<select id="probar-tipo">${Object.entries(CARTAS).map(([k, c]) => `<option value="${k}"${k === t ? " selected" : ""}>${c.nombre}</option>`).join("")}</select></label>
        <label>Fondo, detrás de la foto<input type="file" accept="image/*" data-probar="fondo"></label>
        <label>Frente, sobre la foto (opcional)<input type="file" accept="image/*" data-probar="frente"></label>
        <label>Color del texto<input type="color" data-probar="texto" value="${cartaHex(a.texto)}"></label>
        ${CARTAS_IF.includes(t) ? "" : `<label>Color del número en la plaquita<input type="color" data-probar="placa" value="${cartaHex(a.placa)}"></label>`}
      </div>
    </section>`;
}
function cartaHex(c) { return /^#\w{3}$/.test(c) ? `#${[...c.slice(1)].map((x) => x + x).join("")}` : c; }

document.addEventListener("change", (event) => {
  if (event.target.id === "probar-tipo") { cartas.probando = event.target.value; renderCartas(); return; }
  const k = event.target.dataset?.probar;
  if (!k) return;
  const arte = CARTAS[$("probar-tipo").value].arte;
  if (k === "texto" || k === "placa") arte[k] = event.target.value;
  else if (event.target.files[0]) {
    arte[k] = URL.createObjectURL(event.target.files[0]);
    if (k === "fondo") delete arte.frente;   // el frente viejo no corresponde al fondo nuevo
  }
  cartasRefresh();
});

// ---------------------------------------------------------------------
// Eventos de la votación mensual
// ---------------------------------------------------------------------
document.addEventListener("submit", async (event) => {
  if (event.target.id === "mes-code-form") {
    event.preventDefault();
    const code = $("mes-code").value.trim().toUpperCase();
    if (!code || !cartas.win || cartas.busy) return;
    document.activeElement?.blur();
    cartas.busy = true; cartas.msg = { text: "", tone: "" }; renderCartas();
    try {
      const d = await voteRpc("mb_mes_session", { p_code: code, p_mes: cartas.win.mes });
      cartas.session = { code, voterId: d.voter_id, played: d.played, votes: d.votes || {} };
      try { sessionStorage.setItem(motmCodeKey, code); } catch {}
    } catch (e) { cartas.msg = { text: /incorrecto/i.test(e.message) ? "Ese código no existe. Revisalo y probá de nuevo." : e.message, tone: "error" }; }
    cartas.busy = false; renderCartas();
  }
  if (event.target.id === "mes-form") {
    event.preventDefault();
    if (!cartas.session || cartas.busy) return;
    const votes = Object.fromEntries([...document.querySelectorAll("[data-mes-voto]")].map((s) => [s.dataset.mesVoto, s.value]).filter(([, v]) => v));
    document.activeElement?.blur();
    cartas.busy = true; cartas.session.votes = votes; cartas.msg = { text: "", tone: "" }; renderCartas();
    try {
      await voteRpc("mb_mes_vote", { p_code: cartas.session.code, p_mes: cartas.win.mes, p_votes: votes });
      cartas.msg = { text: "Votos guardados. Podés cambiarlos hasta que cierre.", tone: "ok" };
      cartas.votaron = await voteRpc("mb_mes_participation", { p_mes: cartas.win.mes });
    } catch (e) { cartas.msg = { text: e.message, tone: "error" }; }
    cartas.busy = false; renderCartas();
  }
});

document.addEventListener("click", (event) => {
  if (!event.target.closest("#mes-logout")) return;
  cartas.session = null; cartas.msg = { text: "", tone: "" };
  try { sessionStorage.removeItem(motmCodeKey); } catch {}
  renderCartas();
});

document.addEventListener("mb:auth", () => cartasLoad());
cartasRefresh();
renderHomeLast();
cartasLoad();
