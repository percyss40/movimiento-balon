// =====================================================================
// Draft de capitanes, en vivo
// El admin elige dos capitanes (o DT que no juegan) y los jugadores. Cada uno entra con
// su link privado y elige en orden 1-2-2-2-2-2-1. Todos ven cada
// elección al instante (Supabase Realtime, con respaldo cada 4 s).
// Capitán A = Blanco, capitán B = Negro. La moneda decide quién arranca.
// Ver supabase-mvp-draft.sql.
// =====================================================================

const draft = {
  row: null,           // fila de mb_drafts
  loaded: false,
  team: null,          // "A" o "B" si este navegador es un capitán
  token: null,
  selected: null,
  busy: false,
  msg: { text: "", tone: "" },
  creating: false,     // mostrando el formulario del admin
  links: null,         // { id, a, b } recién creados (solo el admin)
  live: false          // Realtime conectado
};

const draftTokenKey = (id) => `mb-draft-${id}`;
const draftOther = (t) => (t === "A" ? "B" : "A");
const draftTeamName = (t) => (t === "A" ? "Blanco" : "Negro");

function draftTurn(first, k) {
  return k === 0 || Math.floor((k - 1) / 2) % 2 === 1 ? first : draftOther(first);
}

// Quien elige puede ser un DT que no juega: se guarda como "dt:<jugador>" o "dt:<nombre>".
const draftIsDT = (id) => typeof id === "string" && id.startsWith("dt:");
const draftCapId = (row, t) => (t === "A" ? row.captain_a : row.captain_b);

function draftCaptain(id) {
  if (!draftIsDT(id)) return byId(id);
  return byId(id.slice(3)) || { nickname: id.slice(3) };
}
function draftCapName(id) { return escapeText(draftCaptain(id)?.nickname || ""); }
function draftDTLine(row, t) {
  const id = draftCapId(row, t);
  return draftIsDT(id) ? `<p class="draft-dt">DT: <strong>${draftCapName(id)}</strong></p>` : "";
}

// Un DT contra un capitán que juega: no hay moneda, arranca quien deja los equipos parejos.
function draftNoCoin(row) {
  return draftIsDT(row.captain_a) !== draftIsDT(row.captain_b) && row.pool.length % 2 === 1;
}

function draftTeams(row) {
  const a = [row.captain_a].filter((id) => !draftIsDT(id)), b = [row.captain_b].filter((id) => !draftIsDT(id));
  row.picks.forEach((id, k) => (draftTurn(row.first_team, k) === "A" ? a : b).push(id));
  return { A: a, B: b };
}

function draftCurrent(row) {
  if (!row || row.status !== "picking") return null;
  const k = row.picks.length;
  const team = draftTurn(row.first_team, k);
  let left = 0;
  for (let i = k; i < row.pool.length && draftTurn(row.first_team, i) === team; i++) left++;
  return { team, left, captain: team === "A" ? row.captain_a : row.captain_b };
}

// Por qué equipo elige esta pantalla. En modo prueba, el admin elige por el que tenga el turno.
function draftActing() {
  const cur = draftCurrent(draft.row);
  if (draft.team) return { team: draft.team, token: draft.token };
  const l = draft.links;
  if (MB_TEST && isAdmin() && cur && l?.id === draft.row.id) return { team: cur.team, token: cur.team === "A" ? l.a : l.b, both: true };
  return null;
}

// Si la respuesta no llega, no dejar la pantalla trabada.
function draftTimeout(promise) {
  return Promise.race([promise, new Promise((_, no) => setTimeout(() => no(new Error("La conexión tardó demasiado. Probá de nuevo.")), 8000))]);
}

// Terminado y confirmado por los dos capitanes.
function draftReady() {
  return draft.row?.status === "done" && ["A", "B"].every((t) => draft.row.confirmed?.includes(t));
}

// Con el link de capitán se ve solo lo del capitán, aunque sea el navegador del admin.
function draftAdmin() { return isAdmin() && (!draft.team || draft.adminView); }

function draftSetMsg(text, tone = "") { draft.msg = { text, tone }; }

