// =====================================================================
// Vista "Cancha" del draft: fútbol 7, los dos equipos enfrentados.
// Cada capitán elige su formación y arrastra las cartas a su lugar.
// Se guarda y se ve en vivo. Ver supabase-cancha.sql.
// Se carga antes que draft.js, que la usa al dibujar.
// =====================================================================
const canchaFormations = ["3-2-1", "2-2-2", "1-2-3", "3-1-2", "2-3-1", "2-1-3"];

const cancha = {
  view: (() => { try { return localStorage.getItem("mb-draft-view") === "cancha" ? "cancha" : "lista"; } catch { return "lista"; } })(),
  local: { A: null, B: null },  // cambios todavía no confirmados por el servidor
  sent: { A: 0, B: 0 },
  wish: null,                   // { t, slot } donde se soltó una carta todavía sin elegir
  held: null,                   // jugador tocado, esperando que se toque un lugar
  drag: null,
  pendingRender: false
};

// Posición de cada lugar: d = distancia al arco propio, l = de lado a lado (0 a 1).
function canchaSlots(formation) {
  const lines = formation.split("-").map(Number);
  const across = { 1: [0.5], 2: [0.29, 0.71], 3: [0.17, 0.5, 0.83] };
  const slots = [{ d: 0.12, l: 0.5, role: "Arquero" }];
  lines.forEach((n, i) => across[n].forEach((l) => slots.push({ d: [0.38, 0.63, 0.87][i], l, role: ["Defensor", "Mediocampista", "Delantero"][i] })));
  return slots;
}

function canchaLineup(t) {
  const row = draft.row, raw = cancha.local[t] || row.lineups?.[t] || {};
  const team = draftTeams(row)[t];
  return {
    f: canchaFormations.includes(raw.f) ? raw.f : canchaFormations[0],
    s: Array.from({ length: 7 }, (_, i) => (team.includes(raw.s?.[i]) ? raw.s[i] : null))
  };
}

// Draft terminado y falta que los capitanes confirmen: se ve siempre la cancha.
function canchaArming() { return draft.row?.status === "done" && !draftReady(); }
function canchaOn() { return cancha.view === "cancha" || canchaArming(); }

function canchaCanEdit(t) {
  if (!draft.row || draft.row.status === "cancelled" || draft.row.confirmed?.includes(t)) return false;
  return draft.team ? draft.team === t : isAdmin();
}

async function canchaSave(t, lineup) {
  const id = draft.row.id, n = ++cancha.sent[t];
  cancha.local[t] = lineup;
  cancha.held = null;
  draftSetMsg("");
  renderDraft();
  try {
    const row = await draftTimeout(voteRpc("mb_draft_lineup", { p_id: id, p_token: draft.token, p_team: t, p_formation: lineup.f, p_slots: lineup.s }));
    if (draft.row?.id === id) draftApply(row);
  } catch (e) { draftSetMsg(`No se guardó la posición. ${e.message}`, "error"); }
  if (n === cancha.sent[t]) cancha.local[t] = null;
  renderDraft();
}

// ---------- confirmar ----------
function canchaMissing(t) {
  const ids = draftTeams(draft.row)[t];
  return Math.min(7, ids.length) - canchaLineup(t).s.filter(Boolean).length;
}

function canchaMyTeams() {
  return ["A", "B"].filter((t) => (draft.team ? draft.team === t : isAdmin()));
}

function canchaDoneStatus() {
  const ok = (t) => draft.row.confirmed?.includes(t);
  if (draftReady()) return `<h3 class="draft-status-big">Equipos confirmados</h3>`;
  const big = draft.team && ok(draft.team) ? "Listo, confirmaste" : draft.team ? "Armá tu equipo" : "A armar los equipos";
  const wait = ["A", "B"].filter((t) => !ok(t)).map(draftTeamName).join(" y ");
  return `<h3 class="draft-status-big">${big}</h3><p class="draft-status-sub">${draft.team && !ok(draft.team) ? "Ubicá a tus jugadores en la cancha y confirmá." : `Falta que confirme ${wait}.`} Después salen las imágenes para el grupo.</p>`;
}

