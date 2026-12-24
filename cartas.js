// =====================================================================
// Cartas especiales: Héroe del partido, IF / SIF / TIF y las que se votan
// una vez por mes. Ver supabase-cartas.sql.
//
// CAMBIAR UN DISEÑO: solo se toca "arte" en CARTAS, la lógica no.
//   fondo   imagen de 700 x 1000 px, va detrás de la foto. La silueta es la
//           de la imagen: lo que sea transparente no se ve.
//   frente  (opcional) mismo tamaño, con transparencia, va sobre la foto.
//   texto   color de la media, el nombre y los atributos.
//   foto    (opcional) [izquierda, arriba, ancho, alto] en % de la carta.
// =====================================================================
const CARTAS = {
  if:      { nombre: "IF", corto: "IF", como: "Dos MVP seguidos, más de 4 goles en 2 partidos con al menos uno en el último, 3 triunfos seguidos o una victoria que completa 4 en 5.",
             arte: { fondo: "assets/cartas/2027/if.png", frente: "assets/cartas/2027/if-frente.png", texto: "#f6f4ed" } },
  sif:     { nombre: "SIF", corto: "SIF", como: "Después de ganar una IF, vuelve a cumplir una de esas condiciones en su siguiente partido.",
             arte: { fondo: "assets/cartas/2027/sif.png", frente: "assets/cartas/2027/sif-frente.png", texto: "#ffdb85" } },
  tif:     { nombre: "TIF", corto: "TIF", como: "Cumple por tercera vez seguida. Si sigue cumpliendo, gana otra TIF.",
             arte: { fondo: "assets/cartas/2027/tif.png", frente: "assets/cartas/2027/tif-frente.png", texto: "#ffda82" } },
  heroe:   { nombre: "Héroe del partido", corto: "Héroe", como: "Al votar el MVP, 8 jugadores o más marcan que la merece. Ser MVP solo no alcanza.",
             arte: { fondo: "assets/cartas/2027/heroe.png", texto: "#fff2e3" } },
  goleador:{ nombre: "Goleador nato", corto: "Goleador nato", como: "Un jugador de campo marca 6 goles o más en un partido.",
             arte: { fondo: "assets/cartas/2027/goleador.png", texto: "#161a23" } },
  racha:   { nombre: "En racha", corto: "En racha", como: "Los jugadores de campo suman al menos 4 goles en sus últimos 4 partidos. Los arqueros ganan al menos 4 de los últimos 5. Se entrega una vez por racha.",
             arte: { fondo: "assets/cartas/2027/racha.png", texto: "#fff1df" } },
  mes:     { nombre: "Jugador del mes", corto: "Jugador del mes", mensual: true, como: "El jugador de campo más votado del mes.",
             arte: { fondo: "assets/cartas/2027/mes.png", texto: "#ffdf92" } },
  capitan: { nombre: "Capitán del mes", corto: "Capitán del mes", mensual: true, como: "El capitán de draft más votado del mes.",
             arte: { fondo: "assets/cartas/2027/capitan.png", frente: "assets/cartas/2027/capitan-frente.png", texto: "#082341" } },
  baja:    { nombre: "En baja", corto: "En baja", mensual: true, como: "Resta 1 a la media base mientras esté activa. En la votación secreta tienen que coincidir al menos 3 y la mitad o más de quienes votaron.",
             arte: { fondo: "assets/cartas/2027/baja.png", texto: "#15202c" } }
};
const CARTAS_INICIO = "2027-01";
const CARTAS_IF = ["if", "sif", "tif"];
const CARTAS_MES = Object.keys(CARTAS).filter((tipo) => CARTAS[tipo].mensual);
const CARTAS_ARQ = new Set([...CARTAS_IF, "heroe", "racha", "capitan", "baja"]);

function cartaArquero(p) {
  return voteIsKeeper(p) || playerPositions(p)[0] === "goalkeeper" || p.position === "Arquero";
}

function cartaPermitida(p, tipo) {
  return !!p && Object.hasOwn(CARTAS, tipo) && (!cartaArquero(p) || CARTAS_ARQ.has(tipo));
}

function cartaMejora(media) {
  return Math.min(99, media + (media < 75 ? 3 : media < 84 ? 2 : 1));
}