function draftLinkFor(id, token) {
  return `${location.origin}${location.pathname}${MB_TEST ? "?prueba" : ""}#draft/${id}${token ? `/${token}` : ""}`;
}

// ---------- datos ----------
async function draftFetch(id) {
  if (!supabaseClient) return null;
  let q = supabaseClient.from("mb_drafts").select("*").eq("is_test", MB_TEST);
  q = id ? q.eq("id", id) : q.neq("status", "cancelled").order("created_at", { ascending: false }).limit(1);
  const { data, error } = await q;
  if (error) { console.error(error); return undefined; }
  return data?.[0] || null;
}

async function draftLoad(id) {
  const row = await draftFetch(id || draft.row?.id || draftRouteId);
  if (row === undefined) { draft.loaded = true; renderDraft(); return; }
  draftApply(row);
  draft.loaded = true;
  // Si el draft que se miraba se canceló, mostrar el más nuevo.
  if (row && row.status === "cancelled" && !id) {
    draftRouteId = null;
    draftApply(await draftFetch(null) || null);
  }
  await draftIdentify();
  renderDraft();
}

function draftApply(row) {
  const changed = row?.id !== draft.row?.id;
  if (changed) { cancha.local = { A: null, B: null }; cancha.held = null; draft.team = null; draft.token = null; draft.selected = null; }
  if (row && draft.row && row.id === draft.row.id && new Date(row.updated_at) < new Date(draft.row.updated_at)) return; // llegó una versión vieja
  if (row && !changed) draftAnnounce(draft.row, row);
  draft.row = row;
  if (draft.selected && (row?.picks.includes(draft.selected) || row?.status !== "picking")) draft.selected = null;
  if (!draft.selected) cancha.wish = null;
}

async function draftIdentify() {
  const row = draft.row;
  if (!row || draft.team) return;
  let token = null;
  // La pestaña manda: así se pueden abrir los dos capitanes en el mismo navegador.
  try { token = sessionStorage.getItem(draftTokenKey(row.id)) || (MB_TEST ? null : localStorage.getItem(draftTokenKey(row.id))); } catch {}
  if (!token) return;
  try {
    draft.team = await voteRpc("mb_draft_whoami", { p_id: row.id, p_token: token });
    draft.token = token;
  } catch {
    try { sessionStorage.removeItem(draftTokenKey(row.id)); localStorage.removeItem(draftTokenKey(row.id)); } catch {}
  }
}

// ---------- tiempo real ----------
let draftChannel = null;
function draftSubscribe() {
  if (!supabaseClient || draftChannel) return;
  draftChannel = supabaseClient
    .channel("mb-drafts")
    .on("postgres_changes", { event: "*", schema: "public", table: "mb_drafts" }, (payload) => {
      const row = payload.new;
      if (!row?.id || row.is_test !== MB_TEST) return;
      partidoApply(row);
      if (draft.row && row.id === draft.row.id) {
        draftApply(row);
        renderDraft();
      } else if (payload.eventType === "INSERT" && !(draft.team && draft.row?.status === "picking")) {
        draftRouteId = null;
        draftLoad(row.id);
      }
    })
    .subscribe((status) => {
      draft.live = status === "SUBSCRIBED";
      if (draft.live) { draftLoad(); partidoLoad(); } // por si algo cambió mientras se conectaba
    });
}

// Respaldo: si Realtime no está conectado, se consulta cada 4 segundos.
setInterval(() => {
  if (draft.live || document.hidden || !draft.row || draft.row.status !== "picking") return;
  draftLoad();
}, 4000);
document.addEventListener("visibilitychange", () => { if (!document.hidden && draft.row) draftLoad(); });

