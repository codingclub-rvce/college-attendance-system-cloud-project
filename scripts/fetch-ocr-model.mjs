// Downloads the official PaddlePaddle PP-OCRv5 mobile recognizer (Apache-2.0, ONNX export) into
// models/student-id-ocr/. The download is pinned to one repository revision and every file is
// checked against a SHA-256 hash, so a changed or tampered file is rejected. The model is a large
// third-party binary and is not committed.
import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

const REPO = "PaddlePaddle/PP-OCRv5_mobile_rec_onnx";
const REVISION = "ed152b8b495f84de93cda5709d768548a9127622";
const DIR = path.resolve(process.env.STUDENT_ID_OCR_MODEL_DIR ?? "models/student-id-ocr");

const SHA256 = {
  "inference.onnx": "da72dc72ca4dc220df0dfde68c1dedc31c58d3e76a25871122e5056227d50092",
  "inference.yml": "5dfeb2777f6d0db8177d8128a8acfcf6e6276dc4ac73ea3bf0dc06d6a5e85d8e",
};
const OUT_MODEL = "PP-OCRv5_mobile_rec.onnx";
const OUT_DICT = "PP-OCRv5_mobile_rec.dict.json";
const DICT_SIZE = 18383;

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

async function download(name) {
  const res = await fetch(`https://huggingface.co/${REPO}/resolve/${REVISION}/${name}`);
  if (!res.ok) throw new Error(`Download failed for ${name}: HTTP ${res.status}`);
  const bytes = Buffer.from(await res.arrayBuffer());
  if (sha256(bytes) !== SHA256[name])
    throw new Error(`Checksum mismatch for ${name}; refusing to use it.`);
  return bytes;
}

/** Reads the character_dict list from inference.yml (plain, 'single' and "double" quoted scalars). */
function parseDictionary(yml) {
  const lines = yml.split("\n");
  const start = lines.findIndex((l) => /^\s+character_dict:\s*$/.test(l));
  if (start < 0) throw new Error("character_dict not found in inference.yml");
  const indent = lines[start].match(/^\s*/)[0].length;
  const items = [];
  for (let i = start + 1; i < lines.length; i++) {
    const m = lines[i].match(/^(\s*)- (.*)$/);
    if (!m) {
      if (lines[i].trim() === "") continue;
      break;
    }
    if (m[1].length < indent) break;
    let v = m[2];
    if (v.length >= 2 && v.startsWith("'") && v.endsWith("'"))
      v = v.slice(1, -1).replaceAll("''", "'");
    else if (v.length >= 2 && v.startsWith('"') && v.endsWith('"')) v = JSON.parse(v);
    items.push(v);
  }
  return items;
}

await mkdir(DIR, { recursive: true });
const modelPath = path.join(DIR, OUT_MODEL);
const dictPath = path.join(DIR, OUT_DICT);

let current = false;
try {
  current =
    sha256(await readFile(modelPath)) === SHA256["inference.onnx"] &&
    JSON.parse(await readFile(dictPath, "utf8")).length === DICT_SIZE;
} catch {
  current = false;
}
if (current) {
  console.log(`Model already present and verified in ${DIR}`);
} else {
  await rm(modelPath, { force: true });
  await rm(dictPath, { force: true });
  console.log("fetch   inference.onnx");
  const onnx = await download("inference.onnx");
  console.log("fetch   inference.yml");
  const dict = parseDictionary((await download("inference.yml")).toString("utf8"));
  if (dict.length !== DICT_SIZE) throw new Error(`Unexpected dictionary size ${dict.length}`);
  await writeFile(modelPath, onnx);
  await writeFile(dictPath, JSON.stringify(dict));
  console.log(`Model ready in ${DIR}`);
}
