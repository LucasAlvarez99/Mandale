import fs from "node:fs";
import { extractText } from "./lib/extract.js";
import { heuristicProfile } from "./lib/profile.js";
const file = process.argv[2];
const text = await extractText(fs.readFileSync(file), file);
console.log(JSON.stringify(heuristicProfile(text), null, 2));
