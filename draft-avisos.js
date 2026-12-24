// =====================================================================
// Avisos animados del draft: cada elección aparece arriba de la pantalla
// de los demás. Se carga antes que draft.js, que avisa los cambios.
// =====================================================================
const avisos = { queue: [], showing: false, picked: {}, title: document.title };

function draftJustPicked(id) {
  return Date.now() - (avisos.picked[id] || 0) < 900;
}

// Compara el draft de antes con el que llegó y arma los avisos.
function draftAnnounce(before, after) {
  if (before.status === "cancelled" || before === after) return;
  const n = before.picks.length;
  if (after.status === "cancelled") { avisoPush({ text: "Se canceló el draft" }); return; }
  if (after.picks.length === n) {
    const now = (after.confirmed || []).filter((t) => !before.confirmed?.includes(t));
    if (!now.length) return;
    if (after.confirmed.length === 2) avisoPush({ text: "Equipos confirmados", name: "Ya están las imágenes" });
    else if (draft.team !== now[0]) avisoPush({ team: now[0], text: "Equipo confirmado", name: draftTeamName(now[0]) });
    return;
  }
  after.picks.slice(n).forEach((id, i) => {
    const t = draftTurn(after.first_team, n + i), p = byId(id);
    avisos.picked[id] = Date.now();
    if (!p) return;
    avisoPush({ id, team: t, player: p, text: draft.team === t ? "Elegiste a" : `${draftTeamName(t)} eligió a`, name: p.nickname });
  });
  const cur = draftCurrent(after), prev = draftCurrent(before);
  if (after.status === "done") avisoPush({ text: "Draft terminado", name: draft.team ? "Armá tu formación" : "A armar los equipos" });
  else if (draft.team && cur.team === draft.team && prev?.team !== draft.team) {
    const last = avisos.queue[avisos.queue.length - 1] || avisos.current;
    if (last) last.turn = true;
    navigator.vibrate?.([90, 60, 90]);
  }
}

function avisoPush(aviso) {
  avisos.queue.push(aviso);
  if (avisos.queue.length > 3) avisos.queue.splice(0, avisos.queue.length - 3); // no acumular
  if (!avisos.showing) avisoNext();
}

function avisoNext() {
  let box = document.getElementById("draft-aviso");
  const a = avisos.current = avisos.queue.shift();
  if (!a) { avisos.showing = false; box?.replaceChildren(); return; }
  avisos.showing = true;
  // A quien está en otra sección y no es capitán no se lo interrumpe.
  if (!draft.team && !document.getElementById("draft")?.classList.contains("active")) { avisoNext(); return; }
  if (!box) {
    box = document.createElement("div");
    box.id = "draft-aviso";
    box.setAttribute("role", "status");
    document.body.append(box);
  }
  // El turno se agrega un instante después, cuando ya se sabe a quién le toca.
  setTimeout(() => {
    box.innerHTML = `
      <div class="aviso ${a.team ? `aviso-${a.team}` : ""}">
        ${a.player ? `<div class="aviso-card">${fifaCard(a.player, { interactive: false })}</div>` : ""}
        <div class="aviso-text"><p>${a.text}</p>${a.name ? `<strong>${a.player ? cardName(a.player) : a.name}</strong>` : ""}${a.turn ? `<em>Ahora te toca a vos</em>` : ""}</div>
      </div>`;
    const wait = avisos.queue.length ? 1500 : a.turn ? 4200 : 3200;
    setTimeout(() => box.firstElementChild?.classList.add("out"), wait);
    setTimeout(avisoNext, wait + 260);
  }, 0);
}

function draftUpdateTitle(myTurn) {
  document.title = myTurn ? `Te toca elegir - ${avisos.title}` : avisos.title;
}
