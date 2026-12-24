// =====================================================================
// Votación de medias
// Cada jugador del plantel recibe un código personal. Con ese código vota
// la media de los demás (no la propia) entre las fechas de la votación.
// Supabase controla las fechas, los códigos y que no haya votos repetidos:
// cada código tiene un solo voto por jugador, que se puede corregir hasta
// que cierra. Ver votacion.sql.
// =====================================================================

const voteConfig = {
  season: "2027",
  opens: "2026-12-20T00:00:00-03:00",
  closes: "2027-01-11T00:00:00-03:00",
  min: 40,
  max: 99,
  minVotesToApply: 3
};

// Los arqueros se votan aparte, con sus atributos de arquero.
const voteKeeperIds = ["player-zapana-daniel", "player-conil-nahuel"];


const voteStatKeys = ["pace", "shooting", "passing", "dribbling", "defense", "physical"];
const voteFieldLabels = ["Ritmo", "Tiro", "Pase", "Regate", "Defensa", "Físico"];
const voteKeeperLabels = ["Estirada", "Reflejos", "Saque", "Seguridad de manos", "Posicionamiento", "Achique"];
function voteIsKeeper(p) { return voteKeeperIds.includes(p.id); }
function voteComplete(stats) {
  return !!stats && voteStatKeys.every(k => Number.isInteger(stats[k]) && stats[k] >= 40 && stats[k] <= 99);
}
// Perfil del jugador de campo según sus etiquetas:
// "Goleador" → ofensivo (la defensa no cuenta), "Defensor" → defensivo (el tiro no cuenta),
// las dos o ninguna → mediocampo (tiro y defensa valen la mitad cada uno).
// Siempre se divide por 5: ritmo, pase, regate, físico y el quinto lugar según el perfil.
function voteProfile(tagLabels = []) {
  const of = tagLabels.includes("Goleador"), de = tagLabels.includes("Defensor");
  return of && !de ? "ofensivo" : de && !of ? "defensivo" : "mediocampo";
}
const voteProfileWeights = {
  ofensivo:   [1, 1,   1, 1, 0,   1],
  defensivo:  [1, 0,   1, 1, 1,   1],
  mediocampo: [1, 0.5, 1, 1, 0.5, 1]
};
function voteOverall(p, stats, tagLabels = []) {
  if (!voteComplete(stats)) return null;
  const weights = voteIsKeeper(p) ? [15,25,5,15,20,20] : voteProfileWeights[voteProfile(tagLabels)];
  return Math.round(voteStatKeys.reduce((sum,k,i) => sum + stats[k]*weights[i],0)/weights.reduce((a,b)=>a+b,0));
}
// La media individual es orientativa; la especialización solo se calcula con los votos agregados.
const voteRoleRules = {
  "Creador de juego": [["passing",83],["defense",81]],
  "Defensor": [["defense",83],["physical",81]],
  "Goleador": [["shooting",83],["dribbling",83]],
  "9 de área": [["shooting",83],["physical",81]],
  "Lateral / extremo": [["pace",83],["passing",81]],
  "Toda la cancha": [["physical",83],["defense",81]],
  "Enérgico": [["physical",83],["pace",81]],
  "Corredor": [["pace",83],["physical",83]],
  "Posicional": [["defense",83],["passing",81]],
  "Confiable": [["defense",81],["passing",81]],
  "Recuperador": [["defense",83],["physical",81]],
  "Asistidor": [["passing",83],["dribbling",81]],
  "Regateador": [["dribbling",83],["pace",81]],
  "Comodín": []
};
function voteFinalOverall(p, stats, tags = []) {
  const labels = tags.filter(t => t.count >= voteConfig.minVotesToApply).map(t => t.label);
  const profile = voteIsKeeper(p) ? "arquero" : voteProfile(labels);
  const base = voteOverall(p, stats, labels);
  if (base === null || voteIsKeeper(p) || base >= 85) return { base, bonus: 0, avg: base, profile };
  const role = tags.filter(t => t.count >= voteConfig.minVotesToApply && Object.hasOwn(voteRoleRules,t.label))
    .sort((a,b) => b.count-a.count || a.label.localeCompare(b.label,"es"))[0];
  if (!role) return { base, bonus: 0, avg: base, profile };
  const candidate = role.label === "Comodín"
    ? (voteStatKeys.every(k => stats[k] >= 78) ? 2 : 0)
    : voteRoleRules[role.label].reduce((sum,[key,threshold]) => sum + Math.max(0,1+Math.floor((stats[key]-threshold)/3)),0);
  const bonus = Math.min(5,85-base,candidate);
  return { base, bonus, avg: base+bonus, profile };
}
function voteStatsEqual(a,b) { return voteStatKeys.every(k => a?.[k] === b?.[k]); }
function votePendingIds() {
  return [...new Set([...Object.keys(voteDraft), ...Object.keys(voteTagDraft)])].filter(id => voteComplete(voteDraft[id] ?? voteSession.saved[id]));
}
function voteDraftCount() {
  return new Set([...Object.keys(voteDraft), ...Object.keys(voteTagDraft)]).size;
}
function voteRowStatus(id) {
  const dirty = !!voteDraft[id] || !!voteTagDraft[id];
  if (dirty) return voteComplete(voteDraft[id] ?? voteSession.saved[id]) ? "Listo para guardar" : "Faltan atributos";
  return voteComplete(voteSession.saved[id]) ? "Guardado" : "Sin votar";
}
function voteRefreshSave() {
  const n=votePendingIds().length, save=$("vote-save");
  if (save) { save.disabled = !n || voteBusy; save.textContent = n ? "Guardar "+n+" voto"+(n===1?"":"s") : "Sin votos completos pendientes"; }
  const hint = $("vote-pending-status");
  if (hint) hint.textContent = `${n} listos para guardar · ${voteDraftCount()-n} incompletos`;
  document.querySelectorAll("[data-vote-row-status]").forEach(el=>el.textContent=voteRowStatus(el.dataset.voteRowStatus));
}

