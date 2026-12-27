// =====================================================================
// Pegar la lista de WhatsApp al armar el draft: marca solo a los
// jugadores. Con (C) al lado queda como capitán; con (DT), elige pero no juega.
// Se carga antes que draft.js.
// =====================================================================
const listaIgnore = new Set("equipo equipos blanco negro lista jugadores jugador partido futbol lunes martes miercoles jueves viernes sabado domingo hoy manana hs hora horas cancha brown titulares suplentes suplente arqueros arquero capitan capitanes cap c dt confirmados confirmado juegan vs fecha a de del la el los las y enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre".split(" "));

function listaParse(text) {
  const found = [], captains = [], doubts = [], used = new Set();
  text.split(/[\n,;]+/).forEach((raw) => {
    const line = raw.trim();
    const norm = normalizeForMatch(line);
    const words = norm.split(/\s+/).filter((w) => w && !/^\d+(hs|h)?$/.test(w));
    const name = words.filter((w) => !listaIgnore.has(w)).join(" ");
    if (!name) return;
    // El DT elige pero no juega. Puede no ser del plantel: ahí vale el nombre como está escrito.
    if (/(^|[^\p{L}])d\.?t\.?($|[^\p{L}])/iu.test(line)) {
      const hit = fuzzyFindPlayer(name), who = hit?.player && !hit.ambiguous && !isGuest(hit.player.id) ? hit.player.id : "";
      if (who) used.add(who);
      captains.push(`dt:${who || line.replace(/[(\[]?\s*(?<!\p{L})d\.?t\.?(?!\p{L})\s*[)\]]?/iu, " ").replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "").replace(/\s+/g, " ").slice(0, 24)}`);
      return;
    }
    if (/\binvitad[oa]s?\b|\binv\b/.test(norm)) {
      const guest = guestPlayers.find((p) => !used.has(p.id));
      if (guest) { used.add(guest.id); found.push(guest.id); }
      return;
    }
    // "el picante" es un apodo: primero se busca la frase entera.
    const hit = fuzzyFindPlayer(words.join(" ")) || {}, short = hit.player && !hit.ambiguous ? hit : fuzzyFindPlayer(name);
    if (short?.player && !short.ambiguous && !used.has(short.player.id)) {
      used.add(short.player.id);
      found.push(short.player.id);
      if (/\(\s*c(ap)?[^)]*\)|capit[aá]n/i.test(line)) captains.push(short.player.id);
      return;
    }
    doubts.push({ line: line.replace(/^[^\p{L}]+/u, ""), candidates: (short?.candidates || []).map((p) => p.id), repeated: Boolean(short?.player && !short.ambiguous) });
  });
  return { found, captains, doubts };
}

function listaApply() {
  const text = $("draft-paste-input").value;
  if (!text.trim()) return;
  const { found, captains, doubts } = listaParse(text);
  draftCapSet("a", captains[0]);
  draftCapSet("b", captains[1]);
  document.querySelectorAll("#draft-pool input").forEach((i) => { i.disabled = false; i.checked = found.includes(i.value); });
  draftUpdateCount();
  listaDoubts(found.length, doubts);
}

function listaDoubts(n, doubts) {
  const sorted = state.players.slice().sort((a, b) => a.nickname.localeCompare(b.nickname, "es"));
  $("draft-paste-result").innerHTML = `
    <p class="vote-msg ${n ? "ok" : "error"}" role="status">${n ? `Marqué ${n} ${n === 1 ? "jugador" : "jugadores"}.` : "No reconocí a ningún jugador en esa lista."}${doubts.length ? ` ${doubts.length === 1 ? "Falta aclarar 1 nombre." : `Falta aclarar ${doubts.length} nombres.`}` : ""}</p>
    ${doubts.map((d) => {
      const first = d.candidates.map(byId).filter(Boolean), rest = sorted.filter((p) => !d.candidates.includes(p.id));
      const opt = (p) => `<option value="${p.id}">${p.nickname}</option>`;
      return `<label class="lista-duda"><span>${escapeText(d.line)}${d.repeated ? " <small>(repetido)</small>" : ""}</span>
        <select data-lista-duda><option value="">${first.length ? "¿Cuál es?" : "Elegir…"}</option><option value="invitado">Invitado</option>${first.length ? `<optgroup label="Puede ser">${first.map(opt).join("")}</optgroup><optgroup label="Otros">${rest.map(opt).join("")}</optgroup>` : rest.map(opt).join("")}</select></label>`;
    }).join("")}`;
}

function escapeText(text) {
  const s = document.createElement("span");
  s.textContent = text;
  return s.innerHTML;
}

document.addEventListener("click", (event) => {
  if (event.target.closest("#draft-paste-toggle")) {
    $("draft-paste-box").classList.toggle("hidden");
    if (!$("draft-paste-box").classList.contains("hidden")) $("draft-paste-input").focus();
  }
  if (event.target.closest("#draft-paste-apply")) listaApply();
});

document.addEventListener("change", (event) => {
  const s = event.target;
  if (!s.matches?.("[data-lista-duda]")) return;
  const mark = (id, on) => { const i = document.querySelector(`#draft-pool input[value="${id}"]`); if (i && !i.disabled) i.checked = on; };
  if (s.dataset.prev) mark(s.dataset.prev, false);
  // Cada invitado ocupa el próximo lugar libre.
  const id = s.value === "invitado" ? document.querySelector('#draft-pool input[value^="invitado-"]:not(:checked)')?.value || "" : s.value;
  if (id) mark(id, true);
  s.dataset.prev = id;
  draftUpdateCount();
});