function canchaConfirmBar(msg) {
  const mine = canchaMyTeams();
  if (!mine.length) return msg;
  const buttons = mine.map((t) => {
    const name = draftTeamName(t), off = draft.busy ? " disabled" : "";
    if (draft.row.confirmed?.includes(t)) return `<button class="btn btn-line" type="button" data-cancha-confirm="${t}" data-on=""${off}>Cambiar ${name}</button>`;
    const n = canchaMissing(t);
    return `<button class="btn" type="button" data-cancha-confirm="${t}" data-on="1"${n > 0 ? " disabled" : off}>${n > 0 ? `${name}: ${n === 1 ? "falta ubicar 1" : `faltan ubicar ${n}`}` : `Confirmar ${name}`}</button>`;
  }).join("");
  return `<div class="ballot-bar">${msg}${buttons}</div>`;
}

async function canchaConfirm(t, on) {
  if (draft.busy) return;
  draft.busy = true; draftSetMsg(""); renderDraft();
  try { draftApply(await draftTimeout(voteRpc("mb_draft_confirm", { p_id: draft.row.id, p_token: draft.token, p_team: t, p_on: on }))); }
  catch (e) { draftSetMsg(e.message, "error"); }
  draft.busy = false; renderDraft();
}

// Pone al jugador en un lugar. Si estaba ocupado, intercambian. slot = null lo saca de la cancha.
function canchaPlace(t, id, slot) {
  const { f, s } = canchaLineup(t);
  const from = s.indexOf(id);
  if (from === slot || (from < 0 && slot === null)) { cancha.held = null; renderDraft(); return; }
  if (from >= 0) s[from] = slot === null ? null : s[slot];
  if (slot !== null) s[slot] = id;
  canchaSave(t, { f, s });
}

function canchaTeamOf(id) {
  const teams = draftTeams(draft.row);
  return teams.A.includes(id) ? "A" : teams.B.includes(id) ? "B" : null;
}

// Equipo en el que se puede soltar a este jugador ahora mismo.
function canchaTarget(id) {
  const t = canchaTeamOf(id);
  if (t) return canchaCanEdit(t) ? t : null;
  const cur = draftCurrent(draft.row);
  return cur && !draft.busy && draftActing()?.team === cur.team ? cur.team : null;
}

function canchaDrop(id, t, slot) {
  if (canchaTeamOf(id)) { canchaPlace(t, id, slot); return; }
  if (slot === null) return;
  // Venía de Disponibles. Como no se puede deshacer, falta tocar "Elegir a…".
  draftPickCard(id);
  cancha.wish = { t, slot };
  renderDraft();
}

// ---------- pantalla ----------
function canchaToggle() {
  const b = (v, label) => `<button type="button" data-cancha-view="${v}" aria-pressed="${cancha.view === v}">${label}</button>`;
  return `<div class="cancha-toggle" role="group" aria-label="Cómo ver los equipos">${b("lista", "Lista")}${b("cancha", "Cancha")}</div>`;
}

function canchaCard(id, editable) {
  const p = byId(id);
  if (!p) return "";
  return `<div class="cancha-card${draftJustPicked(id) ? " just-picked" : ""}${editable ? " movable" : ""}${cancha.held === id ? " held" : ""}"${editable ? ` data-cancha-player="${id}" tabindex="0" role="button" aria-label="Mover a ${p.nickname}"` : ""}>${fifaCard(p, { interactive: false })}<span class="cancha-name">${cardName(p)}</span></div>`;
}