function voteRangeText() {
  const last = localIsoDate(new Date(new Date(voteConfig.closes) - 1));
  return `del ${formatDate(voteConfig.opens.slice(0, 10), true)} al ${formatDate(last, true)}`;
}

let voteSession = null;   // { code, voterId, saved: { playerId: valor } }
let voteTagDraft = {};
let voteDraft = {};       // cambios sin guardar
let voteResults = null;   // [{ playerId, avg, votes }]
let voteParticipation = null;
let voteAdminCodes = null;
let voteMessage = { text: "", tone: "" };
let voteBusy = false;

// ---------- reloj y fase ----------
function voteNow() {
  const mock = window.MB_VOTE_MOCK;
  return mock?.now ? new Date(mock.now) : new Date();
}

function votePhase() {
  const now = voteNow();
  if (now < new Date(voteConfig.opens)) return "before";
  if (now < new Date(voteConfig.closes)) return "open";
  return "closed";
}

function voteDaysUntil(iso) {
  return Math.max(0, Math.ceil((new Date(iso) - voteNow()) / 86400000));
}

// ---------- acceso a datos ----------
async function voteRpc(name, params) {
  if (window.MB_VOTE_MOCK) return voteMockRpc(name, params);
  if (MB_TEST && ["mb_vote_submit", "mb_vote_admin_codes", "mb_vote_admin_reset_code", "mb_draft_create", "mb_motm_open"].includes(name)) {
    throw new Error("En modo prueba no se pueden cambiar datos reales.");
  }
  if (!supabaseClient) throw new Error("No hay conexión con la base de datos. Probá recargar la página.");
  const { data, error } = await supabaseClient.rpc(name, params);
  if (error) throw new Error(error.message || "No se pudo completar la operación.");
  return data;
}

const voteApi = {
  async session(code) {
    const data = await voteRpc("mb_vote_session", { p_season: voteConfig.season, p_code: code });
    const saved = {}, tags = {}, legacy = {};
    (data?.votes || []).forEach((v) => { if (voteComplete(v.stats)) saved[v.player_id] = v.stats; else legacy[v.player_id] = v.overall; tags[v.player_id] = v.tags || []; });
    return { code, voterId: data.voter_id, saved, tags, legacy };
  },
  submit(code, votes) {
    return voteRpc("mb_vote_submit", { p_season: voteConfig.season, p_code: code, p_votes: votes });
  },
  async results() {
    const rows = await voteRpc("mb_vote_stat_results", { p_season: voteConfig.season });
    const labels = await voteRpc("mb_vote_tag_results", { p_season: voteConfig.season });
    return (rows || []).map(r => {
      const playerId = r.r_player_id, stats = r.r_stats;
      const tags = (labels || []).filter(t => t.r_player_id === playerId)
        .map(t => ({ label: t.r_tag, count: Number(t.r_count) }))
        .sort((a,b) => b.count-a.count || a.label.localeCompare(b.label,"es"));
      const calculated = voteFinalOverall(byId(playerId) || { id:playerId }, stats, tags);
      return { playerId, stats, ...calculated, votes: Number(r.r_votos), tags };
    });
  },
  participation() {
    return voteRpc("mb_vote_participation", { p_season: voteConfig.season });
  },
  async adminCodes(playerIds) {
    const rows = await voteRpc("mb_vote_admin_codes", { p_season: voteConfig.season, p_player_ids: playerIds });
    return (rows || []).map((r) => ({ playerId: r.r_player_id, code: r.r_code }));
  },
  resetCode(playerId) {
    return voteRpc("mb_vote_admin_reset_code", { p_season: voteConfig.season, p_player_id: playerId });
  }
};