// El catálogo simula la cadena IF → SIF → TIF desde la base, sin otorgar premios.
function cartaEjemplo(p, tipo) {
  if (!cartaPermitida(p, tipo)) return null;
  const base = Number(rating(p));
  let media = base;
  for (let i = 0; i <= Math.max(0, CARTAS_IF.indexOf(tipo)); i++) media = cartaMejora(media);
  if (tipo === "baja") media = base - 1;
  return { tipo, media, suma: media - base, motivos: ["Carta de ejemplo"] };
}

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
  function ficha(id) {
    return porJugador[id] ||= { ganadas: [], ultimo: null, mejor: Number(rating(byId(id))) };
  }
  const partidos = state.matches.slice().sort((a, b) => a.date.localeCompare(b.date));
  for (const m of partidos) {
    const temporada = m.date.slice(0, 4), mvp = cartasMvp(m);
    const lado = m.scoreA > m.scoreB ? "A" : m.scoreB > m.scoreA ? "B" : "";
    for (const [t, ids] of [["A", m.teamA], ["B", m.teamB]]) {
      for (const id of new Set(ids)) {
        const p = byId(id);
        if (!p || isGuest(id)) continue;
        const h = ficha(id);
        h.ultimo = m;
        const lista = (jugados[`${temporada}:${id}`] ||= []);
        const ant = lista.at(-1);
        const x = { gano: lado === t, mvp: mvp === id, goles: m.scorers.filter((s) => s === id).length, nivel: 0 };
        lista.push(x);
        function ganar(tipo, motivos) {
          if (cartaPermitida(p, tipo)) h.ganadas.push({ tipo, fecha: m.date, matchId: m.id, motivos });
        }
        const motivos = cartasMotivos(lista);
        if (motivos.length) {
          x.nivel = Math.min(3, (ant?.nivel || 0) + 1);
          ganar(CARTAS_IF[x.nivel - 1], motivos);
        }
        if (m.date >= CARTAS_INICIO) {
          const arq = cartaArquero(p), n = arq ? 5 : 4;
          const total = lista.slice(-n).reduce((s, j) => s + (arq ? Number(j.gano) : j.goles), 0);
          x.racha = lista.length >= n && total >= 4;
          if (x.racha && !ant?.racha) ganar("racha", [arq ? `${total} victorias en 5 partidos` : `${total} goles en 4 partidos`]);
          if (x.goles >= 6) ganar("goleador", [`${x.goles} goles en un partido`]);
        }
        if (motm.heroes.some((c) => c.matchId === m.id && c.id === id)) ganar("heroe", ["La votaron 8 o más"]);
      }
    }
  }
  for (const c of cartas.mes) {
    if (!CARTAS_MES.includes(c.tipo) || !cartaPermitida(byId(c.id), c.tipo)) continue;
    if (c.mes !== "PRUEBA" && (c.mes < CARTAS_INICIO || new Date(c.desde) > new Date())) continue;
    ficha(c.id).ganadas.push({ ...c, fecha: cartasFechaLocal(c.desde), motivos: [cartasMesNombre(c.mes)] });
  }

  // Al cerrar a medianoche, las mensuales preceden a los partidos del mismo día.
  // Cada premio se cuenta una sola vez, aunque ya haya vencido o se vuelva a dibujar.
  for (const h of Object.values(porJugador)) {
    const base = h.mejor, vistas = new Set();
    h.ganadas.sort((a, b) => a.fecha.localeCompare(b.fecha) || Number(!!b.mes) - Number(!!a.mes) ||
      (a.mes && b.mes ? CARTAS_MES.indexOf(a.tipo) - CARTAS_MES.indexOf(b.tipo) : 0));
    h.ganadas = h.ganadas.filter((c) => {
      const clave = `${c.mes || c.matchId}:${c.tipo}`;
      if (vistas.has(clave)) return false;
      vistas.add(clave);
      return true;
    });
    for (const c of h.ganadas) {
      // El álbum previo a 2027 conserva sus valores sin otorgar mejoras retroactivas.
      if (c.fecha < CARTAS_INICIO && c.mes !== "PRUEBA") {
        const extra = c.tipo === "heroe" ? 2 : CARTAS_IF.indexOf(c.tipo) + 1;
        c.media = Math.min(99, base + extra);
      } else if (c.tipo === "baja") {
        c.media = base - 1;
      } else {
        h.mejor = cartaMejora(h.mejor);
        c.media = h.mejor;
      }
      c.suma = c.media - base;
    }
  }
  cartasCache = porJugador;
  setTimeout(() => { cartasCache = null; }, 0);   // vale para este dibujado y se recalcula en el próximo
  return porJugador;
}

// El cierre mensual y los partidos usan la fecha de Argentina en cualquier dispositivo.
function cartasFechaLocal(iso) {
  return new Date(Date.parse(iso) - 3 * 3600000).toISOString().slice(0, 10);
}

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

// Entre las vigentes se muestra la positiva más reciente, incluso al llegar a 99.
function cartaActiva(id) {
  if (!id || isGuest(id)) return null;
  if (cartas.demo) return cartaEjemplo(byId(id), cartas.demo[id]);
  const h = cartasHistorial()[id];
  const vigentes = h?.ganadas.filter((c) => c.mes ? cartasMesVigente(c) :
    h.ultimo?.date.startsWith(`${currentSeason}-`) && c.matchId === h.ultimo.id) || [];
  const mejor = vigentes.findLast((c) => c.tipo !== "baja");
  if (mejor) return mejor;
  if (MB_TEST && motm.heroes.some((c) => c.id === id)) return cartaEjemplo(byId(id), "heroe");
  return vigentes.at(-1) || null;
}

