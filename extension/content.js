/**
 * Corre dentro de la página de empleos de LinkedIn, en la sesión de la propia persona.
 * - Solo arranca cuando la persona toca "Empezar" en el popup.
 * - Se detiene ante cualquier duda: pregunta sin respuesta, verificación, captcha o error.
 * - Las postulaciones de sitios externos no se completan: se guardan en una lista con el link.
 *
 * Los selectores de LinkedIn cambian seguido: están todos juntos en SEL para poder ajustarlos.
 */
(function () {
  const F = window.MandaleFill;
  const SEL = {
    cards: "li[data-occludable-job-id], li.jobs-search-results__list-item, li.scaffold-layout__list-item",
    cardLink: "a.job-card-container__link, a.job-card-list__title, a[href*='/jobs/view/']",
    details: ".jobs-search__job-details, .jobs-details, #job-details, .job-view-layout",
    title: ".job-details-jobs-unified-top-card__job-title, .jobs-unified-top-card__job-title, h1, h2",
    company: ".job-details-jobs-unified-top-card__company-name, .jobs-unified-top-card__company-name",
    applyBtn: "button.jobs-apply-button, .jobs-apply-button--top-card button, button[aria-label*='Easy Apply' i], button[aria-label*='sencilla' i], a.jobs-apply-button",
    modal: ".jobs-easy-apply-modal, div[role='dialog'][aria-labelledby*='easy-apply' i], .artdeco-modal",
    dismiss: "button[aria-label='Dismiss'], button[aria-label='Descartar'], button.artdeco-modal__dismiss",
    discard: "button[data-control-name='discard_application_confirm_btn'], button[data-test-dialog-primary-btn]",
  };
  const TXT = {
    easy: /easy apply|solicitud sencilla|postulaci[oó]n sencilla|solicitar f[aá]cilmente/i,
    next: /^(next|continue|siguiente|continuar)/i,
    review: /^(review|revisar)/i,
    submit: /^(submit|enviar solicitud|enviar postulaci|postularme|enviar)/i,
    applied: /\b(applied|postulado|solicitud enviada|ya te postulaste)\b/i,
    sent: /application sent|solicitud enviada|postulaci[oó]n enviada|your application was sent/i,
  };

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const rand = (a, b) => a + Math.random() * (b - a);
  const store = {
    get: (k) => new Promise((r) => chrome.storage.local.get(k, (v) => r(v[k]))),
    set: (k, v) => new Promise((r) => chrome.storage.local.set({ [k]: v }, r)),
  };
  let stopFlag = false;

  async function log(kind, text, extra = {}) {
    const arr = (await store.get("log")) || [];
    arr.unshift({ t: Date.now(), kind, text, ...extra });
    await store.set("log", arr.slice(0, 80));
  }
  async function setRun(patch) {
    const cur = (await store.get("run")) || {};
    await store.set("run", { ...cur, ...patch });
  }

  async function waitFor(fn, ms = 8000, step = 150) {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if (stopFlag) return null;
      const v = fn();
      if (v) return v;
      await sleep(step);
    }
    return null;
  }

  const textOf = (b) => (b.getAttribute("aria-label") || b.textContent || "").trim();
  const findBtn = (root, re) => [...root.querySelectorAll("button")].find((b) => !b.disabled && re.test(textOf(b)));

  function blocked() {
    if (/checkpoint|authwall|challenge|uas\/login/i.test(location.href)) return "LinkedIn pidió verificar tu cuenta.";
    if (document.querySelector("iframe[src*='captcha' i], #captcha-internal, .captcha-container")) return "Apareció un captcha.";
    return null;
  }

  function relevance(profile, titleText, descText) {
    const t = F.strip(titleText), d = F.strip(descText);
    const roleHit = (profile.roles || []).some((r) => {
      const words = F.strip(r).split(" ").filter((w) => w.length > 3);
      return words.length && words.some((w) => t.includes(w));
    });
    const found = (profile.skills || []).filter((s) => F.strip(s).length > 1 && d.includes(F.strip(s))).length;
    return Math.round(Math.min(100, (roleHit ? 45 : 0) + 55 * Math.min(1, found / 3)));
  }

  async function easyApply(job, ctx, opts) {
    if (!(await waitFor(() => document.querySelector(SEL.modal), 7000))) return { status: "skip", why: "No se abrió el formulario." };
    let lastErr = "";

    for (let step = 0; step < 14; step++) {
      if (stopFlag) return { status: "stopped" };
      const b = blocked(); if (b) return { status: "halt", why: b };
      await sleep(rand(400, 900));
      const modal = document.querySelector(SEL.modal); // se vuelve a buscar en cada paso: LinkedIn puede rehacer el DOM
      if (!modal) return { status: "help", why: "Se cerró el formulario.", unknown: [] };
      const { filled, unknown } = F.fillForm(modal, ctx);
      job.filled = (job.filled || 0) + filled.length;
      await sleep(rand(300, 700));

      if (unknown.length) return { status: "help", why: "Faltan respuestas", unknown };

      const submit = findBtn(modal, TXT.submit);
      if (submit) {
        if (!opts.autoSubmit) return { status: "ready", why: "Todo completo. Revisalo y tocá Enviar vos." };
        await sleep(rand(600, 1400));
        submit.click();
        const ok = await waitFor(() => TXT.sent.test(document.body.textContent), 9000);
        const d = document.querySelector(SEL.dismiss); if (d) d.click();
        return ok ? { status: "sent" } : { status: "help", why: "No pudimos confirmar el envío.", unknown: [] };
      }
      const next = findBtn(modal, TXT.review) || findBtn(modal, TXT.next);
      if (!next) return { status: "help", why: "No encontramos el botón para seguir.", unknown: [] };
      next.click();
      await sleep(rand(700, 1300));
      // Si LinkedIn marcó errores de validación, no insistimos
      const err = modal.querySelector(".artdeco-inline-feedback--error, [data-test-form-element-error-messages]");
      const errTxt = err ? err.textContent.trim() : "";
      if (errTxt && errTxt === lastErr) return { status: "help", why: "El formulario marcó un error.", unknown: [] };
      lastErr = errTxt;
    }
    return { status: "help", why: "El formulario tiene demasiados pasos.", unknown: [] };
  }

  async function run(opts) {
    stopFlag = false;
    const profile = await store.get("profile");
    if (!profile) { await setRun({ state: "idle", message: "Primero cargá tu perfil." }); return; }
    const answers = ((await store.get("answers")) || "")
      .split("\n").map((l) => l.split("=")).filter((p) => p.length >= 2).map(([k, ...v]) => [F.strip(k), v.join("=").trim()]);
    const ctx = { profile, answers };
    const today = new Date().toISOString().slice(0, 10);
    let stats = (await store.get("stats")) || {};
    if (stats.date !== today) stats = { date: today, sent: 0 };

    await setRun({ state: "running", message: "Buscando ofertas…", unknown: [], startedAt: Date.now() });
    const cards = [...document.querySelectorAll(SEL.cards)];
    if (!cards.length) { await setRun({ state: "idle", message: "No veo ofertas en esta página. Abrí una búsqueda de empleos." }); return; }

    let done = 0;
    for (const card of cards) {
      if (stopFlag) break;
      const b = blocked(); if (b) { await setRun({ state: "halted", message: b }); await log("halt", b); return; }
      if (stats.sent >= opts.dailyCap) { await setRun({ state: "idle", message: `Llegaste al tope de hoy (${opts.dailyCap}). Seguimos mañana.` }); return; }
      if (done >= opts.maxPerRun) break;

      card.scrollIntoView({ block: "center" });
      (card.querySelector(SEL.cardLink) || card).click();
      const details = await waitFor(() => document.querySelector(SEL.details), 8000);
      await sleep(rand(900, 1700));
      if (!details) continue;

      const title = (details.querySelector(SEL.title)?.textContent || card.textContent).trim().split("\n")[0].trim();
      const company = (document.querySelector(SEL.company)?.textContent || "").trim();
      const job = { title, company, url: location.href };
      await setRun({ message: `Mirando: ${title}` });

      if (TXT.applied.test(details.textContent.slice(0, 1500))) { await log("skip", `${title}: ya te postulaste`); continue; }
      const score = relevance(profile, title, details.textContent);
      job.score = score;
      if (score < opts.minMatch) { await log("skip", `${title}: match ${score}% (menos que ${opts.minMatch}%)`); continue; }

      const btn = [...details.querySelectorAll(SEL.applyBtn)].find((x) => x.offsetParent);
      if (!btn) { await log("skip", `${title}: sin botón de postulación`); continue; }
      if (!TXT.easy.test(textOf(btn)) || btn.tagName === "A") {
        const ext = (await store.get("external")) || [];
        if (!ext.some((e) => e.url === job.url)) ext.unshift({ ...job, t: Date.now() });
        await store.set("external", ext.slice(0, 100));
        await log("external", `${title} · ${company}: postulación en sitio de la empresa (guardada en la lista)`);
        continue;
      }

      btn.click();
      const res = await easyApply(job, ctx, opts);
      if (res.status === "sent") {
        stats.sent++; done++; await store.set("stats", stats);
        await log("sent", `${title} · ${company}`);
        await setRun({ sent: stats.sent });
      } else if (res.status === "stopped") {
        break;
      } else if (res.status === "skip") {
        await log("skip", `${title}: ${res.why}`);
      } else {
        // help / ready / halt: dejamos el formulario abierto para que la persona lo resuelva
        await log(res.status, `${title}: ${res.why}${res.unknown?.length ? " → " + res.unknown.join("; ") : ""}`);
        await setRun({ state: res.status === "ready" ? "ready" : "help", message: res.why, unknown: res.unknown || [], job });
        return;
      }
      // Pausa humana entre postulaciones
      const wait = Math.round(rand(opts.pauseMin, opts.pauseMax));
      for (let s = wait; s > 0 && !stopFlag; s--) { await setRun({ message: `Próxima en ${s}s` }); await sleep(1000); }
    }
    await setRun({ state: "idle", message: stopFlag ? "Detenido." : `Listo: ${done} enviadas en esta tanda.` });
  }

  chrome.runtime.onMessage.addListener((msg, _s, reply) => {
    if (msg.type === "START") { run(msg.opts); reply({ ok: true }); }
    if (msg.type === "STOP") { stopFlag = true; reply({ ok: true }); }
    return true;
  });
  window.__mandale = { run, SEL, TXT };
})();
