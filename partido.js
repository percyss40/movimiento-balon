// =====================================================================
// Partido que sale del draft. Cuando confirman los dos capitanes, al
// admin le aparece una pantalla para confirmarlo. Sin eso no existe.
// Confirmado se ve como "Próximo partido" y no suma a las estadísticas
// hasta que se carga el resultado. Ver supabase-partido.sql.
// Se carga antes que draft.js.
// =====================================================================
const partido = { rows: [], later: {}, askId: null, busy: false, loadingId: null };

const partidoWaiting = (r) => !r.match_status && ["A", "B"].every((t) => r.confirmed?.includes(t));

function nextSunday() {
  const d = new Date();
  d.setDate(d.getDate() + ((7 - d.getDay()) % 7));
  return localIsoDate(d);
}

function partidoDay(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return `${new Date(y, m - 1, d).toLocaleDateString("es-AR", { weekday: "long" })} ${d} de ${monthLong[m - 1]}`;
}

async function partidoLoad() {
  if (!supabaseClient) return;
  const { data, error } = await supabaseClient.from("mb_drafts").select("*").eq("is_test", MB_TEST).eq("status", "done").order("created_at", { ascending: false }).limit(10);
  if (error) { console.error(error); return; }
  partido.rows = data || [];
  renderPartido();
}

// Llega cada cambio del draft en vivo.
function partidoApply(row) {
  if (!row || row.is_test !== MB_TEST) return;
  const old = partido.rows.find((r) => r.id === row.id);
  if (old && new Date(row.updated_at) < new Date(old.updated_at)) return;
  partido.rows = partido.rows.filter((r) => r.id !== row.id);
  if (row.status === "done") partido.rows.unshift(row);
  renderPartido();
}

function partidoTeams(row) {
  const teams = draftTeams(row);
  const one = (t) => `
    <section class="pechera pechera-${t === "A" ? "blanca" : "negra"}">
      <div class="pechera-head"><span class="pechera-name">${draftTeamName(t)}</span><span class="draft-team-media" title="Media del equipo">${avg(teams[t].map(byId).filter(Boolean).map(mediaCarta))}</span></div>
      ${draftDTLine(row, t)}
      <ol class="draft-picks">${teams[t].map((id) => draftMiniRow(id, id === draftCapId(row, t))).join("")}</ol>
    </section>`;
  return `<div class="pecheras">${one("A")}${one("B")}</div>`;
}

function renderPartido() {
  renderCalendar();
  const home = $("home-next");
  const next = partido.rows.filter((r) => r.match_status === "confirmed").sort((a, b) => a.match_date.localeCompare(b.match_date));
  if (home) home.innerHTML = next.map((r) => `
    <section class="proximo">
      <div class="last-match-head"><h2>Próximo partido</h2><p>${partidoDay(r.match_date)}</p></div>
      ${partidoTeams(r)}
      ${isAdmin() ? `<div class="admin-actions">
        <button class="btn small" type="button" data-partido="result" data-id="${r.id}">Cargar el resultado</button>
        <button class="btn btn-line small" type="button" data-partido="ask" data-id="${r.id}">Cambiar la fecha</button>
        <button class="btn btn-line small" type="button" data-partido="cancel" data-id="${r.id}">Anular partido</button>
      </div>` : ""}
    </section>`).join("");
  // Al admin que entra le aparece la pantalla con lo que falta confirmar.
  if (!isAdmin()) { partidoClose(); return; }
  if (partido.askId && !partido.rows.some((r) => r.id === partido.askId)) partidoClose();
  if (partido.askId) return;
  const wait = partido.rows.find((r) => partidoWaiting(r) && !partido.later[r.id]);
  if (wait) partidoAsk(wait.id);
}