// ---------------------------------------------------------------------
// Piezas que usa fifaCard (app.js)
// ---------------------------------------------------------------------
function cartaEstilo(tipo) {
  const a = CARTAS[tipo].arte, f = a.foto;
  return `--fg:${a.texto};${f ? `--fx:${f[0]}%;--fy:${f[1]}%;--fw:${f[2]}%;--fh:${f[3]}%;` : ""}`;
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
  const ids = tipo === "capitan" ? w.capitanes : w.jugadores;
  return ids.filter((id) => id !== yo).map(byId).filter((p) => cartaPermitida(p, tipo))
    .sort((a, b) => a.nickname.localeCompare(b.nickname, "es"));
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
      <label class="mes-campo"><span class="mes-campo-nombre">${c.nombre}</span><span class="muted">${tipo === "baja" ? "Es secreto. Si no querés bajar a nadie, dejalo en blanco." : c.como}</span>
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
    .sort((a, b) => b.c.media - a.c.media);
  const muestra = state.players.slice().sort((a, b) => rating(b) - rating(a)).filter((p) => p.photo);
  const campo = muestra.find((p) => !cartaArquero(p));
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
      <p class="hint">Desde 2027, cada carta positiva suma puntos sobre la mejor media que ya consiguió el jugador, hasta 99. Con menos de 75 suma <strong>+3</strong>, de 75 a 83 suma <strong>+2</strong> y desde 84 suma <strong>+1</strong>. Por ejemplo, de 70 pasa a 73 con IF, a 76 con SIF y a 78 con Héroe.</p>
      <p class="hint">Si gana varias cartas en una fecha, cada una suma. Las de partido duran hasta que vuelva a jugar y las mensuales hasta la siguiente elección. Se muestra la última positiva vigente o, si no hay ninguna, En baja. La mejor media queda en su ficha para la próxima mejora.</p>
      <p class="hint">Los arqueros pueden ganar IF, SIF, TIF, Héroe, En racha, Capitán del mes y En baja.</p>
      <div class="cards cartas-catalogo">${tipos.map((t, i) => {
        const c = CARTAS[t], candidato = CARTAS_IF.includes(t) ? muestra[0] : muestra[i % muestra.length];
        const p = cartaPermitida(candidato, t) ? candidato : campo;
        return `<div class="fut-slot">${p ? fifaCard(p, { interactive: false, carta: t }) : ""}<h4>${c.nombre}</h4><p>${c.como}</p></div>`;
      }).join("")}</div>
    </section>
    ${MB_TEST ? cartasProbadorHtml() : ""}`;
}

// Ficha del jugador
function cartasColeccion(player) {
  const h = cartasHistorial()[player.id], ganadas = h?.ganadas || [], activa = cartaActiva(player.id);
  const porTipo = Object.keys(CARTAS).filter((t) => cartaPermitida(player, t)).map((tipo) => ({ tipo, lista: ganadas.filter((c) => c.tipo === tipo) }));
  const tiene = porTipo.filter((x) => x.lista.length), falta = porTipo.filter((x) => !x.lista.length);
  return `
    <section class="coleccion">
      <h3>Sus cartas</h3>
      <p class="coleccion-activa">Media base <strong>${rating(player)}</strong> · Mejor media desde 2027 <strong>${h?.mejor ?? rating(player)}</strong></p>
      ${activa ? `<p class="coleccion-activa"><strong>${CARTAS[activa.tipo].nombre} · ${activa.media}</strong> · ${activa.motivos.join(". ")}</p>` : ""}
      <div class="coleccion-lista">
        <figure>${fifaCard(player, { interactive: false, carta: "base" })}<figcaption><strong>Base</strong></figcaption></figure>
        ${tiene.map(({ tipo, lista }) => {
          const u = lista.at(-1);
          return `<figure>${fifaCard(player, { interactive: false, carta: u })}<figcaption><strong>${CARTAS[tipo].corto}${lista.length > 1 ? ` <span class="coleccion-n">×${lista.length}</span>` : ""}</strong><span>${u.mes ? cartasMesNombre(u.mes) : formatDate(u.fecha)}</span></figcaption></figure>`;
        }).join("")}
      </div>
      ${falta.length ? `<p class="muted">Le faltan: ${falta.map((x) => CARTAS[x.tipo].corto).join(", ")}.</p>` : ""}
      ${ganadas.length ? `<details class="coleccion-historia"><summary>Historial de cartas (${ganadas.length})</summary><ul>${ganadas.slice().reverse().map((c) => `<li><span>${c.mes ? cartasMesNombre(c.mes) : formatDate(c.fecha)}</span><strong>${CARTAS[c.tipo].corto} · ${c.media}</strong><span>${c.mes ? "Por votación" : c.motivos.join(". ")}</span></li>`).join("")}</ul></details>` : ""}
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
      </div>
    </section>`;
}
function cartaHex(c) { return /^#\w{3}$/.test(c) ? `#${[...c.slice(1)].map((x) => x + x).join("")}` : c; }

document.addEventListener("change", (event) => {
  if (event.target.id === "probar-tipo") { cartas.probando = event.target.value; renderCartas(); return; }
  const k = event.target.dataset?.probar;
  if (!k) return;
  const arte = CARTAS[$("probar-tipo").value].arte;
  if (k === "texto") arte[k] = event.target.value;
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