// ---------- pantalla ----------
function renderVotacion() {
  const el = $("votacion-content");
  if (!el) return;
  const phase = votePhase();
  el.innerHTML = `
    ${voteMockBar()}
    ${voteStatusBand(phase)}
    ${phase === "before" ? voteBeforeView() : ""}
    ${phase === "open" ? (voteSession ? voteBallotView() : voteCodeView() + voteBeforeView()) : ""}
    ${phase === "closed" ? voteResultsView(false) : ""}
    ${voteAdminView(phase)}
  `;
  renderVoteHomeBanner(phase);
  updateAdminVisibility();
  if (voteParticipation === null) loadVoteParticipation();
  if (phase === "closed" && voteResults === null) loadVoteResults();
}

function voteStatusBand(phase) {
  const opens = formatDate(voteConfig.opens.slice(0, 10), true);
  const lastDay = new Date(new Date(voteConfig.closes) - 1);
  const closes = formatDate(localIsoDate(lastDay), true);
  const part = voteParticipation && (phase !== "before" || voteParticipation.voters) ? `<p class="vote-part"><strong>${voteParticipation.voters}</strong> de ${voteParticipation.codes || state.players.length} ya votaron</p>` : "";
  const title = {
    before: `Abre en ${voteDaysUntil(voteConfig.opens)} día${voteDaysUntil(voteConfig.opens) === 1 ? "" : "s"}`,
    open: `Abierta hasta el ${closes}`,
    closed: "Votación cerrada"
  }[phase];
  return `
    <div class="vote-band ${phase}">
      <div>
        <p class="vote-band-kicker">Medias ${voteConfig.season}</p>
        <p class="vote-band-title">${title}</p>
        <p class="vote-band-dates">${voteRangeText().replace(/^d/, "D")}</p>
      </div>
      ${part}
    </div>`;
}

function voteBeforeView() {
  return `
    <div class="vote-how">
      <h3>Cómo funciona</h3>
      <ol>
        <li>Cada jugador del plantel recibe por WhatsApp un código personal, por ejemplo MB-7F3A-91C2.</li>
        <li>${voteRangeText().replace(/^d/, "D")} entrás acá con tu código y calificás los seis atributos de cada compañero, de ${voteConfig.min} a ${voteConfig.max}. A vos mismo no te votás.</li>
        <li>Elegí hasta tres etiquetas opcionales que describan a cada compañero.</li>
        <li>Podés volver y corregir tus votos hasta que cierre. Cada código cuenta una sola vez por jugador.</li>
        <li>La media final se calcula automáticamente a partir de los atributos y etiquetas agregadas. Cuando cierra se publican los resultados. Nadie ve quién votó qué.</li>
      </ol>
    </div>`;
}

function voteCodeView() {
  return `
    <form class="vote-code" id="vote-code-form" autocomplete="off">
      <label for="vote-code-input">Tu código personal</label>
      <div class="vote-code-row">
        <input id="vote-code-input" name="code" placeholder="MB-0000-0000" inputmode="text" autocapitalize="characters" spellcheck="false" required>
        <button class="btn" type="submit"${voteBusy ? " disabled" : ""}>${voteBusy ? "Entrando..." : "Entrar a votar"}</button>
      </div>
      ${voteMessageHtml()}
      <p class="muted">Si no tenés código, pedíselo al admin del grupo.</p>
    </form>`;
}

