// Fechas. El calendario se alimenta de los partidos, el draft y la votación del MVP.
const calendarClock = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Argentina/Buenos_Aires" });
const calendarToday = () => calendarClock.format(new Date());
let calendarMonth = calendarToday().slice(0, 7);
let selectedCalendarDate = null;
const calBall = `<svg viewBox="0 0 24 24" aria-hidden="true" class="cal-ball"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="1.7"/><path fill="currentColor" d="m12 7 5 4-2 6H9l-2-6zm-4-4h8l-4 3ZM2 10l3-5 1 5-4 3zm20 0-3-5-1 5 4 3zM4 18l4-1 2 5zm16 0-4-1-2 5z"/></svg>`;
const calShirt = `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M11 4a5 5 0 0 0 10 0l8 4 2 8-7 1v11H8V17l-7-1 2-8Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" fill="none"/></svg>`;

function calendarSelect(iso) {
  calendarMonth = iso.slice(0, 7);
  selectedCalendarDate = iso.length === 10 ? iso : null;
}

// Al cargar sólo el ganador, la app usa 1–0, 0–1 o 0–0 como indicadores.
// Los marcadores históricos explícitos se conservan aunque falten las formaciones.
function calendarScore(m) {
  if (m.scoreA > 1 || m.scoreB > 1 || (m.scoreA === 1 && m.scoreB === 1)) return { a: m.scoreA, b: m.scoreB };
  const { a, b, ok } = teamGoals(m);
  return ok && a + b === m.scorers.length ? { a, b } : null;
}

function calendarMvp(m) {
  if (m.mvp) return [byId(m.mvp)].filter(Boolean);
  if (typeof motm === "undefined" || motm.win?.match_id !== m.id || motmPhase() !== "closed" || !motm.results?.length) return [];
  return motm.results.filter(r => r.votes > 0 && r.votes === motm.results[0].votes).map(r => byId(r.playerId)).filter(Boolean);
}

function calendarDay(iso, day, matches, confirmed, selected, now) {
  const m = matches[0], side = m && winnerSide(m), score = m && calendarScore(m);
  const label = m ? matchOutcome(m) : confirmed ? "Partido confirmado" : iso < now ? "Sin resultado" : "Fecha de partido";
  const result = score ? `${score.a}–${score.b}` : "";
  const badge = matches.length > 1 ? `${matches.length} part.` : result || (m ? { A: "Blanco", B: "Negro", draw: "Empate" }[side] : calBall);
  return `<button type="button" class="cal-cell cal-game ${m ? "cal-" + side : confirmed ? "cal-confirmed" : "cal-pending"}"
    aria-pressed="${iso === selected}" data-calendar-date="${iso}"
    aria-label="${formatDate(iso, true)}, ${label} ${result}${matches.length > 1 ? ", " + matches.length + " partidos" : ""}">
    <time datetime="${iso}" ${iso === now ? 'aria-current="date"' : ""}>${day}</time>
    <span class="cal-badge">${badge}</span></button>`;
}

