const $ = (s) => document.querySelector(s);
const get = (k) => new Promise((r) => chrome.storage.local.get(k, (v) => r(v[k])));
const set = (o) => new Promise((r) => chrome.storage.local.set(o, r));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const FIELDS = ["dailyCap", "maxPerRun", "minMatch", "pauseMin", "pauseMax"];

async function init() {
  const s = (await get("settings")) || {};
  FIELDS.forEach((f) => { if (s[f] != null) $("#" + f).value = s[f]; });
  $("#autoSubmit").checked = !!s.autoSubmit;
  $("#answers").value = (await get("answers")) || "";
  const p = await get("profile");
  if (p) { $("#profile").value = JSON.stringify(p, null, 2); $("#profileBox").open = false; }
  render();
  setInterval(render, 1000);
}

function readOpts() {
  const o = {};
  FIELDS.forEach((f) => (o[f] = Math.max(0, +$("#" + f).value || 0)));
  o.pauseMax = Math.max(o.pauseMax, o.pauseMin);
  o.autoSubmit = $("#autoSubmit").checked;
  return o;
}

async function render() {
  const [run, log, ext, stats, p] = await Promise.all([get("run"), get("log"), get("external"), get("stats"), get("profile")]);
  const st = $("#status"), state = run?.state || "idle";
  st.className = "msg " + ({ running: "ok", ready: "warn", help: "warn", halted: "bad" }[state] || "");
  st.textContent = run?.message || "Abrí una búsqueda de empleos en LinkedIn y tocá Empezar.";
  $("#start").hidden = state === "running";
  $("#stop").hidden = state !== "running";
  $("#unknown").innerHTML = run?.unknown?.length
    ? `<small>Te falta responder (el formulario quedó abierto en LinkedIn):</small><ul>${run.unknown.map((u) => `<li class="help">• ${esc(u)}</li>`).join("")}</ul><small>Completalo vos en LinkedIn, o agregá la respuesta en "Respuestas guardadas" para la próxima.</small>`
    : "";
  const today = new Date().toISOString().slice(0, 10);
  $("#today").textContent = `Hoy: ${stats?.date === today ? stats.sent : 0} enviadas`;
  $("#profStatus").textContent = p ? `Perfil guardado: ${p.name || "sin nombre"}` : "Todavía no cargaste tu perfil.";
  $("#log").innerHTML = (log || []).slice(0, 25).map((l) => `<li class="${l.kind}">${new Date(l.t).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" })} · ${esc(l.text)}</li>`).join("") || "<small>Todavía no hay nada.</small>";
  $("#extN").textContent = ext?.length ? `(${ext.length})` : "";
  $("#ext").innerHTML = (ext || []).map((e) => `<li><a href="${esc(e.url)}" target="_blank" rel="noopener">${esc(e.title)}</a> <small>${esc(e.company)}</small></li>`).join("") || "<small>Ninguna por ahora.</small>";
}

$("#saveProfile").onclick = async () => {
  try {
    const p = JSON.parse($("#profile").value);
    if (!p || typeof p !== "object" || !p.name) throw new Error("Falta el nombre");
    await set({ profile: p });
    $("#profStatus").textContent = "Guardado.";
  } catch (e) { $("#profStatus").textContent = "Ese texto no es un perfil válido. Copialo de nuevo desde la web."; }
};
$("#saveAnswers").onclick = async () => { await set({ answers: $("#answers").value }); };
[...FIELDS, "autoSubmit"].forEach((f) => $("#" + f).addEventListener("change", () => set({ settings: readOpts() })));

async function toTab(msg) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !/^https:\/\/www\.linkedin\.com\/jobs\//.test(tab.url || "")) {
    await set({ run: { state: "idle", message: "Abrí linkedin.com/jobs en esta pestaña y probá de nuevo." } });
    return;
  }
  try { await chrome.tabs.sendMessage(tab.id, msg); }
  catch { await set({ run: { state: "idle", message: "Recargá la página de LinkedIn y probá de nuevo." } }); }
}
$("#start").onclick = async () => { await set({ settings: readOpts(), run: { state: "running", message: "Arrancando…" } }); toTab({ type: "START", opts: readOpts() }); };
$("#stop").onclick = () => toTab({ type: "STOP" });
init();