function voteBallotView() {
  const voter = byId(voteSession.voterId);
  const others = state.players.filter((p) => p.id !== voteSession.voterId).sort((a, b) => a.nickname.localeCompare(b.nickname));
  const keepers = others.filter((p) => playerPositions(p)[0] === "goalkeeper");
  const field = others.filter((p) => playerPositions(p)[0] !== "goalkeeper");
  const done = others.filter(p => voteComplete(voteSession.saved[p.id])).length;
  const pending = votePendingIds().length;
  return `
    <div class="ballot-head">
      <p>Votás como <strong>${voter?.nickname || "jugador"}</strong>. Guardaste <strong>${done} de ${others.length}</strong>.</p>
      <button class="link-btn" type="button" id="vote-logout">Salir</button>
    </div>
    <progress style="width:100%;accent-color:#2b6a3c" max="${others.length || 1}" value="${done}" aria-label="Progreso de votos guardados"></progress>
    <p class="hint">Calificá los seis atributos de cada compañero del 40 al 99. La media individual es orientativa: se divide por 5 y depende del perfil (si lo marcás "Goleador" no cuenta la defensa, si lo marcás "Defensor" no cuenta el tiro, y si no marcás ninguno de los dos, o los dos, tiro y defensa valen la mitad). Guardá los votos completos con el botón de abajo. Podés salir y volver con tu código: los votos guardados se conservan. Las etiquetas son opcionales (hasta tres).</p>
    ${Object.keys(voteSession.legacy).length ? '<p class="hint">Tus votos anteriores de media general se conservaron; completá los seis atributos para que cuenten en las nuevas medias.</p>' : ''}
    ${[["Arqueros", keepers], ["Jugadores de campo", field]].filter(([, list]) => list.length).map(([title, list]) => `
    <h3 class="ballot-group">${title}</h3>
    <ol class="ballot">
      ${list.map(p => {
        const values = voteDraft[p.id] ?? voteSession.saved[p.id] ?? {};
        const labels = voteIsKeeper(p) ? voteKeeperLabels : voteFieldLabels;
        const state_ = voteDraft[p.id] || voteTagDraft[p.id] ? "changed" : voteSession.saved[p.id] ? "saved" : "";
        const tags = voteTagDraft[p.id] ?? voteSession.tags[p.id] ?? [];
        const media = voteOverall(p, values, tags);
        return `
        <li class="ballot-row ballot-stat-row ${state_}">
          ${playerAvatar(p, "lg")}
          <span class="ballot-name">${p.nickname}<small>${voteIsKeeper(p) ? "Arquero" : "Jugador de campo"}</small><small data-vote-row-status="${p.id}">${voteRowStatus(p.id)}</small></span>
          <span class="ballot-value" aria-live="polite" data-vote-out="${p.id}">${media ?? "–"}</span>
          <div class="ballot-stat-grid" style="grid-column:1/-1;display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px">
          ${voteStatKeys.map((key,i) => `<label style="display:grid;gap:4px;font-size:.85rem">${labels[i]}<input type="number" min="40" max="99" step="1" inputmode="numeric" style="width:100%;min-width:0" placeholder="40–99" data-vote-player="${p.id}" data-vote-stat="${key}" value="${values[key] ?? ""}" aria-label="${labels[i]} de ${p.nickname}"></label>`).join("")}
          </div>
          <details class="ballot-tag-menu" open><summary>Etiquetas · <span data-vote-tag-count>${tags.length}/3</span></summary><fieldset class="ballot-tags" aria-label="Etiquetas (hasta 3)">${(voteIsKeeper(p) ? keeperTagOptions : playerTagOptions).map(tag=>`<label><input type="checkbox" data-vote-tag-player="${p.id}" value="${tag}"${tags.includes(tag)?" checked":""}><span>${tag}</span></label>`).join("")}</fieldset></details>
        </li>`;
      }).join("")}
    </ol>`).join("")}
    <div class="ballot-bar">
      ${voteMessageHtml()}
      <span class="hint" id="vote-pending-status" aria-live="polite">${pending} listos para guardar · ${voteDraftCount()-pending} incompletos</span>
      <button class="btn" type="button" id="vote-save"${pending && !voteBusy ? "" : " disabled"}>${voteBusy ? "Guardando..." : pending ? "Guardar "+pending+" voto"+(pending===1?"":"s") : "Sin votos completos pendientes"}</button>
    </div>`;
}

