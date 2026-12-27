// =====================================================================
// Modo prueba (?prueba en la dirección)
// Misma página, con draft y MVP de prueba. No escribe datos reales: los
// guardados quedan solo en la pantalla. Ver supabase-modo-prueba.sql.
// =====================================================================
const prueba = { codes: [], busy: false, msg: { text: "", tone: "" } };

function pruebaPlayers(n) {
  const mix = (l) => l.map((p) => [Math.random(), p]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  const keepers = state.players.filter(voteIsKeeper);
  return mix([...keepers, ...mix(state.players.filter((p) => !voteIsKeeper(p))).slice(0, n - keepers.length)]).map((p) => p.id);
}

function pruebaTokens() {
  const l = draft.links;
  return l && draft.row && l.id === draft.row.id ? { A: l.a, B: l.b } : null;
}

async function pruebaLoadCodes() {
  prueba.codes = [];
  if (isAdmin() && (motm.win || cartas.win)) {
    try { prueba.codes = (await voteRpc("mb_test_codes", {})).map((r) => ({ id: r.r_player_id, code: r.r_code })); } catch (e) { console.error(e); }
  }
}

function renderPrueba() {
  const el = $("prueba-panel");
  if (!el || !MB_TEST) return;
  el.hidden = false;
  const btn = (act, label, off = false, line = true) => `<button class="btn small${line ? " btn-line" : ""}" type="button" data-prueba="${act}"${off || prueba.busy ? " disabled" : ""}>${label}</button>`;
  const row = draft.row, picking = row?.status === "picking", open = motmPhase() === "open";
  const admin = !isAdmin() ? `<p>Para armar pruebas, ingresá como admin.</p>` : `
    <div class="prueba-steps">
      <section>
        <h3>1. Draft</h3>
        <div class="admin-actions">
          ${btn("draft", row ? "Crear otro" : "Crear draft de prueba", false, false)}
          ${picking && pruebaTokens() ? btn("pick", `Que elija ${draftTeamName(draftCurrent(row).team)}`) + btn("fill", "Completar el draft") : ""}
          ${row?.status === "done" && !draftReady() ? btn("arm", "Ubicar y confirmar los dos") : ""}
        </div>
      </section>
      <section>
        <h3>2. MVP</h3>
        <div class="admin-actions">
          ${btn("mvp", motm.win ? "Abrir otra votación" : "Abrir votación de prueba", false, false)}
          ${open ? btn("votes", "Que voten los que faltan") + btn("close", "Cerrar votación ahora") : ""}
        </div>
      </section>
      <section>
        <h3>3. Cartas especiales</h3>
        <div class="admin-actions">
          ${btn("cartas", cartas.demo ? "Sacar las de ejemplo" : "Repartir cartas de ejemplo", false, false)}
          ${btn("mes", cartas.win ? "Abrir otra del mes" : "Abrir votación del mes")}
          ${cartasAbierta() ? btn("mesvotos", "Que voten todos") + btn("mescierre", "Cerrar la del mes") : ""}
        </div>
      </section>
      <section>
        <h3>4. Gran DT</h3>
        <div class="admin-actions">${btn("dtarmar", "Armar un equipo", false, false)}${btn("dtfechas", "Simular 3 fechas")}</div>
      </section>
      <section>
        <h3>5. Terminar</h3>
        <div class="admin-actions">${btn("clear", "Borrar la prueba")}</div>
      </section>
    </div>
    ${prueba.codes.length ? `<details class="prueba-codes"><summary>Códigos de prueba para votar (${prueba.codes.length})</summary><ul>${prueba.codes.map((c) => `<li><span>${byId(c.id)?.nickname || c.id}</span><code>${c.code}</code>${open ? `<button class="link-btn" type="button" data-prueba-code="${c.code}">Votar como él</button>` : ""}</li>`).join("")}</ul></details>` : ""}`;
  el.innerHTML = `
    <div class="prueba-inner">
      <div class="prueba-top"><p><strong>Modo prueba.</strong> El grupo no ve esto y no cambia ningún dato real.</p><a href="${location.pathname}">Salir del modo prueba</a></div>
      ${admin}
      ${prueba.msg.text ? `<p class="vote-msg ${prueba.msg.tone}" role="status">${prueba.msg.text}</p>` : ""}
    </div>`;
}

async function pruebaPick() {
  const row = draft.row, cur = draftCurrent(row);
  const free = row.pool.filter((id) => !row.picks.includes(id));
  draftApply(await voteRpc("mb_draft_pick", { p_id: row.id, p_token: pruebaTokens()[cur.team], p_player_id: free[Math.floor(Math.random() * free.length)] }));
  renderDraft();
}

const pruebaActions = {
  async draft() {
    const [a, b, ...pool] = pruebaPlayers(14);
    await draftCreate(a, b, pool);
    showPanel("draft");
    return "Draft creado. Tocá una carta para elegir por el equipo que tiene el turno.";
  },
  async pick() { await pruebaPick(); return ""; },
  async fill() {
    while (draft.row.status === "picking") await pruebaPick();
    return "Draft completo. Ahora ubicá a los jugadores y confirmá los dos equipos.";
  },
  async arm() {
    for (const t of ["A", "B"]) {
      if (draft.row.confirmed?.includes(t)) continue;
      const { f, s } = canchaLineup(t), left = draftTeams(draft.row)[t].filter((id) => !s.includes(id));
      const keeper = left.findIndex((id) => voteIsKeeper(byId(id)));
      if (!s[0] && keeper >= 0) s[0] = left.splice(keeper, 1)[0];
      s.forEach((x, i) => { if (!x) s[i] = left.shift() || null; });
      await canchaSave(t, { f, s });
      await canchaConfirm(t, true);
    }
    return "Equipos confirmados. Falta que confirmes el partido como admin.";
  },
  async mvp() {
    let teams;
    if (draft.row?.status === "done") teams = draftTeams(draft.row);
    else { const ids = pruebaPlayers(14); teams = { A: ids.slice(0, 7), B: ids.slice(7) }; }
    await motmOpen(null, teams.A, teams.B);
    showPanel("mvp");
    return "Votación abierta. Entrá con un código de prueba o hacé que voten todos.";
  },
  async votes() {
    const all = [...motm.win.team_a, ...motm.win.team_b];
    let n = 0;
    for (const c of prueba.codes) {
      const s = await voteRpc("mb_motm_session", { p_code: c.code, p_match_id: motm.win.match_id });
      if (s.vote) continue;
      const others = all.filter((id) => id !== c.id);
      await voteRpc("mb_motm_vote", { p_code: c.code, p_match_id: motm.win.match_id, p_player_id: c.id !== all[1] && n < 9 ? all[1] : others[Math.floor(Math.random() * others.length)], p_heroe: n < 9 });
      await voteRpc("mb_notas_vote", { p_code: c.code, p_match_id: motm.win.match_id, p_notas: Object.fromEntries(others.map((id) => [id, 5 + Math.floor(Math.random() * 5)])) });
      n++;
    }
    await motmLoad();
    return `Votaron ${n}.`;
  },
  async close() { await voteRpc("mb_test_motm_close", {}); await motmLoad(); showPanel("mvp"); return "Votación cerrada."; },
  async cartas() {
    if (cartas.demo) { cartas.demo = null; cartasRefresh(); return "Cartas de ejemplo sacadas."; }
    const tipos = Object.keys(CARTAS), ids = [...new Set([...(draft.row ? [draft.row.captain_a, draft.row.captain_b, ...draft.row.pool] : []), ...pruebaPlayers(14)])].filter((id) => byId(id) && !isGuest(id));
    cartas.demo = {};
    for (const tipo of tipos) {
      const id = ids.find((id) => !cartas.demo[id] && cartaPermitida(byId(id), tipo));
      if (id) cartas.demo[id] = tipo;
    }
    cartasRefresh(); showPanel("especiales");
    return "Repartidas. También se ven en el Plantel, en el draft y en las imágenes.";
  },
  async mes() {
    const ids = pruebaPlayers(14);
    await voteRpc("mb_test_mes_open", { p_players: ids, p_capitanes: ids.slice(0, 4) });
    cartas.demo = null; cartas.session = null; cartas.msg = { text: "", tone: "" };
    await cartasLoad(); showPanel("especiales");
    return "Votación del mes abierta. Entrá con un código de prueba o hacé que voten todos.";
  },
  async mesvotos() {
    const w = cartas.win, azar = (l, yo) => { const x = l.filter((id) => id !== yo); return x[Math.floor(Math.random() * Math.min(3, x.length))]; };
    let n = 0;
    for (const c of prueba.codes.filter((x) => w.jugadores.includes(x.id))) {
      await voteRpc("mb_mes_vote", { p_code: c.code, p_mes: w.mes, p_votes: { mes: azar(w.jugadores.filter((id) => cartaPermitida(byId(id), "mes")), c.id), capitan: azar(w.capitanes, c.id), baja: w.jugadores[7] === c.id ? "" : w.jugadores[7] } });
      n++;
    }
    await cartasLoad();
    return `Votaron ${n}.`;
  },
  async mescierre() { await voteRpc("mb_test_mes_close", {}); await cartasLoad(); showPanel("especiales"); return "Votación del mes cerrada. Los ganadores ya tienen su carta."; },
  async dtarmar() { showPanel("dt-equipo"); return "Armás como Zapana, con precios reales. Nada de esto se guarda."; },
  async dtfechas() { dtDemoFechas(); showPanel("dt-puntos"); return dt.session.equipo ? "Simuladas 3 fechas con tu equipo y 13 rivales al azar." : "Simuladas 3 fechas. No habías guardado equipo, así que te armé uno al azar."; },
  async clear() {
    dtDemo();
    await voteRpc("mb_test_clear", {});
    cartas.demo = null; cartas.session = null; cartas.msg = { text: "", tone: "" };
    draft.row = null; draft.links = null; draft.team = null; draft.token = null; draftRouteId = null; draft.creating = false;
    motm.session = null; motm.selected = null; motmSetMsg("");
    partido.later = {}; partido.rows = []; partidoClose();
    await draftLoad(); await motmLoad(); await partidoLoad(); await cartasLoad();
    return "Prueba borrada.";
  }
};

if (MB_TEST) {
  document.addEventListener("click", async (event) => {
    const code = event.target.closest("[data-prueba-code]");
    if (code) {
      motm.session = null; motm.selected = null;
      showPanel("mvp"); renderMotm();
      $("motm-code").value = code.dataset.pruebaCode;
      $("motm-code-form").requestSubmit();
      return;
    }
    const b = event.target.closest("[data-prueba]");
    if (!b || prueba.busy || !requireAdmin()) return;
    prueba.busy = true; prueba.msg = { text: "", tone: "" }; renderPrueba();
    try { prueba.msg = { text: await pruebaActions[b.dataset.prueba](), tone: "ok" }; }
    catch (e) { prueba.msg = { text: e.message, tone: "error" }; }
    prueba.busy = false; renderPrueba();
  });
  document.addEventListener("mb:auth", renderPrueba);
  renderPrueba();
}
