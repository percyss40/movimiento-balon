// =====================================================================
// MVP del partido
// Cuando el admin carga el resultado, se abre la votación por 48 horas.
// Votan solo los que jugaron, con su código personal, un voto cada uno,
// nunca a sí mismos. Ver supabase-mvp-draft.sql.
// =====================================================================

const motm = {
  win: null,            // fila de mb_motm (la más reciente)
  loaded: false,
  session: null,        // { code, voterId, played, vote }
  results: null,        // [{ playerId, votes }]
  participation: null,
  selected: null,
  heroe: false,         // marcó "Merece la carta Héroe"
  heroes: [],           // cartas Héroe ganadas: { matchId, id }
  busy: false,
  msg: { text: "", tone: "" }
};

const HEROE_MINIMO = 8;   // el mismo número está en supabase-heroe.sql

function motmPhase() {
  if (!motm.win) return "none";
  return new Date() < new Date(motm.win.closes_at) ? "open" : "closed";
}

function motmMatch() {
  if (!motm.win) return null;
  if (MB_TEST) {
    if (motm.testMatch?.id !== motm.win.match_id) motm.testMatch = { id: motm.win.match_id, date: localIsoDate(new Date(motm.win.opens_at)), teamA: motm.win.team_a, teamB: motm.win.team_b, mvp: "" };
    return motm.testMatch;
  }
  return state.matches.find((m) => m.id === motm.win.match_id);
}

function motmWhen(iso) {
  const d = new Date(iso);
  const day = d.toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "numeric" });
  const time = d.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  return `${day} a las ${time}`;
}

async function motmLoad() {
  if (!supabaseClient) return;
  const { data, error } = await supabaseClient.from("mb_motm").select("*").eq("is_test", MB_TEST).order("opens_at", { ascending: false }).limit(1);
  if (error) { console.error(error); motm.loaded = true; renderMotm(); return; }
  const win = data?.[0] || null;
  if (motm.win?.match_id !== win?.match_id) { motm.session = null; motm.selected = null; }
  motm.win = win;
  motm.loaded = true;
  motm.results = null;
  motm.participation = null;
  try { motm.heroes = (await voteRpc("mb_motm_heroes", { p_test: MB_TEST }) || []).map((r) => ({ matchId: r.r_match_id, id: r.r_player_id })); } catch (e) { console.error("Cartas Héroe", e); }
  if (win) {
    try { motm.participation = await voteRpc("mb_motm_participation", { p_match_id: win.match_id }); } catch {}
    if (motmPhase() === "closed" || isAdmin()) {
      try {
        motm.results = (await voteRpc("mb_motm_results", { p_match_id: win.match_id }) || [])
          .map((r) => ({ playerId: r.r_player_id, votes: Number(r.r_votes), heroe: Number(r.r_heroe) || 0 }));
      } catch {}
    }
  }
  if (MB_TEST && typeof renderPrueba === "function") { await pruebaLoadCodes(); renderPrueba(); }
  if (typeof cartasRefresh === "function") cartasRefresh(); else renderMotm();
  renderHomeLast();
  renderCalendar();
}

const motmCodeKey = MB_TEST ? "mb-test-code" : "mb-vote-code";

async function motmOpen(matchId, teamA, teamB) {
  if (MB_TEST) await voteRpc("mb_test_motm_open", { p_team_a: teamA, p_team_b: teamB });
  else await voteRpc("mb_motm_open", { p_match_id: matchId, p_season: voteConfig.season, p_team_a: teamA, p_team_b: teamB, p_hours: 48 });
  await motmLoad();
}

// Se llama al guardar un partido: abre la votación si el partido es reciente.
async function motmAutoOpen(match) {
  if (!isAdmin() || !match?.teamA?.length || !match?.teamB?.length) return;
  const ageDays = (new Date(today()) - new Date(match.date)) / 86400000;
  if (ageDays > 3 || ageDays < -1) return;
  try {
    await motmOpen(match.id, match.teamA, match.teamB);
  } catch (e) { console.error("No se pudo abrir la votación del MVP", e); }
}

function motmHomeCta(match) {
  if (!motm.win || motm.win.match_id !== match.id) return "";
  const phase = motmPhase();
  if (phase === "open") {
    return `<a class="motm-cta" href="#mvp" data-view-link="mvp"><strong>Votá al MVP del partido</strong><span>Cierra el ${motmWhen(motm.win.closes_at)}</span></a>`;
  }
  if (!match.mvp && motm.results?.length) {
    const top = motm.results[0];
    return `<a class="motm-cta" href="#mvp" data-view-link="mvp"><strong>MVP: ${byId(top.playerId)?.nickname || "?"}</strong><span>${top.votes} ${top.votes === 1 ? "voto" : "votos"}</span></a>`;
  }
  return "";
}