function voteResultsView(adminPreview) {
  if (voteResults === null) return `<p class="muted">Cargando resultados...</p>`;
  if (!voteResults.length) return empty("No hubo votos.");
  const rows = voteResults
    .map((r) => ({ ...r, p: byId(r.playerId) }))
    .filter((r) => r.p)
    .sort((a, b) => b.avg - a.avg);
  return `
    <section class="vote-results">
      <h3>${adminPreview ? "Resultados parciales (solo los ve el admin)" : "Resultados"}</h3>
      <div class="table-scroll">
        <table class="standings-table vote-table">
          <thead><tr><th scope="col">#</th><th scope="col" class="standings-name">Jugador</th><th scope="col">Antes</th><th scope="col">Calculada</th>${adminPreview ? '<th scope="col">Base / ajuste</th>' : ""}<th scope="col">Atributos</th><th scope="col">Cambio</th><th scope="col">Votos</th></tr></thead>
          <tbody>${rows.map((r, i) => {
            const before = rating(r.p);
            const after = Math.round(r.avg);
            const diff = after - before;
            return `<tr>
              <td>${i + 1}</td>
              <td class="standings-name"><button class="link-btn with-avatar" type="button" data-open-player="${r.p.id}">${playerAvatar(r.p)}<span>${r.p.nickname}</span></button>${r.tags?.length ? `<div class="player-tags vote-tag-results">${r.tags.map(t => `<span>${t.label} · ${t.count}</span>`).join("")}</div>` : ""}</td>
              <td>${before}</td>
              <td class="pts">${r.avg}</td>${adminPreview ? `<td>${r.base}${r.bonus ? " + "+r.bonus : ""}${r.profile && r.profile !== "arquero" ? `<br><small>${r.profile}</small>` : ""}</td>` : ""}<td>${voteStatKeys.map((k,i)=>`<span style="white-space:nowrap">${(voteIsKeeper(r.p)?voteKeeperLabels:voteFieldLabels)[i]} ${r.stats[k]}</span>`).join(" · ")}</td>
              <td class="vote-diff ${diff > 0 ? "up" : diff < 0 ? "down" : ""}">${diff > 0 ? "+" : ""}${diff || "="}</td>
              <td>${r.votes}</td>
            </tr>`;
          }).join("")}</tbody>
        </table>
      </div>
    </section>`;
}

function voteAdminView(phase) {
  const codes = voteAdminCodes;
  return `
    <section class="vote-admin" data-admin-only>
      <h3>Administrar votación</h3>
      <p class="hint">Los votos se guardan en la nube. Revisá los promedios; las cartas solo se actualizan cuando apliques los resultados al cierre (mínimo 3 votos por jugador).</p>
      <div class="vote-admin-actions">
        <button class="btn btn-line small" type="button" id="vote-gen-codes">${codes ? "Actualizar códigos" : "Ver o generar códigos"}</button>
        ${codes ? `<button class="btn btn-line small" type="button" id="vote-copy-codes">Copiar lista para WhatsApp</button>` : ""}
        <button class="btn btn-line small" type="button" id="vote-load-results">${phase === "closed" ? "Actualizar resultados" : "Ver resultados parciales"}</button>
        ${phase === "closed" && voteResults?.length ? `<button class="btn small" type="button" id="vote-apply">Aplicar atributos, medias y etiquetas</button>` : ""}
      </div>
      ${voteMessageHtml("admin")}
      ${codes ? `
        <p class="hint">Mandale a cada uno su código por privado. Si un código se filtra, generá uno nuevo: los votos que ya hizo esa persona se mantienen.</p>
        <ul class="vote-codes">${codes.map((c) => `
          <li>${playerAvatar(byId(c.playerId))}<span>${byId(c.playerId)?.nickname || c.playerId}</span><code>${c.code}</code>
          <button class="link-btn danger" type="button" data-vote-reset="${c.playerId}">Código nuevo</button></li>`).join("")}
        </ul>` : ""}
      ${phase !== "closed" && voteResults ? voteResultsView(true) : ""}
    </section>`;
}

function voteMessageHtml(scope = "") {
  if (!voteMessage.text || (voteMessage.scope || "") !== scope) return "";
  return `<p class="vote-msg ${voteMessage.tone}" role="status">${voteMessage.text}</p>`;
}

function setVoteMessage(text, tone = "", scope = "") {
  voteMessage = { text, tone, scope };
}

function renderVoteHomeBanner(phase) {
  const el = $("home-vote");
  if (!el) return;
  if (phase === "closed" && voteNow() - new Date(voteConfig.closes) > 20 * 86400000) { el.innerHTML = ""; return; }
  const seasonStarted = state.matches.some((m) => m.date.startsWith(`${currentSeason}-`));
  if (!seasonStarted && phase !== "closed") { el.innerHTML = ""; return; } // ya lo anuncia el arranque de temporada
  const text = {
    before: `La votación de medias abre el ${formatDate(voteConfig.opens.slice(0, 10), true)}.`,
    open: `Está abierta la votación de medias hasta el ${formatDate(localIsoDate(new Date(new Date(voteConfig.closes) - 1)), true)}. Entrá con tu código y votá a tus compañeros.`,
    closed: "Ya están los resultados de la votación de medias."
  }[phase];
  el.innerHTML = `<div class="home-vote-banner"><p>${text}</p><button class="btn btn-invert small" type="button" data-tab-jump="votacion">${phase === "closed" ? "Ver resultados" : "Ir a votar"}</button></div>`;
}

