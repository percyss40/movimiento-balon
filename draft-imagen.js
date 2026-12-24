// =====================================================================
// Imagen de cada equipo para mandar al grupo (PNG de 1080 x 1350).
// Sale con la formación que confirmó cada capitán. Se carga antes que draft.js.
// =====================================================================
const equipoImg = { key: "", A: null, B: null, loading: false, error: false, note: "" };

function equipoLoadImg(src) {
  return new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
}

function equipoLoadPhoto(src) {
  const load = (url) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
  return load(optimizedSrc(src)).catch(() => load(src)).catch(() => null);
}

// Carta especial: mismo fondo y frente que en la página, recortados a la altura de la imagen.
function equipoCardEspecial(ctx, p, photo, arte, c, x, y, w) {
  const h = w / 0.8, full = w / 0.7;
  ctx.save();
  ctx.translate(x - w / 2, y - h / 2);
  ctx.beginPath(); ctx.rect(-w * 0.2, -w * 0.2, w * 1.4, h + w * 0.2); ctx.clip();
  ctx.shadowColor = "rgba(0,0,0,.4)"; ctx.shadowBlur = w * 0.1; ctx.shadowOffsetY = w * 0.04;
  if (arte.fondo) ctx.drawImage(arte.fondo, 0, 0, w, full);
  ctx.shadowColor = "transparent";
  const f = c.arte.foto || [34, 7, 60, 52];
  const px = w * f[0] / 100, py = full * f[1] / 100, pw = w * f[2] / 100, ph = full * f[3] / 100;
  if (photo) {
    const tmp = document.createElement("canvas"); tmp.width = Math.ceil(pw); tmp.height = Math.ceil(ph);
    const t = tmp.getContext("2d");
    const r = Math.max(pw / photo.width, ph / photo.height), sw = pw / r, sh = ph / r;
    const focus = (p.photoFocus || "center 22%").match(/([\d.]+)%\s*$/), fy = focus ? Number(focus[1]) / 100 : 0.22;
    t.drawImage(photo, (photo.width - sw) / 2, (photo.height - sh) * fy, sw, sh, 0, 0, pw, ph);
    t.globalCompositeOperation = "destination-in";
    const g = t.createLinearGradient(0, ph * 0.72, 0, ph); g.addColorStop(0, "#000"); g.addColorStop(1, "transparent");
    t.fillStyle = g; t.fillRect(0, 0, pw + 1, ph + 1);
    ctx.drawImage(tmp, px, py);
  } else {
    ctx.fillStyle = c.arte.texto; ctx.textAlign = "center"; ctx.font = `900 extra-condensed ${w * 0.3}px Archivo`;
    ctx.fillText(initials(p.nickname), px + pw / 2, py + ph * 0.62);
  }
  if (arte.frente) ctx.drawImage(arte.frente, 0, 0, w, full);
  ctx.fillStyle = c.arte.texto; ctx.textAlign = "center";
  ctx.font = `900 extra-condensed ${w * 0.25}px Archivo`; ctx.fillText(mediaCarta(p), w * 0.19, h * 0.27);
  ctx.font = `800 ${w * 0.08}px Archivo`; ctx.fillText(voteIsKeeper(p) ? "ARQ" : "JUG", w * 0.19, h * 0.355);
  if (arte.insignia) {
    if (arte.logo) {
      ctx.save();
      ctx.beginPath(); ctx.arc(w * .19, h * .46, w * .08, 0, 2 * Math.PI); ctx.clip();
      ctx.drawImage(arte.logo, w * .11, h * .46 - w * .08, w * .16, w * .16);
      ctx.restore();
    }
  } else {
    ctx.fillRect(w * 0.09, h * 0.39, w * 0.2, h * 0.1);
    ctx.fillStyle = c.arte.placa; ctx.font = `900 extra-condensed ${w * 0.115}px Archivo`; ctx.fillText(cartaTexto(c.suma), w * 0.19, h * 0.473);
  }
  ctx.fillStyle = c.arte.texto;
  const name = cardName(p).toUpperCase();
  let size = w * 0.17;
  do { ctx.font = `900 extra-condensed ${size}px Archivo`; size -= 1; } while (ctx.measureText(name).width > w * 0.78 && size > 8);
  ctx.fillText(name, w / 2, h * 0.885);
  ctx.restore();
}