function partidoAsk(id) {
  const row = partido.rows.find((r) => r.id === id), modal = $("partido-modal");
  if (!row || !modal) return;
  const again = row.match_status === "confirmed";
  partido.askId = id;
  partido.focus = document.activeElement;
  $("partido-body").innerHTML = `
    <h2 id="partido-title">${again ? "Cambiar la fecha" : "¿Confirmás el partido?"}</h2>
    ${again ? "" : `<p class="partido-lead">Los dos capitanes ya confirmaron sus equipos. Hasta que no lo confirmes, el partido no existe.</p>`}
    ${partidoTeams(row)}
    <label class="partido-date">Fecha del partido<input type="date" id="partido-date" value="${row.match_date || nextSunday()}" required></label>
    <p class="vote-msg error hidden" id="partido-msg" role="status"></p>
    <div class="form-actions">
      <button class="btn" type="button" data-partido="confirm" data-id="${id}">${again ? "Guardar fecha" : "Confirmar partido"}</button>
      ${again ? "" : `<button class="btn btn-line" type="button" data-partido="reject" data-id="${id}">Descartar</button>`}
      <button class="link-btn" type="button" data-partido="later">${again ? "Volver" : "Decidir más tarde"}</button>
    </div>`;
  modal.classList.remove("hidden");
  modal.querySelector("[data-partido=confirm]").focus();
}

function partidoClose() {
  if (!partido.askId) return;
  partido.askId = null;
  $("partido-modal").classList.add("hidden");
  partido.focus?.focus?.();
}

function partidoLater() {
  if (partido.askId) partido.later[partido.askId] = true;
  partidoClose();
}

async function partidoSet(id, status, date = null) {
  const row = await draftTimeout(voteRpc("mb_draft_match", { p_id: id, p_status: status, p_date: date }));
  partidoApply(row);
  if (draft.row?.id === id) { draftApply(row); renderDraft(); }
}

// Abre "Cargar partido" con los equipos y la fecha ya puestos.
function partidoResult(id) {
  const row = partido.rows.find((r) => r.id === id);
  if (!row) return;
  const teams = draftTeams(row);
  showPanel("matches");
  $("new-match").click();
  partidoFill(row, teams);
}

function partidoFill(row, teams = draftTeams(row)) {
  $("match-date").value = row.match_date;
  setMatchTeams(teams.A, teams.B);
  partido.loadingId = row.id;
}

// Se llama cuando el resultado quedó guardado.
async function partidoPlayed() {
  const id = partido.loadingId;
  partido.loadingId = null;
  if (!id) return;
  try { await partidoSet(id, "played"); } catch (e) { console.error("No se pudo marcar como jugado", e); }
}

document.addEventListener("click", async (event) => {
  if (event.target.id === "partido-modal" || event.target.closest("#partido-close")) { partidoLater(); return; }
  const b = event.target.closest("[data-partido]");
  if (!b) return;
  const { partido: action, id } = b.dataset;
  if (action === "later") { partidoLater(); return; }
  if (partido.busy || !requireAdmin()) return;
  if (action === "ask") { partidoAsk(id); return; }
  if (action === "result") { partidoResult(id); return; }
  const date = $("partido-date")?.value;
  if (action === "confirm" && !date) { partidoError("Poné la fecha del partido."); return; }
  if (action === "cancel" && !confirm("¿Anular este partido? Deja de aparecer para todos.")) return;
  partido.busy = true;
  b.disabled = true;
  try {
    if (action === "confirm") await partidoSet(id, "confirmed", date);
    else await partidoSet(id, "rejected");
    partidoClose();
  } catch (e) {
    if (partido.askId) partidoError(e.message); else alert(e.message);
  }
  b.disabled = false;
  partido.busy = false;
  renderPartido();
});

function partidoError(text) {
  $("partido-msg").textContent = text;
  $("partido-msg").classList.remove("hidden");
}

document.addEventListener("keydown", (event) => {
  if (!partido.askId) return;
  if (event.key === "Escape") partidoLater();
  if (event.key !== "Tab") return;
  const all = [...$("partido-modal").querySelectorAll("button, input")].filter((x) => !x.disabled);
  const edge = event.shiftKey ? all[0] : all[all.length - 1];
  if (document.activeElement === edge) { event.preventDefault(); (event.shiftKey ? all[all.length - 1] : all[0]).focus(); }
});
document.addEventListener("mb:auth", () => partidoLoad());
