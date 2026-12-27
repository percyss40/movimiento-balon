// =====================================================================
// Moneda del draft, a pantalla completa. La ven el admin al crearlo y
// los capitanes y quienes miran, al entrar, mientras no haya elecciones.
// El resultado ya viene sorteado de la base: acá solo se muestra.
// Se carga antes que draft.js.
// =====================================================================
const moneda = { id: null, seen: {}, timers: [] };

function monedaSeen(id) {
  if (moneda.seen[id]) return true;
  try { return Boolean(sessionStorage.getItem(`mb-moneda-${id}`)); } catch { return false; }
}

// Se llama cada vez que se dibuja el draft.
function monedaCheck(row) {
  if (moneda.id && (moneda.id !== row.id || row.picks.length || row.status !== "picking")) monedaClose();
  if (row.status !== "picking" || row.picks.length || moneda.id || monedaSeen(row.id)) return;
  if (draftNoCoin(row)) return; // no hubo sorteo
  if (!$("draft").classList.contains("active")) return;
  monedaShow(row);
}

function monedaShow(row) {
  const t = row.first_team, cap = draftCaptain(draftCapId(row, t));
  moneda.id = row.id;
  moneda.seen[row.id] = true;
  try { sessionStorage.setItem(`mb-moneda-${row.id}`, "1"); } catch {}
  moneda.focus = document.activeElement;
  const face = (side, name) => `<div class="moneda-face moneda-${side}"><img src="assets/logo/movimiento-balon.webp" alt=""><b>${name}</b></div>`;
  const box = document.createElement("div");
  box.id = "moneda";
  box.className = `moneda gana-${t}`;
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "true");
  box.setAttribute("aria-label", `La moneda eligió a ${draftTeamName(t)}`);
  box.innerHTML = `
    <div class="moneda-wipe"></div>
    <p class="moneda-intro">¿Quién elige primero?</p>
    <div class="moneda-stage">
      <div class="moneda-jump"><div class="moneda-coin">
        ${[-5, -3, -1, 1, 3, 5].map((z) => `<i style="transform:translateZ(${z}px)"></i>`).join("")}
        ${face("A", "Blanco")}${face("B", "Negro")}
      </div></div>
      <div class="moneda-shadow"></div>
    </div>
    <div class="moneda-result">
      <p>Arranca</p>
      <strong>${draftTeamName(t)}</strong>
      <span>${draft.team === t ? "Elegís primero" : `Elige primero ${cap ? escapeText(cap.id ? cardName(cap) : cap.nickname) : ""}`}</span>
      <button class="btn" type="button" id="moneda-ok">Ir al draft</button>
    </div>`;
  document.body.append(box);
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  moneda.timers = [
    setTimeout(() => navigator.vibrate?.(60), still ? 0 : 3000),
    setTimeout(() => $("moneda-ok")?.focus({ preventScroll: true }), still ? 0 : 3500),
    setTimeout(monedaClose, 12000)
  ];
}

function monedaClose() {
  moneda.timers.forEach(clearTimeout);
  moneda.id = null;
  document.getElementById("moneda")?.remove();
  if (moneda.focus?.isConnected) moneda.focus.focus({ preventScroll: true });
}

document.addEventListener("click", (event) => { if (event.target.closest("#moneda")) monedaClose(); });
document.addEventListener("keydown", (event) => {
  if (!moneda.id) return;
  if (event.key === "Escape") monedaClose();
  if (event.key === "Tab") { event.preventDefault(); $("moneda-ok")?.focus(); }
});
