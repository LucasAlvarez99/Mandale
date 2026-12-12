import pdf from "pdf-parse/lib/pdf-parse.js";
import mammoth from "mammoth";

/** Devuelve el texto plano de un CV en PDF o DOCX. */
export async function extractText(buffer, filename = "") {
  const name = filename.toLowerCase();
  let text = "";
  if (name.endsWith(".pdf") || buffer.subarray(0, 4).toString() === "%PDF") {
    text = (await pdf(buffer)).text;
  } else if (name.endsWith(".docx") || buffer.subarray(0, 2).toString() === "PK") {
    text = (await mammoth.extractRawText({ buffer })).value;
  } else {
    const e = new Error("Formato no soportado. Subí un PDF o un Word (.docx).");
    e.status = 415;
    throw e;
  }
  text = text.replace(/\r/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  if (text.length < 40) {
    const e = new Error("No pudimos leer texto en ese archivo. Si es un escaneo, exportalo como PDF con texto.");
    e.status = 422;
    throw e;
  }
  return text;
}
