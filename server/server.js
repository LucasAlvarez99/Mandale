import express from "express";
import multer from "multer";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { extractText } from "./lib/extract.js";
import { buildProfile } from "./lib/profile.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

// El CV se procesa en memoria y no se guarda en disco.
app.post("/api/parse-cv", upload.single("cv"), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: "Falta el archivo del CV." });
    const text = await extractText(req.file.buffer, req.file.originalname);
    const profile = await buildProfile(text);
    res.json({ profile });
  } catch (e) {
    res.status(e.status || 500).json({ error: e.status ? e.message : "No pudimos leer el CV. Probá con otro archivo." });
    if (!e.status) console.error(e);
  }
});

app.get("/api/health", (_req, res) => res.json({ ok: true }));

// Sirve la página desde la carpeta de arriba
app.use(express.static(path.join(__dirname, "..")));

app.use((err, _req, res, _next) => {
  if (err.code === "LIMIT_FILE_SIZE") return res.status(413).json({ error: "El archivo pesa más de 5 MB." });
  res.status(500).json({ error: "Algo salió mal." });
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`Mandale en http://localhost:${port}`));