function renderCancha() {
  const row = draft.row, teams = draftTeams(row), cur = draftCurrent(row);
  const side = (t) => {
    const { f, s } = canchaLineup(t), edit = canchaCanEdit(t);
    const wish = cancha.wish?.t === t && draft.selected ? cancha.wish.slot : -1;
    return canchaSlots(f).map((pos, i) => {
      const d = t === "A" ? pos.d / 2 : 1 - pos.d / 2, l = t === "A" ? pos.l : 1 - pos.l;
      return `<div class="cancha-slot cancha-${t}" style="--d:${(d * 100).toFixed(2)}%;--l:${(l * 100).toFixed(2)}%" data-cancha-slot="${t}${i}"${edit && !s[i] ? ` tabindex="0" role="button" aria-label="${pos.role} de ${draftTeamName(t)}, lugar libre"` : ""}>${wish === i ? `<div class="cancha-wish">${canchaCard(draft.selected, false)}</div>` : s[i] ? canchaCard(s[i], edit) : `<span class="cancha-empty">${pos.role.slice(0, 3).toUpperCase()}</span>`}</div>`;
    }).join("");
  };
  const head = (t) => {
    const { f } = canchaLineup(t), ids = teams[t];
    const label = `${draftTeamName(t)}`, dt = draftCapId(row, t);
    return `
      <div class="cancha-head cancha-head-${t}${cur?.team === t ? " on-turn" : ""}">
        <span class="cancha-team">${label}</span>${draftIsDT(dt) ? `<span class="cancha-dt">DT: ${draftCapName(dt)}</span>` : ""}
        ${canchaCanEdit(t) ? `<label class="cancha-formation"><span>Formación</span><select data-cancha-formation="${t}">${canchaFormations.map((x) => `<option${x === f ? " selected" : ""}>${x}</option>`).join("")}</select></label>` : `<span class="cancha-fixed">${f}</span>`}
        <span class="draft-team-media" title="Media del equipo">${ids.length ? avg(ids.map(byId).filter(Boolean).map(mediaCarta)) : 0}</span>
      </div>`;
  };
  const bench = (t) => {
    const { s } = canchaLineup(t), out = teams[t].filter((id) => !s.includes(id));
    if (!out.length) return "";
    const edit = canchaCanEdit(t);
    return `<div class="cancha-bench" data-cancha-bench="${t}"><p>${draftTeamName(t)}, sin ubicar</p><div>${out.map((id) => canchaCard(id, edit)).join("")}</div></div>`;
  };
  const canEdit = canchaCanEdit("A") || canchaCanEdit("B");
  return `
    <div class="cancha-wrap">
      <div class="cancha-heads">${head("A")}${head("B")}</div>
      <div class="cancha" data-cancha>
        <svg class="cancha-lines land" viewBox="0 0 200 100" preserveAspectRatio="none" aria-hidden="true"><path d="M3 4H197V96H3ZM100 4V96M3 28H27V72H3M197 28H173V72H197"/><ellipse cx="100" cy="50" rx="13" ry="13"/></svg>
        <svg class="cancha-lines port" viewBox="0 0 100 200" preserveAspectRatio="none" aria-hidden="true"><path d="M4 3H96V197H4ZM4 100H96M28 3V27H72V3M28 197V173H72V197"/><ellipse cx="50" cy="100" rx="13" ry="13"/></svg>
        ${side("A")}${side("B")}
      </div>
      ${canEdit ? `<p class="hint">${cancha.held ? `Tocá el lugar para ${byId(cancha.held)?.nickname}.` : `Arrastrá una carta a su lugar (en el celular, mantenela apretada un instante). También podés tocar la carta y después el lugar.${draft.row.status === "picking" ? " Las elecciones no se pueden deshacer." : ""}`}</p>` : ""}
      <div class="cancha-benches">${bench("A")}${bench("B")}</div>
    </div>`;
}

// ---------- tocar ----------
document.addEventListener("click", (event) => {
  if (cancha.justDragged) { cancha.justDragged = false; event.preventDefault(); event.stopPropagation(); return; }
  const view = event.target.closest("[data-cancha-view]");
  if (view) {
    cancha.view = view.dataset.canchaView;
    try { localStorage.setItem("mb-draft-view", cancha.view); } catch {}
    renderDraft();
    return;
  }
  const ok = event.target.closest("[data-cancha-confirm]");
  if (ok) { canchaConfirm(ok.dataset.canchaConfirm, Boolean(ok.dataset.on)); return; }
  canchaTap(event.target);
}, true);

function canchaTap(target) {
  const slotEl = target.closest?.("[data-cancha-slot]");
  const player = target.closest?.("[data-cancha-player]")?.dataset.canchaPlayer;
  if (!slotEl && !player) return false;
  const active = cancha.held || draft.selected;
  if (slotEl && active && active !== player) {
    const t = slotEl.dataset.canchaSlot[0];
    if (canchaTarget(active) === t) { cancha.held = null; canchaDrop(active, t, Number(slotEl.dataset.canchaSlot.slice(1))); return true; }
  }
  if (player) { cancha.held = cancha.held === player ? null : player; draft.selected = null; renderDraft(); }
  return true;
}

document.addEventListener("keydown", (event) => {
  if ((event.key === "Enter" || event.key === " ") && canchaTap(event.target)) event.preventDefault();
});

document.addEventListener("change", (event) => {
  const t = event.target.dataset?.canchaFormation;
  if (t) canchaSave(t, { f: event.target.value, s: canchaLineup(t).s });
});