// ---------- links: #draft/<id>/<token> ----------
let draftRouteId = null;
function draftHandleHash() {
  const m = location.hash.match(/^#draft\/([0-9a-f-]{36})(?:\/([0-9a-f]{32}))?$/i);
  if (!m) return false;
  draftRouteId = m[1];
  if (m[2]) { try { sessionStorage.setItem(draftTokenKey(m[1]), m[2]); localStorage.setItem(draftTokenKey(m[1]), m[2]); } catch {} }
  history.replaceState(null, "", "#draft");
  showPanel("draft", { updateHash: false });
  draft.team = null;
  draftLoad(m[1]);
  return true;
}
window.addEventListener("hashchange", draftHandleHash);

// ---------- pantalla ----------
function draftMiniRow(id, isCaptain) {
  const p = byId(id);
  if (!p) return "";
  return `<li class="draft-pick${draftJustPicked(id) ? " just-picked" : ""}">${playerAvatar(p)}<span class="draft-pick-name">${p.nickname}${isCaptain ? " <small>(C)</small>" : ""}</span><span class="draft-pick-media">${mediaCarta(p)}</span></li>`;
}

function draftSequence(row) {
  const done = row.picks.length;
  const chips = row.pool.map((_, k) => {
    const t = draftTurn(row.first_team, k);
    const state_ = k < done ? "done" : k === done && row.status === "picking" ? "now" : "";
    const gap = k > 0 && draftTurn(row.first_team, k - 1) !== t ? " gap" : "";
    return `<span class="draft-chip draft-chip-${t === "A" ? "blanca" : "negra"} ${state_}${gap}" title="Elección ${k + 1}: ${draftTeamName(t)}"></span>`;
  }).join("");
  return `<div class="draft-sequence" aria-label="Orden de elección: ${done} de ${row.pool.length} hechas">${chips}</div>`;
}

function draftCoin(row) {
  const first = draftTeamName(row.first_team);
  const capt = draftCapName(draftCapId(row, row.first_team));
  if (draftNoCoin(row)) return `<p class="draft-coin-line">Arranca <strong>${first}</strong>${capt ? ` (${capt})` : ""}, para que queden parejos.</p>`;
  return `<p class="draft-coin-line"><span class="draft-coin draft-coin-${row.first_team === "A" ? "blanca" : "negra"}" aria-hidden="true"></span>La moneda eligió a <strong>${first}</strong>${capt ? ` (${capt})` : ""} para arrancar.</p>`;
}

function renderDraftCreate() {
  const sorted = state.players.slice().sort((a, b) => a.nickname.localeCompare(b.nickname, "es"));
  const cap = (k, team) => `
        <fieldset class="draft-cap">
          <legend>${team}</legend>
          <label>Quién elige<select id="draft-cap-${k}" required><option value="">Elegir…</option><option value="otro">Otra persona (no es del plantel)</option>${sorted.map((p) => `<option value="${p.id}">${p.nickname}</option>`).join("")}</select></label>
          <label class="hidden" id="draft-cap-${k}-otro">Nombre<input id="draft-cap-${k}-name" maxlength="24" autocomplete="off"></label>
          <label class="draft-cap-dt"><input type="checkbox" id="draft-cap-${k}-dt"> No juega, es solo DT</label>
        </fieldset>`;
  return `
    <form class="draft-create" id="draft-create-form">
      <h3>Armar draft</h3>
      <div class="draft-captains">
        ${cap("a", "Blanco")}${cap("b", "Negro")}
      </div>
      <div class="draw-toolbar">
        <p class="draw-counter" id="draft-count">0 jugadores para elegir</p>
        <button class="btn small" type="button" id="draft-paste-toggle">Pegar lista</button>
        <button class="btn btn-line small" type="button" id="draft-from-draw">Usar los marcados en Sorteo</button>
      </div>
      <div class="paste-box hidden" id="draft-paste-box">
        <label for="draft-paste-input">Pegá la lista de WhatsApp, un nombre por línea. Sirven los apodos y los números adelante. Si ponés (C) al lado de dos nombres, quedan como capitanes; con (DT), eligen pero no juegan. Si viene alguien de afuera, poné "Invitado".</label>
        <textarea id="draft-paste-input" rows="8" placeholder="1. Chino (C)&#10;2. Javi (C)&#10;3. Tomi&#10;4. Zapa"></textarea>
        <button class="btn small" type="button" id="draft-paste-apply">Marcar jugadores</button>
        <div id="draft-paste-result"></div>
      </div>
      <div class="check-grid" id="draft-pool">
        ${sorted.map((p) => `<label class="check-tile"><input type="checkbox" value="${p.id}"><span class="check-name">${p.nickname}</span><span class="check-meta">${mediaCarta(p)}</span></label>`).join("")}
        ${guestPlayers.map((p) => `<label class="check-tile"><input type="checkbox" value="${p.id}"><span class="check-name">${p.nickname}</span><span class="check-meta">no es del plantel</span></label>`).join("")}
      </div>
      <p class="hint">Para jugar 7 contra 7: si los dos capitanes juegan, marcá 12 jugadores; si hay un DT, 13; si los dos son DT, 14. Al crear el draft se cancela el que estuviera en curso.</p>
      <div id="draft-create-msg"></div>
      <div class="form-actions">
        <button class="btn" type="submit" id="draft-create-submit">Crear draft y tirar la moneda</button>
        ${draft.row ? `<button class="btn btn-line" type="button" id="draft-create-cancel">Volver</button>` : ""}
      </div>
    </form>`;
}

function renderDraftLinks() {
  if (!draftAdmin() || !draft.row || draft.row.status === "cancelled") return "";
  if (draft.links?.id !== draft.row.id) {
    try { draft.links = JSON.parse(localStorage.getItem(`mb-draft-links-${draft.row.id}`) || "null"); } catch { draft.links = null; }
  }
  const l = draft.links;
  if (!l || l.id !== draft.row.id) return "";
  const row = draft.row;
  const item = (label, url) => `<li><span>${label}</span><code>${url}</code><button class="link-btn" type="button" data-draft-copy="${url}">Copiar</button>${MB_TEST ? `<a class="link-btn" href="${url}" target="_blank" rel="noopener">Abrir</a>` : ""}</li>`;
  return `
    <div class="admin-panel draft-links">
      <p><strong>Links de los capitanes.</strong> Mandá cada uno por privado: con ese link se elige por ese equipo.</p>
      <ul class="vote-codes">
        ${item(`Blanco: ${draftCapName(row.captain_a)}${draftIsDT(row.captain_a) ? " (DT)" : ""}`, draftLinkFor(l.id, l.a))}
        ${item(`Negro: ${draftCapName(row.captain_b)}${draftIsDT(row.captain_b) ? " (DT)" : ""}`, draftLinkFor(l.id, l.b))}
        ${item("Para mirar", draftLinkFor(l.id))}
      </ul>
    </div>`;
}

function renderDraft() {
  const el = $("draft-content");
  if (!el) return;
  // Redibujar en medio de un arrastre lo cortaría: queda para cuando se suelta.
  if (cancha.drag) { cancha.pendingRender = true; return; }
  if (MB_TEST && typeof renderPrueba === "function") renderPrueba();
  const row = draft.row;
  const msg = draft.msg.text ? `<p class="vote-msg ${draft.msg.tone}" role="status">${draft.msg.text}</p>` : "";
  if (!draft.loaded) { el.innerHTML = `<p class="muted">Cargando…</p>`; return; }

  if (isAdmin() && (draft.creating || !row)) {
    // Si ya está abierto no se rehace: al volver de WhatsApp se perdería lo marcado.
    if (!$("draft-create-form")) { el.innerHTML = renderDraftCreate(); draftUpdateCount(); }
    $("draft-create-msg").innerHTML = msg;
    $("draft-create-submit").disabled = draft.busy;
    $("draft-create-submit").textContent = draft.busy ? "Creando…" : "Crear draft y tirar la moneda";
    return;
  }
  if (!row) {
    el.innerHTML = `<p class="hint">No hay ningún draft en curso. Cuando el admin arme uno, se ve acá en vivo.</p>${msg}`;
    return;
  }

  const teams = draftTeams(row);
  const cur = draftCurrent(row);
  const acting = draftActing();
  const mine = Boolean(acting && cur && cur.team === acting.team);
  const capName = (t) => draftCapName(draftCapId(row, t));

  let status;
  if (row.status === "done") status = canchaDoneStatus();
  else if (row.status === "cancelled") status = `<h3 class="draft-status-big">Draft cancelado</h3>`;
  else if (mine) status = `<h3 class="draft-status-big">${acting.both ? `Elegí por ${draftTeamName(cur.team)}` : "Te toca elegir"}</h3><p class="draft-status-sub">${cur.left === 2 ? "Elegí 2 jugadores." : cur.left === 1 && row.picks.length > 0 && draftTurn(row.first_team, row.picks.length - 1) === cur.team ? "Te queda 1." : "Elegí 1 jugador."}</p>`;
  else status = `<h3 class="draft-status-big">Le toca a ${draftTeamName(cur.team)}</h3><p class="draft-status-sub">Elige ${capName(cur.team)}${cur.left === 2 ? ", 2 jugadores" : ""}.</p>`;

  const role = draft.team
    ? `<p class="draft-role">Sos el ${draftIsDT(draftCapId(row, draft.team)) ? "DT" : "capitán"} de <strong>${draftTeamName(draft.team)}</strong>${capName(draft.team) ? ` (${capName(draft.team)})` : ""}.</p>`
    : acting?.both ? `<p class="draft-role">En modo prueba elegís por los dos equipos: tocá una carta y confirmá abajo.</p>`
    : `<p class="draft-role muted">Estás mirando. ${draft.live ? "Se actualiza en vivo." : "Se actualiza cada pocos segundos."}</p>`;

  const team = (t) => {
    const ids = teams[t];
    const cap = draftCapId(row, t);
    const media = ids.length ? avg(ids.map(byId).filter(Boolean).map(mediaCarta)) : 0;
    return `
      <section class="pechera pechera-${t === "A" ? "blanca" : "negra"} draft-team${cur?.team === t ? " on-turn" : ""}">
        <div class="pechera-head"><span class="pechera-name">${draftTeamName(t)}</span><span class="draft-team-media" title="Media del equipo">${media}</span></div>
        ${draftDTLine(row, t)}
        <ol class="draft-picks">${ids.map((id) => draftMiniRow(id, id === cap)).join("")}</ol>
      </section>`;
  };

  const available = row.pool.filter((id) => !row.picks.includes(id)).map(byId).filter(Boolean)
    .sort((a, b) => mediaCarta(b) - mediaCarta(a) || a.nickname.localeCompare(b.nickname, "es"));
  const pool = row.status === "picking" ? `
    <h3 class="draft-subtitle">Disponibles <span class="muted">(${available.length})</span></h3>
    <div class="motm-cards draft-pool${canchaOn() ? " draggable" : ""}"${mine ? ' role="radiogroup" aria-label="Jugadores disponibles"' : ""}>
      ${available.map((p) => `
        <div class="motm-slot${draft.selected === p.id ? " selected" : ""}${mine ? " pickable" : ""}"${mine ? ` role="radio" tabindex="0" aria-checked="${draft.selected === p.id}" data-draft-pick="${p.id}" aria-label="${p.nickname}, media ${mediaCarta(p)}"` : ""}>
          ${fifaCard(p, { interactive: false })}
        </div>`).join("")}
    </div>` : "";

  const chosen = byId(draft.selected);
  const captainBar = acting && row.status === "picking" ? `
    <div class="ballot-bar">
      ${msg}
      ${mine ? "" : `<p class="draft-wait">Esperá: le toca a ${draftTeamName(cur.team)}.</p>`}
      ${mine ? `<button class="btn" type="button" id="draft-confirm"${chosen && !draft.busy ? "" : " disabled"}>${draft.busy ? "Guardando…" : chosen ? `Elegir a ${chosen.nickname}` : "Tocá una carta"}</button>` : ""}
    </div>` : row.status === "done" ? canchaConfirmBar(msg) : msg;

  const admin = isAdmin() && !draftAdmin() ? `<p class="hint"><button class="link-btn" type="button" id="draft-admin-view">Mostrar los controles de admin</button></p>` : isAdmin() ? `
    <div class="admin-panel">
      <div class="admin-actions">
        ${draftReady() && !["confirmed", "played"].includes(row.match_status) ? `<button class="btn" type="button" data-partido="ask" data-id="${row.id}">Confirmar partido</button>` : ""}
        ${row.match_status === "confirmed" ? `<button class="btn btn-line" type="button" data-partido="result" data-id="${row.id}">Después del partido: cargar el resultado</button>` : ""}
        ${row.status === "picking" ? `<button class="btn btn-line" type="button" id="draft-cancel">Cancelar draft</button>` : ""}
        <button class="btn btn-line" type="button" id="draft-new">Armar otro draft</button>
      </div>
    </div>` : "";

  el.innerHTML = `
    ${renderDraftLinks()}
    <div class="draft-board">
      <header class="draft-status">${status}${role}${draftCoin(row)}</header>
      ${draftSequence(row)}
      ${renderDraftImages()}
      ${canchaArming() ? "" : canchaToggle()}
      ${canchaOn() ? renderCancha() : `<div class="pecheras draft-teams">${team("A")}${team("B")}</div>`}
      ${pool}
      ${captainBar}
    </div>
    ${admin}`;
  draftUpdateTitle(Boolean(mine && draft.team));
  monedaCheck(row);
}

// Lo elegido en el formulario para un equipo ("a" o "b"), ya con "dt:" si no juega.
function draftCapRead(k) {
  const v = $(`draft-cap-${k}`)?.value || "";
  if (v === "otro") { const name = $(`draft-cap-${k}-name`).value.trim().replace(/\s+/g, " "); return name ? `dt:${name}` : ""; }
  return v && $(`draft-cap-${k}-dt`).checked ? `dt:${v}` : v;
}

function draftCapSet(k, id = "") {
  const dt = draftIsDT(id), who = dt ? id.slice(3) : id, known = Boolean(byId(who));
  $(`draft-cap-${k}`).value = !who ? "" : known ? who : "otro";
  $(`draft-cap-${k}-name`).value = who && !known ? who : "";
  $(`draft-cap-${k}-dt`).checked = dt;
}

function draftUpdateCount() {
  if (!$("draft-create-form")) return;
  ["a", "b"].forEach((k) => {
    const other = $(`draft-cap-${k}`).value === "otro", box = $(`draft-cap-${k}-dt`);
    $(`draft-cap-${k}-otro`).classList.toggle("hidden", !other);
    if (other) box.checked = true;
    else if (box.disabled) box.checked = false; // venía de "Otra persona"
    box.disabled = other;
  });
  const chosen = [draftCapRead("a"), draftCapRead("b")];
  const [capA, capB] = chosen.map((id) => (draftIsDT(id) ? id.slice(3) : id));
  document.querySelectorAll("#draft-pool input").forEach((i) => {
    const isCap = i.value === capA || i.value === capB;
    if (isCap) i.checked = false;
    i.disabled = isCap;
    i.closest(".check-tile")?.classList.toggle("is-captain", isCap);
  });
  const n = document.querySelectorAll("#draft-pool input:checked").length;
  const el = $("draft-count");
  const caps = chosen.filter(Boolean).length, play = chosen.filter((id) => id && !draftIsDT(id)).length;
  if (el) el.textContent = `${n} ${n === 1 ? "jugador" : "jugadores"}${play ? ` + ${play} ${play === 1 ? "capitán" : "capitanes"} = ${n + play}` : ""} en la cancha${caps < 2 && n ? ". Falta decir quién elige" : ""}`;
}

// ---------- acciones ----------
async function draftCreate(capA, capB, pool) {
  const res = await voteRpc(MB_TEST ? "mb_test_draft_create" : "mb_draft_create", { p_captain_a: capA, p_captain_b: capB, p_pool: pool });
  draft.links = { id: res.id, a: res.token_a, b: res.token_b };
  try { localStorage.setItem(`mb-draft-links-${res.id}`, JSON.stringify(draft.links)); } catch {}
  draft.creating = false;
  draftRouteId = res.id;
  await draftLoad(res.id);
}

async function draftDoPick(id) {
  const who = draftActing();
  if (!id || draft.busy || !who) return false;
  let ok = false;
  draft.busy = true; draftSetMsg(""); renderDraft();
  try {
    const row = await draftTimeout(voteRpc("mb_draft_pick", { p_id: draft.row.id, p_token: who.token, p_player_id: id }));
    if (draft.selected === id) draft.selected = null;
    draftApply(row);
    ok = true;
  } catch (e) { draftSetMsg(e.message, "error"); await draftLoad(); }
  draft.busy = false; renderDraft();
  return ok;
}

function draftPickCard(id) {
  const cur = draftCurrent(draft.row);
  if (!cur || draftActing()?.team !== cur.team) return;
  draft.selected = id;
  cancha.held = null;
  cancha.wish = null;
  draftSetMsg("");
  renderDraft();
  document.querySelector(`[data-draft-pick="${id}"]`)?.focus();
}

document.addEventListener("change", (event) => {
  if (event.target.closest("#draft-create-form")) draftUpdateCount();
  const other = event.target.id?.match(/^draft-cap-([ab])$/);
  if (other && event.target.value === "otro") $(`draft-cap-${other[1]}-name`).focus();
});

document.addEventListener("submit", async (event) => {
  if (event.target.id !== "draft-create-form") return;
  event.preventDefault();
  if (!requireAdmin()) return;
  const capA = draftCapRead("a"), capB = draftCapRead("b"), who = (id) => id.replace(/^dt:/, "").toLowerCase();
  const pool = [...document.querySelectorAll("#draft-pool input:checked")].map((i) => i.value);
  if (!capA || !capB || who(capA) === who(capB)) { draftSetMsg(["a", "b"].some((k) => $(`draft-cap-${k}`).value === "otro" && !draftCapRead(k)) ? "Falta el nombre del DT." : "Elegí dos personas distintas para armar los equipos.", "error"); renderDraft(); return; }
  if (pool.length < 2) { draftSetMsg("Marcá al menos 2 jugadores para elegir.", "error"); renderDraft(); return; }
  draft.busy = true; draftSetMsg(""); renderDraft();
  try {
    await draftCreate(capA, capB, pool);
  } catch (e) { draftSetMsg(e.message, "error"); }
  draft.busy = false;
  renderDraft();
});

document.addEventListener("click", async (event) => {
  const t = event.target;
  const pick = t.closest("[data-draft-pick]");
  if (pick) { draftPickCard(pick.dataset.draftPick); return; }
  const copy = t.closest("[data-draft-copy]");
  if (copy) {
    try { await navigator.clipboard.writeText(copy.dataset.draftCopy); copy.textContent = "Copiado"; }
    catch { copy.textContent = "Copialo a mano"; }
    return;
  }
  if (t.closest("#draft-confirm")) {
    const id = draft.selected, wish = cancha.wish;
    cancha.wish = null;
    if (await draftDoPick(id) && wish) canchaPlace(wish.t, id, wish.slot);
    return;
  }
  if (t.closest("#draft-cancel")) {
    if (!requireAdmin() || !confirm("¿Cancelar este draft?")) return;
    try { await voteRpc("mb_draft_cancel", { p_id: draft.row.id }); draftRouteId = null; draft.row = null; await draftLoad(); }
    catch (e) { draftSetMsg(e.message, "error"); renderDraft(); }
    return;
  }
  if (t.closest("#draft-admin-view")) { draft.adminView = true; renderDraft(); return; }
  if (t.closest("#draft-new")) { draft.creating = true; draftSetMsg(""); renderDraft(); return; }
  if (t.closest("#draft-create-cancel")) { draft.creating = false; draftSetMsg(""); renderDraft(); return; }
  if (t.closest("#draft-from-draw")) {
    const marked = new Set([...document.querySelectorAll("#confirmed-list input:checked")].map((i) => i.value));
    if (!marked.size) { draftSetMsg("No hay jugadores marcados en Sorteo.", "error"); renderDraft(); return; }
    document.querySelectorAll("#draft-pool input").forEach((i) => { if (!i.disabled) i.checked = marked.has(i.value); });
    draftUpdateCount(); return;
  }
});

document.addEventListener("keydown", (event) => {
  const pick = event.target.closest?.("[data-draft-pick]");
  if (!pick) return;
  if (event.key === "Enter" || event.key === " ") { event.preventDefault(); draftPickCard(pick.dataset.draftPick); }
});

document.addEventListener("mb:auth", () => renderDraft());

// ---------- arranque ----------
if (!draftHandleHash()) draftLoad();
partidoLoad();
draftSubscribe();