function renderCalendar() {
  const now = calendarToday();
  const [year, month] = calendarMonth.split("-").map(Number);
  $("cal-prev").disabled = calendarMonth === "1000-01";
  $("cal-next").disabled = calendarMonth === "9999-12";
  const grid = $("calendar-grid");
  const focusDate = grid.contains(document.activeElement) ? document.activeElement.dataset.calendarDate : null;
  const saved = new Map();
  let last = "";
  for (const m of state.matches) {
    if (m.date > last) last = m.date;
    if (!m.date.startsWith(calendarMonth)) continue;
    if (!saved.has(m.date)) saved.set(m.date, []);
    saved.get(m.date).push(m);
  }
  const upcoming = new Map();
  if (typeof partido !== "undefined") {
    for (const row of partido.rows) {
      if (row.match_status === "confirmed" && row.match_date?.startsWith(calendarMonth)) upcoming.set(row.match_date, row);
    }
  }
  const days = new Date(year, month, 0).getDate();
  const offset = (new Date(year, month - 1, 1).getDay() + 6) % 7;
  const slots = Array.from({ length: days }, (_, i) => {
    const iso = `${calendarMonth}-${String(i + 1).padStart(2, "0")}`;
    return { iso, day: i + 1, game: (offset + i) % 7 === 6 || saved.has(iso) || upcoming.has(iso) };
  });
  const playable = slots.filter(s => s.game).map(s => s.iso);
  const selected = playable.includes(selectedCalendarDate) ? selectedCalendarDate :
    playable.findLast(d => saved.has(d)) || playable.find(d => upcoming.has(d)) ||
    playable.find(d => d >= now) || playable.at(-1);

  $("calendar-title").textContent = monthLong[month - 1][0].toUpperCase() + monthLong[month - 1].slice(1) + " " + year;
  const years = state.matches.map(m => Number(m.date.slice(0, 4))).filter(Number.isFinite);
  const low = Math.min(year, ...years, Number(now.slice(0, 4)) - 1);
  const high = Math.max(year, ...years, Number(currentSeason), Number(now.slice(0, 4)) + 1);
  $("cal-year").innerHTML = Array.from({length: high - low + 1}, (_, i) => `<option ${high - i === year ? "selected" : ""}>${high - i}</option>`).join("");
  $("cal-last").hidden = !last;
  $("cal-last").dataset.date = last;
  const pad = count => '<span class="cal-cell cal-pad" aria-hidden="true"></span>'.repeat(count);
  grid.innerHTML = pad(offset) + slots.map(({iso, day, game}) => game
    ? calendarDay(iso, day, saved.get(iso) || [], upcoming.has(iso), selected, now)
    : `<span class="cal-cell"><time datetime="${iso}" ${iso === now ? 'aria-current="date"' : ""}>${day}</time></span>`
  ).join("") + pad((7 - (days + offset) % 7) % 7);
  if (focusDate) grid.querySelector(`[data-calendar-date="${focusDate}"]`)?.focus({ preventScroll: true });
  renderCalendarDetail(selected, saved.get(selected) || [], upcoming.get(selected), now);
}