function equipoCard(ctx, p, photo, x, y, w, arte) {
  const tipo = cartaActiva(p.id)?.tipo;
  if (tipo && arte?.[tipo]) { equipoCardEspecial(ctx, p, photo, arte[tipo], CARTAS[tipo], x, y, w); return; }
  const h = w / 0.8, tone = cardVisualClass(p);
  const [c1, c2, fg] = { guest: ["#e3e4df", "#8b8f88", "#111"], legend: ["#3b8a52", "#123220", "#f6f0d6"], silver: ["#f6f7f3", "#b3b6ae", "#1d1f1b"] }[tone] || ["#f4e6b0", "#c79f48", "#2b2213"];
  ctx.save();
  ctx.translate(x - w / 2, y - h / 2);
  ctx.shadowColor = "rgba(0,0,0,.4)"; ctx.shadowBlur = w * 0.1; ctx.shadowOffsetY = w * 0.04;
  ctx.beginPath();
  [[0, .05], [.09, 0], [.91, 0], [1, .05], [1, .9], [.5, 1], [0, .9]].forEach(([a, b], i) => ctx[i ? "lineTo" : "moveTo"](a * w, b * h));
  ctx.closePath();
  const g = ctx.createLinearGradient(0, 0, w * 0.4, h);
  g.addColorStop(0, c1); g.addColorStop(1, c2);
  ctx.fillStyle = g; ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.clip();
  const px = w * 0.36, py = h * 0.06, pw = w * 0.6, ph = h * 0.68;
  if (photo) {
    const r = Math.max(pw / photo.width, ph / photo.height), sw = pw / r, sh = ph / r;
    const focus = (p.photoFocus || "center 22%").match(/([\d.]+)%\s*$/), fy = focus ? Number(focus[1]) / 100 : 0.22;
    ctx.drawImage(photo, (photo.width - sw) / 2, (photo.height - sh) * fy, sw, sh, px, py, pw, ph);
  } else {
    ctx.fillStyle = fg; ctx.globalAlpha = 0.5; ctx.textAlign = "center";
    ctx.font = `900 extra-condensed ${w * 0.3}px Archivo`;
    ctx.fillText(initials(p.nickname), px + pw / 2, py + ph * 0.62); ctx.globalAlpha = 1;
  }
  ctx.fillStyle = fg; ctx.textAlign = "center";
  ctx.font = `900 extra-condensed ${w * 0.27}px Archivo`;
  ctx.fillText(mediaCarta(p), w * 0.19, h * 0.27);
  ctx.font = `800 ${w * 0.085}px Archivo`;
  ctx.fillText(p.guest ? "INV" : voteIsKeeper(p) ? "ARQ" : "JUG", w * 0.19, h * 0.36);
  // nombre
  ctx.fillStyle = c2; ctx.fillRect(0, h * 0.7, w, h * 0.3);
  ctx.fillStyle = fg;
  const name = cardName(p).toUpperCase();
  let size = w * 0.17;
  do { ctx.font = `900 extra-condensed ${size}px Archivo`; size -= 1; } while (ctx.measureText(name).width > w * 0.9 && size > 8);
  ctx.fillText(name, w / 2, h * 0.845);
  ctx.restore();
}

function equipoPitch(ctx, x, y, w, h) {
  for (let i = 0; i < 8; i++) { ctx.fillStyle = i % 2 ? "#2f7342" : "#2b6a3c"; ctx.fillRect(x, y + (h / 8) * i, w, h / 8 + 1); }
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = 4;
  ctx.strokeRect(x + 28, y - 10, w - 56, h - 18);
  ctx.beginPath(); ctx.arc(x + w / 2, y, 130, 0, Math.PI); ctx.stroke();
  ctx.strokeRect(x + w * 0.27, y + h - 178, w * 0.46, 150);
  ctx.restore();
}

async function equipoDraw(row, t) {
  const W = 1080, H = 1350, canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  const white = t === "A", bg = white ? "#fff" : "#000", ink = white ? "#000" : "#fff";
  const players = draftTeams(row)[t].map(byId).filter(Boolean);
  const [logo, ...photos] = await Promise.all([equipoLoadPhoto("assets/logo/movimiento-balon.webp"), ...players.map((p) => (p.photo ? equipoLoadPhoto(p.photo) : null))]);
  const photo = Object.fromEntries(players.map((p, i) => [p.id, photos[i]]));
  const arte = {};
  await Promise.all([...new Set(players.map((p) => cartaActiva(p.id)?.tipo).filter(Boolean))].map(async (tipo) => {
    const a = CARTAS[tipo].arte;
    const [fondo, frente] = await Promise.all([equipoLoadImg(a.fondo), a.frente ? equipoLoadImg(a.frente) : null]);
    if (fondo) arte[tipo] = { fondo, frente, logo, insignia: CARTAS_IF.includes(tipo) };
  }));

  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = ink; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  ctx.font = "900 extra-condensed 190px Archivo"; ctx.fillText(draftTeamName(t), 56, 174);
  const lineup = canchaLineup(t), subs = players.filter((p) => !lineup.s.includes(p.id));
  ctx.font = "700 34px Archivo";
  const cap = byId(white ? row.captain_a : row.captain_b);
  ctx.fillText(`Capitán: ${cap ? cardName(cap) : ""}. Formación: ${lineup.f}`, 60, 258);
  ctx.textAlign = "right";
  ctx.font = "900 extra-condensed 150px Archivo"; ctx.fillText(avg(players.map(mediaCarta)), W - 200, 174);
  ctx.font = "700 34px Archivo"; ctx.fillText("Media", W - 200, 258);
  if (logo) {
    ctx.save();
    ctx.beginPath(); ctx.arc(W - 111, 122, 58, 0, Math.PI * 2); ctx.clip();
    ctx.drawImage(logo, W - 176, 57, 130, 130);
    ctx.restore();
  }

  const top = 290, h = H - top;
  equipoPitch(ctx, 0, top, W, h);
  canchaSlots(lineup.f).forEach((s, i) => {
    const p = byId(lineup.s[i]);
    if (p) equipoCard(ctx, p, photo[p.id], s.l * W, top + h - 130 - (s.d - 0.12) * h * 0.96, 184, arte);
  });
  if (subs.length) {
    ctx.fillStyle = "#fff"; ctx.textAlign = "left"; ctx.font = "700 26px Archivo";
    ctx.fillText(`Suplentes: ${subs.map(cardName).join(", ")}`, 44, H - 44, W * 0.36);
  }
  return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("sin imagen"))), "image/png"));
}

