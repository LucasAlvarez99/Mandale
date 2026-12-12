/**
 * Motor para completar formularios con los datos del perfil.
 * Regla de oro: si no sabemos una respuesta obligatoria, NO la inventamos: la devolvemos en `unknown`.
 */
(function (root) {
  const strip = (s) =>
    (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

  // LinkedIn repite el texto de la etiqueta ("Phone Phone"): lo deduplicamos.
  function dedupe(t) {
    const h = Math.floor(t.length / 2);
    if (t.length > 3 && t.length % 2 === 1 && t.slice(0, h) === t.slice(h + 1)) return t.slice(0, h);
    const w = t.split(" ");
    if (w.length % 2 === 0 && w.length > 1 && w.slice(0, w.length / 2).join(" ") === w.slice(w.length / 2).join(" "))
      return w.slice(0, w.length / 2).join(" ");
    return t;
  }

  function labelOf(el) {
    const doc = el.ownerDocument;
    let t = "";
    if (el.id) {
      const l = doc.querySelector(`label[for="${root.CSS && CSS.escape ? CSS.escape(el.id) : el.id}"]`);
      if (l) t = l.textContent;
    }
    if (!t) {
      const l = el.closest("label");
      if (l) t = l.textContent;
    }
    if (!t && el.getAttribute("aria-label")) t = el.getAttribute("aria-label");
    if (!t) {
      const g = el.closest("fieldset, [data-test-form-element], .jobs-easy-apply-form-section__grouping");
      const lg = g && g.querySelector("legend, label, .fb-dash-form-element__label");
      if (lg) t = lg.textContent;
    }
    if (!t) t = el.placeholder || el.name || "";
    return dedupe(strip(t.replace(/\*/g, " ")));
  }

  const isRequired = (el) =>
    el.required || el.getAttribute("aria-required") === "true" || /\*/.test((el.closest("div,fieldset") || el).textContent.slice(0, 200));

  const visible = (el) => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);

  /** Devuelve la respuesta para una pregunta, o undefined si no la sabemos. */
  function answerFor(label, ctx) {
    const p = ctx.profile || {};
    // 1) respuestas guardadas por la persona (primero, siempre mandan)
    for (const [k, v] of ctx.answers || []) if (k && label.includes(strip(k))) return v;

    const has = (re) => re.test(label);
    const [first, ...rest] = (p.name || "").trim().split(/\s+/);
    const last = rest.join(" ");

    if (has(/\b(first name|nombre de pila)\b|^nombre$|^nombres?$/)) return first;
    if (has(/\b(last name|surname|apellido)/)) return last;
    if (has(/full name|nombre completo/)) return p.name;
    if (has(/e-?mail|correo/)) return p.email;
    if (has(/country code|codigo de pais|prefijo/)) return undefined;
    if (has(/phone|telefono|celular|mobile|movil/)) return p.phone;
    if (has(/\b(city|ciudad|localidad)\b/)) return p.city;
    if (has(/github/)) return (p.links || []).find((l) => /github/i.test(l));
    if (has(/linkedin/)) return (p.links || []).find((l) => /linkedin/i.test(l));
    if (has(/portfolio|website|sitio web|web personal|pagina web/)) return (p.links || []).find((l) => !/linkedin/i.test(l));
    if (has(/salary|salario|remuneracion|pretension|sueldo|expectativa/)) return p.salary;
    if (has(/notice|disponibilidad|when can you start|cuando podes|incorporacion|start date/)) return p.availability;
    if (has(/english|ingles/)) return p.englishLevel;

    // Años de experiencia: solo respondemos el total o lo que la persona declaró por herramienta
    if (has(/(years|anos).*(experience|experiencia)|experience.*years|experiencia.*anos|how many years/)) {
      const skills = Object.keys(p.skillYears || {});
      const hit = skills.find((s) => label.includes(strip(s)));
      if (hit) return String(p.skillYears[hit]);
      // Solo contestamos el total si la pregunta es genérica. Si nombra algo puntual, no lo sabemos.
      const STOP = new Set("how many years year of experience do you have anos de experiencia cuantos tenes tiene con total in work working professional laboral profesional overall la el en tu your a an the relevant en".split(" "));
      const rest = label.replace(/[^a-z0-9+#. ]/g, " ").split(" ").filter((w) => w && !STOP.has(w));
      if (!rest.length && p.yearsExperience != null) return String(p.yearsExperience);
      return undefined; // años con una herramienta puntual: no lo sabemos, no lo inventamos
    }
    return undefined;
  }

  const setNative = (el, value) => {
    const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    el.dispatchEvent(new Event("blur", { bubbles: true }));
  };

  function pickOption(options, want) {
    const w = strip(want);
    const yes = /^(si|yes|true)$/.test(w), no = /^(no|false)$/.test(w);
    return options.find((o) => {
      const t = strip(o.text);
      if (yes) return /^(si|yes)\b/.test(t);
      if (no) return /^no\b/.test(t);
      return t === w || t.includes(w) || (w.length > 3 && w.includes(t) && t.length > 3);
    });
  }

  /** Completa todos los campos de `container`. */
  function fillForm(container, ctx) {
    const filled = [], unknown = [];
    const unk = (l) => { if (!unknown.includes(l)) unknown.push(l); };
    const done = new Set();

    for (const el of container.querySelectorAll("input, select, textarea")) {
      if (!visible(el) || el.disabled || done.has(el)) continue;
      const type = (el.type || "").toLowerCase();
      if (["hidden", "submit", "button", "checkbox"].includes(type)) {
        if (type === "checkbox" && isRequired(el) && !el.checked) unk(labelOf(el) || "casilla obligatoria");
        continue;
      }
      if (type === "file") { if (isRequired(el) && !el.files.length) unk("adjuntar CV"); continue; }

      if (type === "radio") {
        const name = el.name;
        const group = [...container.querySelectorAll(`input[type=radio]`)].filter((r) => r.name === name);
        group.forEach((r) => done.add(r));
        if (group.some((r) => r.checked)) continue;
        const gl = labelOf(group[0].closest("fieldset") ? group[0].closest("fieldset").querySelector("legend") || group[0] : group[0]) ||
          strip((group[0].closest("fieldset") || {}).textContent || "");
        const q = strip((group[0].closest("fieldset")?.querySelector("legend, span")?.textContent) || gl);
        const ans = answerFor(q, ctx);
        const opt = ans != null && pickOption(group.map((r) => ({ r, text: labelOf(r) })), ans);
        if (opt) { opt.r.click(); filled.push({ label: q, value: ans }); }
        else if (isRequired(group[0])) unk(q);
        continue;
      }

      const label = labelOf(el);
      if (el.tagName === "SELECT") {
        if (el.value && !/select|selecciona|elegi/i.test(el.options[el.selectedIndex]?.text || "")) continue;
        const ans = answerFor(label, ctx);
        const opt = ans != null && pickOption([...el.options].map((o) => ({ o, text: o.text })), ans);
        if (opt) { el.value = opt.o.value; el.dispatchEvent(new Event("change", { bubbles: true })); filled.push({ label, value: ans }); }
        else if (isRequired(el)) unk(label);
        continue;
      }

      if (el.value && el.value.trim()) continue; // ya viene completo (LinkedIn precarga datos)
      const ans = answerFor(label, ctx);
      if (ans != null && String(ans).trim() !== "") { setNative(el, String(ans)); filled.push({ label, value: ans }); }
      else if (isRequired(el)) unk(label);
    }
    return { filled, unknown };
  }

  root.MandaleFill = { strip, labelOf, answerFor, fillForm };
  if (typeof module !== "undefined") module.exports = root.MandaleFill;
})(typeof window !== "undefined" ? window : globalThis);