// ---------- carga ----------
async function loadVoteParticipation() {
  try {
    voteParticipation = await voteApi.participation() || { voters: 0, codes: 0 };
  } catch {
    voteParticipation = false;
    return;
  }
  renderVotacion();
}

async function loadVoteResults() {
  try {
    voteResults = await voteApi.results();
  } catch (e) {
    voteResults = [];
    setVoteMessage(e.message, "error", isAdmin() ? "admin" : "");
  }
  renderVotacion();
}

// ---------- eventos ----------
window.addEventListener("beforeunload", event => {
  if (voteSession && voteDraftCount()) { event.preventDefault(); event.returnValue = ""; }
});
document.addEventListener("submit", async (event) => {
  if (event.target.id !== "vote-code-form") return;
  event.preventDefault();
  const code = event.target.code.value.trim().toUpperCase();
  if (!code) return;
  voteBusy = true; setVoteMessage(""); renderVotacion();
  try {
    voteSession = await voteApi.session(code);
    voteDraft = {}; voteTagDraft = {};
    try { sessionStorage.setItem("mb-vote-code", code); } catch {}
  } catch (e) {
    setVoteMessage(/incorrecto/i.test(e.message) ? "Ese código no existe. Revisalo y probá de nuevo." : e.message, "error");
  }
  voteBusy = false;
  renderVotacion();
});

document.addEventListener("input", (event) => {
  if (!voteSession || voteBusy) return;
  const checkbox = event.target.closest("[data-vote-tag-player]");
  if (checkbox) {
    const id=checkbox.dataset.voteTagPlayer, row=checkbox.closest(".ballot-row");
    const selected=[...row.querySelectorAll("[data-vote-tag-player]:checked")];
    if (selected.length>3) { checkbox.checked=false; return; }
    const tags=selected.map(el=>el.value), saved=voteSession.tags[id]||[];
    if (tags.length===saved.length && tags.every(t=>saved.includes(t))) delete voteTagDraft[id]; else voteTagDraft[id]=tags;
    row.querySelector("[data-vote-tag-count]").textContent=tags.length+"/3";
    row.querySelector("[data-vote-out]").textContent=voteOverall(byId(id), voteDraft[id] ?? voteSession.saved[id], tags) ?? "–";
    row.classList.toggle("changed", !!voteDraft[id] || !!voteTagDraft[id]);
    voteRefreshSave(); return;
  }
  const input=event.target.closest("[data-vote-stat]");
  if (!input) return;
  const id=input.dataset.votePlayer, key=input.dataset.voteStat;
  const draft={...(voteDraft[id] ?? voteSession.saved[id] ?? {})};
  if (input.value==="") delete draft[key]; else draft[key]=Number(input.value);
  if (voteStatsEqual(draft,voteSession.saved[id])) delete voteDraft[id]; else voteDraft[id]=draft;
  const row=input.closest(".ballot-row");
  row.querySelector("[data-vote-out]").textContent=voteOverall(byId(id),draft,voteTagDraft[id] ?? voteSession.tags[id] ?? []) ?? "–";
  row.classList.toggle("changed", !!voteDraft[id] || !!voteTagDraft[id]);
  voteRefreshSave();
});