function motmOrder(ids) {
  return ids.map(byId).filter(Boolean)
    .sort((a, b) => (voteIsKeeper(b) - voteIsKeeper(a)) || mediaCarta(b) - mediaCarta(a));
}

function motmTeamBlock(label, tone, ids, { pickable, voterId, votes }) {
  const cards = motmOrder(ids).map((p) => {
    const self = p.id === voterId;
    const selected = motm.selected === p.id;
    const voted = motm.session?.vote === p.id;
    const count = votes?.[p.id];
    const attrs = pickable && !self
      ? `role="radio" tabindex="0" aria-checked="${selected}" data-motm-pick="${p.id}" aria-label="${p.nickname}"`
      : "";
    return `
      <div class="motm-slot${selected ? " selected" : ""}${self ? " self" : ""}${pickable && !self ? " pickable" : ""}" ${attrs}>
        ${fifaCard(p, { interactive: false })}
        <p class="motm-slot-note">${self ? "Vos" : voted ? "Tu voto" : count ? `${count} ${count === 1 ? "voto" : "votos"}` : "&nbsp;"}</p>
      </div>`;
  }).join("");
  return `
    <section class="motm-team pechera-${tone}">
      <h3 class="motm-team-name">${label}</h3>
      <div class="motm-cards"${pickable ? ` role="radiogroup" aria-label="Jugadores de ${label}"` : ""}>${cards}</div>
    </section>`;
}