// ---------- arrastrar ----------
function canchaDragStart(x, y) {
  const g = cancha.drag;
  g.active = true;
  const box = g.el.getBoundingClientRect();
  g.ghost = g.el.cloneNode(true);
  g.ghost.classList.add("cancha-ghost");
  g.ghost.removeAttribute("id");
  g.ghost.style.width = `${Math.min(box.width, 96)}px`;
  document.body.append(g.ghost);
  g.el.classList.add("dragging");
  document.querySelector("[data-cancha]")?.classList.add(`drop-${g.team}`);
  canchaDragMove(x, y);
  const scroll = () => {
    if (cancha.drag !== g) return;
    const edge = 90, top = 70, bottom = innerHeight - 70;
    const v = g.y < top + edge ? -(top + edge - g.y) / 6 : g.y > bottom - edge ? (g.y - bottom + edge) / 6 : 0;
    if (v) { window.scrollBy({ top: v, behavior: "instant" }); canchaDragMove(g.x, g.y); }
    g.raf = requestAnimationFrame(scroll);
  };
  g.raf = requestAnimationFrame(scroll);
}

function canchaDragMove(x, y) {
  const g = cancha.drag;
  g.x = x; g.y = y;
  g.ghost.style.transform = `translate(${x}px, ${y}px) translate(-50%, -60%)`;
  // Se engancha al lugar más cercano del propio equipo.
  let best = null, dist = 95;
  document.querySelectorAll(`[data-cancha-slot^="${g.team}"]`).forEach((el) => {
    const b = el.getBoundingClientRect(), dd = Math.hypot(b.left + b.width / 2 - x, b.top + b.height / 2 - y);
    if (dd < dist) { dist = dd; best = el; }
  });
  if (best !== g.over) { g.over?.classList.remove("over"); best?.classList.add("over"); g.over = best; }
}

function canchaDragEnd(drop) {
  const g = cancha.drag;
  if (!g) return;
  clearTimeout(g.timer);
  cancha.drag = null;
  if (!g.active) return;
  cancelAnimationFrame(g.raf);
  g.ghost.remove();
  g.el.classList.remove("dragging");
  g.over?.classList.remove("over");
  document.querySelector("[data-cancha]")?.classList.remove("drop-A", "drop-B");
  cancha.justDragged = true;
  setTimeout(() => { cancha.justDragged = false; }, 60);
  if (cancha.pendingRender) { cancha.pendingRender = false; renderDraft(); }
  // Mientras se arrastraba pudo cambiar el turno: se vuelve a controlar.
  if (drop && canchaTarget(g.id) === g.team) canchaDrop(g.id, g.team, g.over ? Number(g.over.dataset.canchaSlot.slice(1)) : null);
}

document.addEventListener("pointerdown", (event) => {
  if (!canchaOn() || cancha.drag || event.button !== 0 || !event.isPrimary) return;
  const el = event.target.closest?.("[data-cancha-player], [data-draft-pick]");
  if (!el || !draft.row) return;
  const id = el.dataset.canchaPlayer || el.dataset.draftPick, team = canchaTarget(id);
  if (!team) return;
  const g = cancha.drag = { el, id, team, x0: event.clientX, y0: event.clientY, pointer: event.pointerId, touch: event.pointerType !== "mouse" };
  if (g.touch) g.timer = setTimeout(() => { if (cancha.drag === g) { navigator.vibrate?.(15); canchaDragStart(g.x0, g.y0); } }, 220);
});
document.addEventListener("pointermove", (event) => {
  const g = cancha.drag;
  if (!g || event.pointerId !== g.pointer) return;
  if (g.active) { canchaDragMove(event.clientX, event.clientY); return; }
  if (Math.hypot(event.clientX - g.x0, event.clientY - g.y0) < 7) return;
  if (g.touch) canchaDragEnd(false); // movió antes de tiempo: está desplazando la página
  else canchaDragStart(event.clientX, event.clientY);
});
document.addEventListener("pointerup", (event) => { if (event.pointerId === cancha.drag?.pointer) canchaDragEnd(true); });
document.addEventListener("pointercancel", (event) => { if (event.pointerId === cancha.drag?.pointer) canchaDragEnd(false); });
document.addEventListener("touchmove", (event) => { if (cancha.drag?.active) event.preventDefault(); }, { passive: false });
document.addEventListener("contextmenu", (event) => { if (cancha.drag?.touch) event.preventDefault(); });
document.addEventListener("dragstart", (event) => { if (event.target.closest?.("[data-cancha-player], [data-draft-pick]")) event.preventDefault(); });
document.addEventListener("keydown", (event) => { if (event.key === "Escape") canchaDragEnd(false); });
