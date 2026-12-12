// Prueba de la extensión contra una página simulada (no toca LinkedIn).
const { chromium } = require("playwright");
const path = require("path");
const root = path.join(__dirname, "..");
const profile = { name: "Lucía Fernández", email: "lucia@mail.com", phone: "+54 9 11 5555-1234", skills: ["Node.js", "Express", "MongoDB", "SQL", "Docker"], roles: ["Backend Developer"], yearsExperience: 4, links: [] };

async function scenario(autoSubmit) {
  const b = await chromium.launch(); const p = await b.newPage();
  const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.addInitScript((prof) => {
    const mem = { profile: prof };
    window.chrome = { storage: { local: { get: (k, cb) => cb({ [k]: mem[k] }), set: (o, cb) => { Object.assign(mem, JSON.parse(JSON.stringify(o))); cb && cb(); } } }, runtime: { onMessage: { addListener() {} } } };
    window.__mem = mem;
  }, profile);
  await p.goto("file://" + path.join(__dirname, "mock.html"));
  await p.addScriptTag({ path: path.join(root, "lib/fill.js") });
  await p.addScriptTag({ path: path.join(root, "content.js") });
  await p.evaluate((a) => window.__mandale.run({ dailyCap: 25, maxPerRun: 10, minMatch: 50, pauseMin: 0, pauseMax: 0, autoSubmit: a }), autoSubmit);
  const out = await p.evaluate(() => ({ sent: window.SENT, run: window.__mem.run, log: (window.__mem.log || []).map((l) => l.kind + ": " + l.text), ext: (window.__mem.external || []).map((e) => e.title), fn: document.querySelector("#fn")?.value }));
  await b.close(); return { ...out, errs };
}
(async () => {
  console.log("--- autoSubmit ON"); console.log(JSON.stringify(await scenario(true), null, 1));
  console.log("--- autoSubmit OFF"); console.log(JSON.stringify(await scenario(false), null, 1));
})();