function renderMotm() {
  const el = $("mvp-content");
  if (!el) return;
  if (!motm.loaded) { el.innerHTML = `<p class="muted">Cargando…</p>`; return; }
  const phase = motmPhase();
  const match = motmMatch();
  const msg = motm.msg.text ? `<p class="vote-msg ${motm.msg.tone}" role="status">${motm.msg.text}</p>` : "";
  const last = state.matches.slice().sort((a, b) => b.date.localeCompare(a.date))[0];
  const adminOpen = !MB_TEST && isAdmin() && last && last.teamA.length && last.teamB.length && motm.win?.match_id !== last.id
    ? `<div class="admin-panel"><p class="muted">Último partido cargado: ${formatDate(last.date, true)}.</p><button class="btn" type="button" id="motm-open-last">Abrir votación del MVP (48 h)</button></div>`
    : "";

  if (phase === "none" || !match) {
    el.innerHTML = `<p class="hint">La votación se abre sola cuando se carga el resultado del domingo y dura 48 horas. Votan los que jugaron, con su código personal.</p>${msg}${adminOpen}`;
    return;
  }

  const head = `
    <header class="motm-head">
      <p class="motm-date">${formatDate(match.date, true)}</p>
      <p class="motm-meta">${phase === "open" ? `Cierra el ${motmWhen(motm.win.closes_at)}.` : "Votación cerrada."} ${motm.participation != null ? `Votaron ${motm.participation}.` : ""}</p>
    </header>`;
  const votes = motm.results ? Object.fromEntries(motm.results.map((r) => [r.playerId, r.votes])) : null;

  if (phase === "open") {
    let body;
    if (!motm.session) {
      let saved = "";
      try { saved = sessionStorage.getItem(motmCodeKey) || ""; } catch {}
      body = `
        <form class="vote-code" id="motm-code-form">
          <label for="motm-code">Tu código personal</label>
          <div class="vote-code-row">
            <input id="motm-code" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="MB-XXXX-XXXX" value="${saved}" required>
            <button class="btn" type="submit"${motm.busy ? " disabled" : ""}>${motm.busy ? "Entrando…" : "Entrar"}</button>
          </div>
          <p class="hint">Es el mismo código de la votación de medias.</p>
        </form>
        ${msg}
        <div class="motm-teams">
          ${motmTeamBlock("Blanco", "blanca", motm.win.team_a, { pickable: false, votes: isAdmin() ? votes : null })}
          ${motmTeamBlock("Negro", "negra", motm.win.team_b, { pickable: false, votes: isAdmin() ? votes : null })}
        </div>`;
    } else if (!motm.session.played) {
      body = `
        <div class="ballot-head"><p>Entraste como <strong>${byId(motm.session.voterId)?.nickname || "jugador"}</strong>, pero no figurás en este partido. Solo votan los que jugaron.</p><button class="link-btn" type="button" id="motm-logout">Salir</button></div>`;
    } else {
      const chosen = byId(motm.selected);
      const current = byId(motm.session.vote);
      body = `
        <div class="ballot-head"><p>Votás como <strong>${byId(motm.session.voterId)?.nickname || "jugador"}</strong>. ${current ? `Tu voto: <strong>${current.nickname}</strong>. Podés cambiarlo hasta que cierre.` : "Tocá la carta de tu MVP."}</p><button class="link-btn" type="button" id="motm-logout">Salir</button></div>
        <div class="motm-teams">
          ${motmTeamBlock("Blanco", "blanca", motm.win.team_a, { pickable: true, voterId: motm.session.voterId, votes: isAdmin() ? votes : null })}
          ${motmTeamBlock("Negro", "negra", motm.win.team_b, { pickable: true, voterId: motm.session.voterId, votes: isAdmin() ? votes : null })}
        </div>
        <div class="ballot-bar">
          ${chosen ? `<label class="motm-heroe"><input type="checkbox" id="motm-heroe"${motm.heroe ? " checked" : ""}${motm.busy ? " disabled" : ""}><span><strong>Merece la carta Héroe</strong> Sale si la marcan ${HEROE_MINIMO} o más para ${cardName(chosen)}.</span></label>` : ""}
          ${msg}
          <button class="btn" type="button" id="motm-submit"${chosen && !motm.busy && (chosen.id !== motm.session.vote || motm.heroe !== motm.session.heroe) ? "" : " disabled"}>
            ${motm.busy ? "Guardando…" : chosen && chosen.id !== motm.session.vote ? `${current ? "Cambiar voto a" : "Votar a"} ${chosen.nickname}` : current && motm.heroe !== motm.session.heroe ? "Guardar el cambio" : current ? "Voto guardado" : "Elegí un jugador"}
          </button>
        </div>
        ${typeof notasHtml === "function" ? notasHtml() : ""}`;
    }
    el.innerHTML = head + body;
    return;
  }

  // Cerrada: resultado.
  const results = motm.results || [];
  const topVotes = results[0]?.votes || 0;
  const winners = results.filter((r) => r.votes === topVotes && topVotes > 0).map((r) => byId(r.playerId)).filter(Boolean);
  const saved = match.mvp ? byId(match.mvp) : null;
  const adminSave = isAdmin() && winners.length && !(saved && winners.some((w) => w.id === saved.id))
    ? `<div class="admin-panel"><p class="muted">${winners.length > 1 ? "Hubo empate. Elegí cuál queda como figura del partido." : "Guardalo como figura del partido para que cuente en las estadísticas."}</p><div class="admin-actions">${winners.map((w) => `<button class="btn" type="button" data-motm-save="${w.id}">Guardar a ${w.nickname}</button>`).join("")}</div></div>`
    : "";
  el.innerHTML = `
    ${head}
    ${winners.length ? `
      <div class="motm-winner">
        <div class="motm-winner-cards">${winners.map((p) => fifaCard(p, { interactive: false })).join("")}</div>
        <div>
          <p class="motm-winner-label">${winners.length > 1 ? "Empate" : "MVP del partido"}</p>
          <p class="motm-winner-name">${winners.map((p) => p.nickname).join(" y ")}</p>
          <p class="muted">${topVotes} ${topVotes === 1 ? "voto" : "votos"}${saved ? `. Figura guardada: ${saved.nickname}.` : ""}</p>
          <p class="motm-heroe-res">${winners.map((p) => { const n = results.find((r) => r.playerId === p.id)?.heroe || 0; return n >= HEROE_MINIMO ? `<strong>${cardName(p)} se ganó la carta Héroe.</strong> La marcaron ${n}.` : `${cardName(p)} no llegó a la carta Héroe: la ${n === 1 ? "marcó 1" : `marcaron ${n}`} y hacen falta ${HEROE_MINIMO}.`; }).join(" ")}</p>
        </div>
      </div>
      <ol class="motm-ranking">${results.map((r) => `<li><span>${byId(r.playerId)?.nickname || "?"}</span><b>${r.votes}</b></li>`).join("")}</ol>`
      : `<p class="hint">Nadie votó en este partido.</p>`}
    ${typeof notasCerradas === "function" ? notasCerradas(match.id) : ""}
    ${msg}
    ${adminSave}
    ${adminOpen}`;
}