document.addEventListener("click", async (event) => {
  const t = event.target;
  if (t.closest("#vote-logout")) {
    if (voteBusy || (voteDraftCount() && !confirm("Tenés cambios sin guardar. ¿Salir de todos modos?"))) return;
    voteSession = null; voteDraft = {}; voteTagDraft = {}; setVoteMessage("");
    try { sessionStorage.removeItem("mb-vote-code"); } catch {}
    renderVotacion();
    return;
  }
  if (t.closest("#vote-save")) {
    const votes = votePendingIds().map(player_id => ({ player_id, stats: voteDraft[player_id] ?? voteSession.saved[player_id], tags: voteTagDraft[player_id] ?? voteSession.tags[player_id] ?? [] }));
    if (!votes.length || voteBusy) return;
    voteBusy = true; renderVotacion();
    try {
      const n = await voteApi.submit(voteSession.code, votes);
      votes.forEach(({player_id, stats, tags}) => { voteSession.saved[player_id] = stats; voteSession.tags[player_id] = tags; delete voteSession.legacy[player_id]; delete voteDraft[player_id]; delete voteTagDraft[player_id]; });
      setVoteMessage(`Guardado en la nube: ${n} voto${n === 1 ? "" : "s"}. Podés volver con tu código y corregir hasta el cierre.`, "ok");
      voteParticipation = null;
      voteResults = null;
    } catch (e) {
      setVoteMessage(e.message, "error");
    }
    voteBusy = false;
    renderVotacion();
    return;
  }
  if (t.closest("#vote-gen-codes")) {
    if (!requireAdmin()) return;
    try {
      voteAdminCodes = (await voteApi.adminCodes(state.players.map((p) => p.id)))
        .sort((a, b) => (byId(a.playerId)?.nickname || "").localeCompare(byId(b.playerId)?.nickname || ""));
      setVoteMessage("", "", "admin");
    } catch (e) {
      setVoteMessage(e.message, "error", "admin");
    }
    renderVotacion();
    return;
  }
  if (t.closest("#vote-copy-codes")) {
    const text = voteAdminCodes.map((c) => `${byId(c.playerId)?.nickname || c.playerId}: ${c.code}`).join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setVoteMessage("Lista copiada. Ojo: es para que mandes cada código por privado, no para pegarla en el grupo.", "ok", "admin");
    } catch {
      setVoteMessage("No pude copiar. Seleccioná los códigos de la lista y copialos a mano.", "error", "admin");
    }
    renderVotacion();
    return;
  }
  const reset = t.closest("[data-vote-reset]");
  if (reset) {
    if (!requireAdmin()) return;
    if (!confirm("¿Generar un código nuevo? El anterior deja de funcionar, pero los votos que ya hizo se mantienen.")) return;
    try {
      await voteApi.resetCode(reset.dataset.voteReset);
      voteAdminCodes = (await voteApi.adminCodes(state.players.map((p) => p.id)))
        .sort((a, b) => (byId(a.playerId)?.nickname || "").localeCompare(byId(b.playerId)?.nickname || ""));
    } catch (e) {
      setVoteMessage(e.message, "error", "admin");
    }
    renderVotacion();
    return;
  }
  if (t.closest("#vote-load-results")) {
    voteResults = null;
    renderVotacion();
    loadVoteResults();
    return;
  }
  if (t.closest("#vote-apply")) {
    if (!requireAdmin() || votePhase() !== "closed") return;
    const usable = voteResults.filter((r) => r.votes >= voteConfig.minVotesToApply && byId(r.playerId));
    if (!confirm(`Se van a actualizar los atributos, las medias y las etiquetas con al menos 3 selecciones de ${usable.length} jugadores (los que tienen al menos ${voteConfig.minVotesToApply} votos). Después se guarda en la nube. ¿Seguimos?`)) return;
    const previous = JSON.parse(JSON.stringify(state.players));
    usable.forEach((r) => {
      const p = byId(r.playerId);
      for (const k of voteStatKeys) p[k] = r.stats[k];
      p.overall = voteFinalOverall(p, r.stats, r.tags).avg;
      const tags = (r.tags || []).filter(t => t.count >= voteConfig.minVotesToApply).slice(0, 3).map(t => t.label);
      if (tags.length) p.tags = tags;
    });
    let ok = false;
    try { ok = await saveToCloud({quiet:true}); } catch (e) { console.error(e); }
    if (!ok) { state.players = previous; setVoteMessage("No se pudieron guardar las cartas. Intentá nuevamente.", "error", "admin"); renderVotacion(); return; }
    renderAll();
    setVoteMessage(`Listo, se actualizaron ${usable.length} cartas.`, "ok", "admin");
    renderVotacion();
  }
});

// ---------- vista previa sin base de datos ----------
function voteMockBar() {
  if (!window.MB_VOTE_MOCK) return "";
  const phase = votePhase();
  const voter = byId(window.MB_VOTE_MOCK.demoVoter);
  return `<div class="vote-mock">
    <p><strong>Modo de prueba.</strong> Acá no se guarda nada de verdad. Para entrar usá el código <code>${window.MB_VOTE_MOCK.demoCode}</code> (vota como ${voter?.nickname || "un jugador"}).</p>
    <div class="vote-mock-btns">
      ${[["before", "Antes de abrir", "2026-12-19T12:00:00-03:00"], ["open", "Votación abierta", "2026-12-28T12:00:00-03:00"], ["closed", "Ya cerró", "2027-01-12T12:00:00-03:00"]]
        .map(([k, label, iso]) => `<button class="btn small ${phase === k ? "" : "btn-line"}" type="button" data-vote-mock="${iso}">${label}</button>`).join("")}
    </div>
  </div>`;
}

document.addEventListener("click", (event) => {
  const b = event.target.closest("[data-vote-mock]");
  if (!b) return;
  window.MB_VOTE_MOCK.now = b.dataset.voteMock;
  voteResults = null; voteParticipation = null; setVoteMessage("");
  renderVotacion();
});