function calendarText(value) {
  return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

function calendarScorers(ids) {
  const counts = new Map();
  for (const id of ids) counts.set(id, (counts.get(id) || 0) + 1);
  return `<ul class="cal-scorers">${[...counts].sort((a,b) => b[1] - a[1]).map(([id,n]) => {
    const p = byId(id);
    return `<li><span>${p ? calendarText(cardName(p)) : "Sin identificar"}</span><b aria-label="${n} goles">${n}</b></li>`;
  }).join("")}</ul>`;
}

function calendarResult(m) {
  const score = calendarScore(m);
  const team = (key, label, goals) => `<div class="cal-team cal-${key}">
    <span>${calShirt}${label}</span>${score ? `<b>${goals}</b>` : ""}
    </div>`;
  const assigned = m.scorers.every(id => m.teamA.includes(id) !== m.teamB.includes(id));
  const stars = calendarMvp(m);
  const voting = typeof motm !== "undefined" && motm.win?.match_id === m.id && motmPhase() === "open";
  const highlight = (player, text) => `<div class="cal-honor">${playerAvatar(player,"lg")}<div><small>${text}</small><strong>${calendarText(player.nickname)}</strong></div></div>`;
  return `<article class="cal-result">
    <div class="cal-outcome"><strong>${matchOutcome(m)}</strong>${m.venue ? `<span>${calendarText(m.venue)}</span>` : ""}</div>
    <div class="cal-board">${team("A", "Blanco", score?.a)}${team("B", "Negro", score?.b)}</div>
    ${m.scorers.length ? `<h4 class="cal-caption">Goleadores</h4>${assigned ? `<div class="cal-columns">${[m.teamA,m.teamB].map(teamIds => {
      const ids = m.scorers.filter(id => teamIds.includes(id));
      return ids.length ? calendarScorers(ids) : '<span class="muted">—</span>';
    }).join("")}</div>` : calendarScorers(m.scorers)}` : '<p class="cal-missing">Sin goleadores cargados</p>'}
    ${stars.map(p => highlight(p, stars.length > 1 ? "MVP compartido" : "MVP")).join("")}
    ${voting ? '<button class="link-btn cal-vote" type="button" data-tab="mvp">Votar al MVP →</button>' : ""}
    ${byId(m.goalOfMatch) ? highlight(byId(m.goalOfMatch), "Gol de la fecha") : ""}
    <button class="cal-open" type="button" data-open-match="${calendarText(m.id)}">Ver partido completo <span aria-hidden="true">→</span></button>
  </article>`;
}

function renderCalendarDetail(iso, matches, confirmed, now) {
  const date = new Date(iso + "T12:00:00");
  const weekday = ["Domingo","Lunes","Martes","Miércoles","Jueves","Viernes","Sábado"][date.getDay()];
  const header = `<h3><time datetime="${iso}">${weekday} ${date.getDate()} de ${monthLong[date.getMonth()]}</time></h3>`;
  let body = matches.map(calendarResult).join("");
  if (!body) {
    const status = confirmed ? "Partido confirmado" : iso < now ? "Sin resultado cargado" : "Fecha de partido";
    const teams = confirmed && typeof draftTeams === "function" ? draftTeams(confirmed) : null;
    body = `<div class="cal-empty">${calBall}<strong>${status}</strong></div>
      ${teams ? `<div class="cal-lineups">${["A","B"].map(key => `<div><h4>${key === "A" ? "Blanco" : "Negro"}</h4><p>${playerNamesList(teams[key]).map(calendarText).join(", ")}</p></div>`).join("")}</div>` : ""}
      <button type="button" class="btn btn-line cal-add" data-admin-only ${isAdmin() ? "" : "hidden"}
        ${confirmed ? `data-partido="result" data-id="${calendarText(confirmed.id)}"` : `data-cal-add="${iso}"`}>Cargar resultado</button>`;
  }
  $("calendar-detail").innerHTML = header + body;
}

function initCalendar() {
  $("cal-key").innerHTML = `<span>${calBall} Fecha de partido</span><span><i class="cal-A"></i>Ganó Blanco</span><span><i class="cal-B"></i>Ganó Negro</span><span><i class="cal-draw"></i>Empate</span>`;
  function move(iso) {
    calendarSelect(iso);
    renderCalendar();
  }
  function shift(delta) {
    const [y, m] = calendarMonth.split("-").map(Number);
    move(localIsoDate(new Date(y, m - 1 + delta, 1)).slice(0, 7));
  }
  $("cal-prev").addEventListener("click", () => shift(-1));
  $("cal-next").addEventListener("click", () => shift(1));
  $("cal-this").addEventListener("click", () => move(calendarToday().slice(0, 7)));
  $("cal-last").addEventListener("click", e => move(e.currentTarget.dataset.date));
  $("cal-year").addEventListener("change", e => move(e.target.value + calendarMonth.slice(4)));
  $("calendar-grid").addEventListener("click", e => {
    const button = e.target.closest("[data-calendar-date]");
    if (!button) return;
    move(button.dataset.calendarDate);
    const detail = $("calendar-detail");
    if (matchMedia("(max-width: 800px)").matches && detail.getBoundingClientRect().top > innerHeight * .65) {
      detail.scrollIntoView({ block: "start" });
    }
  });
  $("calendar-detail").addEventListener("click", e => {
    const add = e.target.closest("[data-cal-add]");
    if (!add || !requireAdmin()) return;
    showPanel("matches");
    $("new-match").click();
    $("match-date").value = add.dataset.calAdd;
  });
}