function motmSetMsg(text, tone = "") { motm.msg = { text, tone }; }

document.addEventListener("submit", async (event) => {
  if (event.target.id !== "motm-code-form") return;
  event.preventDefault();
  const code = $("motm-code").value.trim().toUpperCase();
  if (!code || !motm.win) return;
  motm.busy = true; motmSetMsg(""); renderMotm();
  try {
    const data = await voteRpc("mb_motm_session", { p_code: code, p_match_id: motm.win.match_id });
    motm.session = { code, voterId: data.voter_id, played: data.played, vote: data.vote, heroe: Boolean(data.heroe) };
    motm.selected = data.vote || null;
    motm.heroe = motm.session.heroe;
    try { sessionStorage.setItem(motmCodeKey, code); } catch {}
  } catch (e) {
    motmSetMsg(/incorrecto/i.test(e.message) ? "Ese código no existe. Revisalo y probá de nuevo." : e.message, "error");
  }
  motm.busy = false;
  renderMotm();
});

function motmPick(id) {
  if (!motm.session?.played || motm.busy) return;
  if (motm.selected !== id) motm.heroe = id === motm.session.vote && motm.session.heroe;
  motm.selected = id;
  motmSetMsg("");
  renderMotm();
  document.querySelector(`[data-motm-pick="${id}"]`)?.focus();
}

document.addEventListener("click", async (event) => {
  const t = event.target;
  const pick = t.closest("[data-motm-pick]");
  if (pick) { motmPick(pick.dataset.motmPick); return; }
  if (t.closest("#motm-logout")) {
    motm.session = null; motm.selected = null; motmSetMsg("");
    try { sessionStorage.removeItem(motmCodeKey); } catch {}
    renderMotm(); return;
  }
  if (t.closest("#motm-submit")) {
    if (!motm.session || !motm.selected || motm.busy) return;
    motm.busy = true; renderMotm();
    try {
      await voteRpc("mb_motm_vote", { p_code: motm.session.code, p_match_id: motm.win.match_id, p_player_id: motm.selected, p_heroe: motm.heroe });
      motm.session.vote = motm.selected;
      motm.session.heroe = motm.heroe;
      motmSetMsg(`Listo, votaste a ${byId(motm.selected)?.nickname}${motm.heroe ? " y le marcaste la carta Héroe" : ""}.`, "ok");
      try { motm.participation = await voteRpc("mb_motm_participation", { p_match_id: motm.win.match_id }); } catch {}
    } catch (e) { motmSetMsg(e.message, "error"); }
    motm.busy = false; renderMotm(); return;
  }
  if (t.closest("#motm-open-last")) {
    if (!requireAdmin()) return;
    const last = state.matches.slice().sort((a, b) => b.date.localeCompare(a.date))[0];
    if (!last) return;
    try {
      await motmOpen(last.id, last.teamA, last.teamB);
      motmSetMsg("Votación del MVP abierta por 48 horas.", "ok");
      renderMotm();
    } catch (e) { motmSetMsg(e.message, "error"); renderMotm(); }
    return;
  }
  const save = t.closest("[data-motm-save]");
  if (save) {
    if (!requireAdmin()) return;
    const match = motmMatch();
    if (!match) return;
    const previous = match.mvp;
    match.mvp = save.dataset.motmSave;
    let ok = false;
    try { ok = await saveToCloud({ quiet: true }); } catch (e) { console.error(e); }
    if (!ok) { match.mvp = previous; motmSetMsg("No se pudo guardar. Probá de nuevo.", "error"); renderMotm(); return; }
    motmSetMsg(`${byId(match.mvp)?.nickname} quedó como figura del partido.`, "ok");
    renderAll();
  }
});

document.addEventListener("change", (event) => {
  if (event.target.id !== "motm-heroe") return;
  motm.heroe = event.target.checked;
  motmSetMsg("");
  renderMotm();
  $("motm-heroe")?.focus();
});

document.addEventListener("keydown", (event) => {
  const pick = event.target.closest?.("[data-motm-pick]");
  if (!pick) return;
  if (event.key === "Enter" || event.key === " ") { event.preventDefault(); motmPick(pick.dataset.motmPick); return; }
  if (!["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp"].includes(event.key)) return;
  const all = [...document.querySelectorAll("[data-motm-pick]")];
  const i = all.indexOf(pick);
  const next = all[(i + (event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : -1) + all.length) % all.length];
  event.preventDefault();
  next?.focus();
});

document.addEventListener("mb:auth", () => motmLoad());
motmLoad();