async function equipoBuild(key) {
  equipoImg.loading = true;
  const row = draft.row;
  try {
    await Promise.all(["900 extra-condensed 100px Archivo", "800 30px Archivo", "700 30px Archivo"].map((f) => document.fonts.load(f)));
    const blobs = { A: await equipoDraw(row, "A"), B: await equipoDraw(row, "B") };
    for (const t of ["A", "B"]) {
      if (equipoImg[t]) URL.revokeObjectURL(equipoImg[t].url);
      equipoImg[t] = { blob: blobs[t], url: URL.createObjectURL(blobs[t]) };
    }
    equipoImg.error = false;
  } catch (e) { console.error(e); equipoImg.error = true; }
  equipoImg.key = key;
  equipoImg.loading = false;
  renderDraft();
}

function equipoFile(t) {
  return new File([equipoImg[t].blob], `equipo-${t === "A" ? "blanco" : "negro"}.png`, { type: "image/png" });
}

function renderDraftImages() {
  const row = draft.row;
  if (!draftReady()) return "";
  const key = JSON.stringify([row.id, row.picks, canchaLineup("A"), canchaLineup("B"), draftTeams(row).A.concat(draftTeams(row).B).map((id) => { const p = byId(id); return p && [mediaCarta(p), cartaActiva(id)?.tipo, p.photo, p.nickname]; })]);
  if (key !== equipoImg.key && !equipoImg.loading) setTimeout(() => { if (!equipoImg.loading && draftReady()) equipoBuild(key); }, 0);
  const ready = equipoImg.A && equipoImg.key.includes(row.id);
  if (!ready) return `<section class="equipo-imgs"><h3 class="draft-subtitle">Imágenes para el grupo</h3><p class="muted">${equipoImg.error ? "No se pudieron armar las imágenes. Recargá la página." : "Armando las imágenes…"}</p></section>`;
  let share = false;
  try { share = Boolean(navigator.canShare?.({ files: [equipoFile("A")] })); } catch {}
  const one = (t) => `
    <figure class="equipo-img">
      <img src="${equipoImg[t].url}" alt="Equipo ${draftTeamName(t)}: ${draftTeams(row)[t].map((id) => byId(id)?.nickname).join(", ")}" width="1080" height="1350">
      <figcaption>
        <button class="btn small" type="button" data-equipo-copy="${t}">Copiar imagen</button>
        ${share ? `<button class="btn btn-line small" type="button" data-equipo-share="${t}">Compartir</button>` : ""}
        <a class="btn btn-line small" href="${equipoImg[t].url}" download="equipo-${t === "A" ? "blanco" : "negro"}.png">Descargar</a>
      </figcaption>
    </figure>`;
  return `
    <section class="equipo-imgs">
      <h3 class="draft-subtitle">Imágenes para el grupo</h3>
      <p class="hint">Copiá cada una y pegala en WhatsApp.${share ? " En el celular también podés compartir las dos juntas." : ""}</p>
      ${share ? `<button class="btn" type="button" data-equipo-share="AB">Compartir las dos</button>` : ""}
      ${equipoImg.note ? `<p class="vote-msg" role="status">${equipoImg.note}</p>` : ""}
      <div class="equipo-grid">${one("A")}${one("B")}</div>
    </section>`;
}

document.addEventListener("click", async (event) => {
  const copy = event.target.closest("[data-equipo-copy]");
  if (copy) {
    const t = copy.dataset.equipoCopy;
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": equipoImg[t].blob })]);
      equipoImg.note = "";
      copy.textContent = "Copiada";
      setTimeout(() => { copy.textContent = "Copiar imagen"; }, 2500);
    } catch (e) {
      console.error(e);
      equipoImg.note = "Este navegador no deja copiar imágenes. Usá Descargar, o mantené apretada la imagen para copiarla.";
      renderDraft();
    }
    return;
  }
  const share = event.target.closest("[data-equipo-share]");
  if (share) {
    try { await navigator.share({ files: [...share.dataset.equipoShare].map(equipoFile) }); }
    catch (e) { if (e.name !== "AbortError") { equipoImg.note = "No se pudo compartir. Probá con Copiar o Descargar."; renderDraft(); } }
  }
});
