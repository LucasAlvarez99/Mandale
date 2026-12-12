/**
 * Convierte el texto de un CV en un perfil estructurado.
 * 1) Si hay ANTHROPIC_API_KEY, usa un modelo para entenderlo mejor.
 * 2) Si no, o si falla, usa reglas simples. Siempre devuelve la misma forma.
 */

const SKILLS = [
  "JavaScript","TypeScript","Node.js","Express","NestJS","React","Next.js","Vue","Angular","HTML","CSS","Python","Django","Flask","FastAPI",
  "Java","Spring","Kotlin","C#",".NET","PHP","Laravel","Go","Ruby","Rails","SQL","PostgreSQL","MySQL","MongoDB","Redis","Supabase","Firebase",
  "Docker","Kubernetes","AWS","Azure","GCP","Git","GitHub","CI/CD","Linux","REST APIs","GraphQL","Mongoose","Playwright","Jest","Testing",
  "Power BI","Excel","Figma","Scrum","Bootstrap","Tailwind"
];
const ALIAS = { "node": "Node.js", "nodejs": "Node.js", "rest": "REST APIs", "api rest": "REST APIs", "apis rest": "REST APIs", "postgres": "PostgreSQL", "js": "JavaScript", "ts": "TypeScript" };

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function heuristicProfile(text) {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const email = text.match(/[\w.+-]+@[\w-]+\.[\w.-]+/)?.[0] ?? "";
  const phone = text.match(/(\+?\d[\d\s().-]{8,}\d)/)?.[0]?.trim() ?? "";
  const links = [...new Set(text.match(/(?:https?:\/\/)?(?:www\.)?(?:github\.com|linkedin\.com\/in|gitlab\.com)\/[\w./-]+/gi) ?? [])];

  // El nombre suele ser la primera línea corta sin números ni @
  const name = lines.slice(0, 5).find((l) => l.length < 50 && !/[@\d:/]/.test(l) && l.split(" ").length <= 5) ?? "";
  const headline = lines.slice(lines.indexOf(name) + 1, lines.indexOf(name) + 4).find((l) => l.length < 80 && !/[@\d]/.test(l)) ?? "";

  const lower = text.replace(/(?:https?:\/\/)?(?:www\.)?(?:github\.com|linkedin\.com\/in|gitlab\.com)\/[\w./-]+/gi, " ").toLowerCase();
  const found = new Set();
  for (const s of SKILLS) {
    if (new RegExp(`(^|[^\\w])${esc(s.toLowerCase())}($|[^\\w])`).test(lower)) found.add(s);
  }
  for (const [k, v] of Object.entries(ALIAS)) {
    if (new RegExp(`(^|[^\\w.])${esc(k)}($|[^\\w])`).test(lower)) found.add(v);
  }

  // Años de experiencia: "3 años" o rangos 2021 - 2024 / actualidad
  let years = 0;
  const explicit = [...lower.matchAll(/(\d{1,2})\+?\s*(?:años|anos|years)/g)].map((m) => +m[1]).filter((n) => n < 40);
  if (explicit.length) years = Math.max(...explicit);
  else {
    const now = new Date().getFullYear();
    let total = 0;
    for (const m of lower.matchAll(/(20\d{2}|19\d{2})\s*[-–a]\s*(20\d{2}|actualidad|presente|current|present)/g)) {
      const end = /\d/.test(m[2]) ? +m[2] : now;
      total += Math.max(0, end - +m[1]);
    }
    years = Math.min(total, 40);
  }

  const languages = [];
  if (/español|spanish|castellano/i.test(text)) languages.push({ name: "Español", level: "Nativo" });
  const en = text.match(/(?:ingl[eé]s|english)\s*[:\-–(]?\s*([A-Za-z0-9 ]{0,25})/i);
  if (en) languages.push({ name: "Inglés", level: en[1].trim() || "Sin especificar" });

  const roleWords = /(developer|desarrollador|programador|analista|engineer|ingeniero|diseñador|designer|qa|devops|data|soporte)/i;
  const roles = headline && roleWords.test(headline) ? [headline] : [];

  return {
    source: "reglas",
    name, headline, email, phone, links,
    skills: [...found],
    roles,
    yearsExperience: years,
    languages,
    experience: [],
    missing: [!name && "nombre", !email && "email", !phone && "teléfono", !found.size && "herramientas"].filter(Boolean),
  };
}

const PROMPT = `Sos un asistente que lee CVs. Devolvé SOLO un JSON válido, sin texto extra, con esta forma:
{"name":"","headline":"","email":"","phone":"","links":[],"skills":[],"roles":[],"yearsExperience":0,
"languages":[{"name":"","level":""}],"experience":[{"company":"","title":"","from":"","to":"","summary":""}]}
Reglas: usá solo lo que está escrito en el CV. Si un dato no aparece, dejalo vacío o en 0. No inventes. "roles" son los puestos que esta persona podría buscar según su CV.`;

async function llmProfile(text) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": process.env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5",
      max_tokens: 2000,
      system: PROMPT,
      messages: [{ role: "user", content: `CV:\n\n${text.slice(0, 20000)}` }],
    }),
  });
  if (!res.ok) throw new Error(`API ${res.status}`);
  const data = await res.json();
  const raw = data.content?.[0]?.text ?? "";
  const json = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1));
  return { source: "ia", ...json };
}

export async function buildProfile(text) {
  const base = heuristicProfile(text);
  if (!process.env.ANTHROPIC_API_KEY) return base;
  try {
    const ai = await llmProfile(text);
    const missing = ["name", "email", "phone"].filter((k) => !ai[k]).map((k) => ({ name: "nombre", email: "email", phone: "teléfono" }[k]));
    return { ...base, ...ai, email: ai.email || base.email, phone: ai.phone || base.phone, links: ai.links?.length ? ai.links : base.links, missing };
  } catch (e) {
    console.warn("IA no disponible, uso reglas:", e.message);
    return base;
  }
}