function voteMockRpc(name, p) {
  const m = window.MB_VOTE_MOCK;
  if (!m.db) {
    const ids = state.players.map((x) => x.id);
    m.db = { codes: {}, votes: {}, tags: {} };
    ids.forEach((id, i) => { m.db.codes[id] = id === m.demoVoter ? m.demoCode : `MB-${(4096 + i * 977).toString(16).toUpperCase().slice(-4)}-${(9000 + i * 311).toString(16).toUpperCase().slice(-4)}`; });
    // votos de ejemplo de otros jugadores, para que se vean resultados
    ids.filter((id) => id !== m.demoVoter).slice(0, 15).forEach((voter, vi) => {
      ids.forEach((pid, pi) => {
        if (pid === voter) return;
        const base = rating(byId(pid));
        m.db.votes[`${voter}|${pid}`] = Object.fromEntries(voteStatKeys.map(k=>[k,Math.max(40,Math.min(99,Number(byId(pid)[k] || base) + ((vi*7+pi*3)%7)-3))]));
      });
    });
  }
  const db = m.db;
  const voterOf = (code) => Object.keys(db.codes).find((id) => db.codes[id] === String(code).trim().toUpperCase());
  return new Promise((resolve, reject) => setTimeout(() => {
    const phase = votePhase();
    if (name === "mb_vote_session") {
      const v = voterOf(p.p_code);
      if (!v) return reject(new Error("Código incorrecto"));
      return resolve({ voter_id: v, votes: Object.entries(db.votes).filter(([k]) => k.startsWith(`${v}|`)).map(([k, stats]) => ({ player_id: k.split("|")[1], stats, tags: db.tags?.[k] || [] })) });
    }
    if (name === "mb_vote_submit") {
      if (phase !== "open") return reject(new Error(phase === "before" ? "La votación todavía no abrió" : "La votación ya cerró"));
      const v = voterOf(p.p_code);
      if (!v) return reject(new Error("Código incorrecto"));
      let n = 0;
      p.p_votes.forEach(({ player_id, stats, tags }) => { if (player_id !== v && db.codes[player_id]) { db.votes[`${v}|${player_id}`] = stats; (db.tags ||= {})[`${v}|${player_id}`] = tags || []; n++; } });
      return resolve(n);
    }
    if (name === "mb_vote_participation") {
      if (phase === "before") return resolve({ voters: 0, codes: Object.keys(db.codes).length });
      return resolve({ voters: new Set(Object.keys(db.votes).map((k) => k.split("|")[0])).size, codes: Object.keys(db.codes).length });
    }
    if (name === "mb_vote_tag_results") {
      const counts = {};
      Object.entries(db.tags || {}).forEach(([key, ts]) => ts.forEach(tag => { const pid = key.split("|")[1]; (counts[pid] ||= {})[tag] = (counts[pid][tag] || 0) + 1; }));
      return resolve(Object.entries(counts).flatMap(([r_player_id, ts]) => Object.entries(ts).map(([r_tag, r_count]) => ({r_player_id,r_tag,r_count}))));
    }
    if (name === "mb_vote_stat_results") {
      if (phase !== "closed" && !isAdmin()) return reject(new Error("Los resultados se ven cuando cierra la votación"));
      const agg = {};
      Object.entries(db.votes).forEach(([k, v]) => { const pid = k.split("|")[1]; (agg[pid] = agg[pid] || []).push(v); });
      return resolve(Object.entries(agg).map(([pid, vs]) => ({ r_player_id: pid, r_stats: Object.fromEntries(voteStatKeys.map(k=>[k,Math.round(vs.reduce((a,b)=>a+b[k],0)/vs.length)])), r_votos: vs.length })));
    }
    if (name === "mb_vote_admin_codes") return resolve(Object.entries(db.codes).map(([r_player_id, r_code]) => ({ r_player_id, r_code })));
    if (name === "mb_vote_admin_reset_code") { db.codes[p.p_player_id] = `MB-${Math.random().toString(16).slice(2, 6).toUpperCase()}-${Math.random().toString(16).slice(2, 6).toUpperCase()}`; return resolve(true); }
    reject(new Error("Operación desconocida"));
  }, 250));
}

// Si quedó un código de esta sesión del navegador, volver a entrar solo.
(async function restoreVoteSession() {
  let code = "";
  try { code = sessionStorage.getItem("mb-vote-code") || ""; } catch {}
  if (code && votePhase() === "open") {
    try { voteSession = await voteApi.session(code); } catch {}
  }
  renderVotacion();
})();
