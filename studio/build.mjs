// Video studiyası: spec.json → səs → animasiya → hər mağaza üçün ayrıca mp4 + yoxlama vərəqi + hesabat.
// node studio/build.mjs studio/specs/<slug>.json [--voice say]   (heç bir açar fayla yazılmır)
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const DIR = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.dirname(DIR), FPS = 30;
const PROXY = "https://ifix-review-bot.ifix-review-bot.workers.dev/media/";
const file = process.argv[2], force = process.argv.includes("--voice") ? process.argv[process.argv.indexOf("--voice") + 1] : "";
const slug = path.basename(file, ".json"), rawSpec = fs.readFileSync(file, "utf8"), sha = createHash("sha256").update(rawSpec).digest("hex").slice(0, 16);
const reportPath = path.join(DIR, "reports", slug + ".json"), tmp = fs.mkdtempSync(path.join(os.tmpdir(), "studio-"));
const ff = (...a) => execFileSync("ffmpeg", ["-nostdin", "-v", "error", "-y", ...a], { stdio: ["ignore", "pipe", "pipe"] });
const report = (o) => { fs.mkdirSync(path.dirname(reportPath), { recursive: true }); fs.writeFileSync(reportPath, JSON.stringify({ slug, spec_sha: sha, ...o }, null, 1) + "\n"); };
class Bad extends Error { constructor(l) { super(l.join("\n")); this.list = l; } }

// ---------- 1. ssenarinin yoxlanması ----------
const BAN = [/same[- ]day/i, /while you (wait|shop)/i, /\bminutes?\b/i, /\bin an hour\b/i, /\b(fast|quick)(er|est|ly)?\s+(repair|fix|service|turnaround)/i, /\d+\s*%\s*off/i, /\$\s*\d|\d+\s*(dollars|bucks)/i, /\bfree\b/i, /\bguarantee/i, /\bwarranty\b/i, /\boriginal apple\b|\bgenuine apple\b/i];
const COUNT = { photo: (c) => (c.title || []).length, compare: () => 2, lineup: (c) => c.items?.length, layers: () => 4, rating: (c) => c.points?.length, steps: (c) => c.steps?.length, choose: (c) => c.items?.length, swap: () => 3 };
const PARTS = ["battery", "port", "backglass", "lens", "screen", "laptop", "hdmi", "stick"], CRACKS = ["backglass", "lens", "screen", "laptop"];
function validate(S) {
  const e = [], photos = JSON.parse(fs.readFileSync(path.join(DIR, "photos.json"))), need = (c, i, k, n, m) => { if (!Array.isArray(c[k]) || c[k].length < n || c[k].length > m) e.push(`scene ${i + 1} (${c.type}): "${k}" needs ${n}-${m} items`); };
  if (!/^\d{4}-\d{2}-\d{2}_[a-z0-9-]+$/.test(slug)) e.push("file name must be YYYY-MM-DD_slug.json");
  if (!Array.isArray(S.scenes) || S.scenes.length < 3) throw new Bad(["scenes: at least 3"]);
  if (!S.stores?.length) e.push("stores: missing");
  S.scenes.forEach((c, i) => {
    const L = (s) => `scene ${i + 1} (${c.type}): ${s}`;
    if (!["hook", "photo", "compare", "lineup", "layers", "rating", "steps", "choose", "question", "swap", "end"].includes(c.type)) return e.push(L("unknown type"));
    if (!c.say?.length) e.push(L("say is missing"));
    (c.say || []).forEach((x) => { const s = x.text ?? x; if (typeof s !== "string") e.push(L("say must be text")); else if (s.length > 64) e.push(L(`subtitle over 64 characters: "${s}"`)); });
    if (c.type === "compare") { need(c, i, "photos", 2, 2); if ((c.photos || []).join() !== "ps5-dust,ps5-clean" && !c.same_device) e.push(L('before/after photos must show the SAME device (set "same_device": true only if you checked)')); }
    if (c.type === "lineup") need(c, i, "items", 2, 3);
    if (c.type === "layers") need(c, i, "labels", 3, 3);
    if (c.type === "rating") { need(c, i, "points", 2, 4); if ((c.meters || []).length > 4) e.push(L("meters: max 4")); }
    if (c.type === "steps") need(c, i, "steps", 2, c.photo ? 4 : 5);
    if (c.type === "choose") need(c, i, "items", 2, 3);
    if (c.type === "swap") { need(c, i, "labels", 3, 3); if (!c.title) e.push(L("title is missing")); if (!PARTS.includes(c.part)) e.push(L(`part must be one of ${PARTS}`)); }
    if (["hook", "rating"].includes(c.type) && c.part && !PARTS.includes(c.part)) e.push(L(`part must be one of ${PARTS}`));
    if (c.type === "photo") need(c, i, "title", 1, 2);
    if (c.type === "end") need(c, i, "headline", 1, 2);
    if (c.type === "question" && !c.text) e.push(L("text is missing"));
    for (const p of [c.photo, ...(c.photos || []), ...(c.items || []).map((x) => x.photo)].filter(Boolean)) {
      if (!photos[p]) e.push(L(`photo "${p}" does not exist`)); else if (photos[p].only && S.stores.some((s) => !photos[p].only.includes(s))) e.push(L(`photo "${p}" is only for ${photos[p].only}`));
    }
  });
  if (S.scenes[0].type !== "hook" && S.scenes[0].type !== "photo") e.push("first scene must be hook or photo");
  if (S.scenes.at(-1).type !== "end") e.push("last scene must be end");
  const all = JSON.stringify(S.scenes); for (const b of BAN) { const m = all.match(b); if (m) e.push(`banned wording: "${m[0]}"`); }
  const n = S.scenes.flatMap((c) => c.say || []).map((x) => x.speak || x.text || x).join(" ").length;
  if (n > 1000) e.push(`script is ${n} characters, max 1000 (about 60 s)`); if (n < 200) e.push(`script is ${n} characters, min 200`);
  if (e.length) throw new Bad(e);
}

// ---------- 2. səs: [{start,end}] hər sətir üçün ----------
async function eleven(lines, out) {
  const key = process.env.ELEVENLABS_API_KEY, H = { "xi-api-key": key, "content-type": "application/json" }, want = process.env.ELEVENLABS_VOICE || "Jack John";
  let id = process.env.ELEVENLABS_VOICE_ID;
  if (!id) { const r = await fetch("https://api.elevenlabs.io/v2/voices?page_size=100&search=" + encodeURIComponent(want), { headers: H }); if (!r.ok) throw new Error("ElevenLabs voices " + r.status); id = (await r.json()).voices?.find((v) => v.name.startsWith(want))?.voice_id; if (!id) throw new Error(`voice "${want}" not found`); }
  // Hər səhnə ayrıca səsləndirilir, fasilə real sükutdur: mətndəki "..." modelə artıq sözlər dedirdirdi
  const scenes = [...new Set(lines.map((l) => l.si))].map((si) => lines.filter((l) => l.si === si).map((l) => l.say)), K = 1.05, GAP = 0.42, t = [], list = []; let now = 0;
  for (const [i, part] of scenes.entries()) {
    const text = part.join(" ");
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${id}/with-timestamps?output_format=mp3_44100_128`, { method: "POST", headers: H, body: JSON.stringify({ text, previous_text: scenes[i - 1]?.join(" "), next_text: scenes[i + 1]?.join(" "), model_id: process.env.ELEVENLABS_MODEL || "eleven_multilingual_v2", voice_settings: { stability: 0.5, similarity_boost: 0.8, style: 0.2, use_speaker_boost: true } }) });
    if (!r.ok) throw new Error("ElevenLabs " + r.status + " " + (await r.text()).slice(0, 200).replaceAll(key, "***"));
    const j = await r.json(), al = j.alignment, S = al.character_start_times_seconds, E = al.character_end_times_seconds;
    if (al.characters.length !== text.length) throw new Error("ElevenLabs timing does not match the text");
    fs.writeFileSync(`${tmp}/e${i}.mp3`, Buffer.from(j.audio_base64, "base64"));
    const from = Math.max(0, S[0] - 0.04), to = E.at(-1) + 0.1, pre = i ? GAP : 0.05, len = (to - from) / K + pre;
    ff("-i", `${tmp}/e${i}.mp3`, "-af", `atrim=${from.toFixed(3)}:${to.toFixed(3)},asetpts=PTS-STARTPTS,atempo=${K},afade=t=in:d=0.02,areverse,afade=t=in:d=0.05,areverse,adelay=${Math.round(pre * 1000)}:all=1,apad`, "-t", len.toFixed(3), "-ar", "44100", "-ac", "1", `${tmp}/e${i}.wav`);
    let pos = 0; for (const x of part) { t.push({ start: now + pre + (S[pos] - from) / K, end: now + pre + (E[pos + x.length - 1] - from) / K }); pos += x.length + 1; }
    now += len; list.push(`file '${tmp}/e${i}.wav'`);
  }
  fs.writeFileSync(tmp + "/e.txt", list.join("\n")); ff("-f", "concat", "-safe", "0", "-i", tmp + "/e.txt", "-c:a", "pcm_s16le", out); return t;
}
function perLine(lines, out, synth) {
  const list = [], t = []; let now = 0; const dur = (f) => +execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).toString();
  synth(lines.map((l) => l.say), tmp);
  lines.forEach((l, i) => { const g = i ? (l.gap ? 0.5 : 0.16) : 0.05, f = `${tmp}/l${i}.wav`; ff("-i", `${tmp}/r${i}.wav`, "-af", `silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,adelay=${Math.round(g * 1000)}:all=1`, "-ar", "44100", "-ac", "1", f); const d = dur(f); t.push({ start: now + g, end: now + d }); now += d; list.push(`file '${f}'`); });
  fs.writeFileSync(tmp + "/l.txt", list.join("\n")); ff("-f", "concat", "-safe", "0", "-i", tmp + "/l.txt", "-c:a", "pcm_s16le", out); return t;
}
const backup = (texts, d) => { fs.writeFileSync(d + "/t.json", JSON.stringify(texts)); const r = spawnSync("python3", [path.join(DIR, "voice_backup.py"), d], { encoding: "utf8" }); if (r.status) throw new Error("backup voice: " + r.stderr.slice(-300)); };
const say = (texts, d) => texts.forEach((x, i) => { execFileSync("say", ["-v", "Samantha", "-o", `${d}/r${i}.aiff`, x]); ff("-i", `${d}/r${i}.aiff`, `${d}/r${i}.wav`); });

// ---------- 3. səs effektləri ----------
function sfx(S, D, out) {
  const SR = 44100, o = new Float32Array(Math.ceil(SR * D)); let r = 12345; const N = () => ((r = (r * 48271) % 2147483647) / 2147483647) * 2 - 1;
  const put = (t, d, g, f) => { const a = Math.max(0, Math.floor(t * SR)), n = Math.floor(d * SR); for (let i = 0; i < n && a + i < o.length; i++) o[a + i] += g * f(i / SR, i / n); };
  const whoosh = (t) => { let l = 0; put(t - 0.27, 0.5, 0.9, (_, w) => { l += (0.02 + 0.25 * Math.sin(Math.PI * w) ** 2) * (N() - l); return l * Math.sin(Math.PI * w) ** 2; }); };
  const tick = (t, f = 1600) => put(t + 0.08, 0.07, 0.2, (x) => Math.sin(6.283 * f * x) * Math.exp(-x * 70)), pop = (t) => { let p = 0; put(t, 0.12, 0.26, (x) => { p += (6.283 * (300 + 4100 * x)) / SR; return Math.sin(p) * Math.exp(-x * 28); }); };
  const crack = (t) => { const k = Array.from({ length: 14 }, () => Math.abs(N()) * 0.36); put(t, 0.45, 0.3, (x) => N() * (Math.exp(-x * 45) + k.reduce((a, q) => a + (x > q ? 0.5 * Math.exp(-(x - q) * 600) : 0), 0))); };
  S.scenes.forEach((c, i) => { if (i) whoosh(c.t0); if (c.type === "hook" && (c.part ? CRACKS.includes(c.part) : (c.fx || "crack") === "crack")) crack(c.t0 + 0.75); if (c.type === "rating" && c.fx === "crack") crack(c.fxAt != null ? c.cue[c.fxAt] : c.t0 + 1);
    c.cue.forEach((t, j) => (c.type === "rating" ? tick(t, c.points[j][0] ? 1600 : 620) : c.type === "steps" ? tick(t) : c.type === "swap" ? (j === 1 ? tick(t, 620) : j === 2 ? pop(Math.max(t, c.cue[1] + 0.8) + 0.9) : 0) : ["lineup", "choose"].includes(c.type) ? pop(t) : 0)); });
  const b = Buffer.alloc(44 + o.length * 2); b.write("RIFF", 0); b.writeUInt32LE(36 + o.length * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(o.length * 2, 40);
  o.forEach((v, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32000), 44 + i * 2)); fs.writeFileSync(out, b);
}

async function main() {
  let S; try { S = JSON.parse(rawSpec); } catch (e) { throw new Bad(["spec is not valid JSON: " + e.message]); }
  validate(S);
  const STORES = JSON.parse(fs.readFileSync(path.join(DIR, "stores.json"))).stores, stores = S.stores.map((k) => { const s = STORES.find((x) => x.key === k); if (!s) throw new Bad([`unknown store "${k}"`]); return s; });
  const lines = S.scenes.flatMap((c, si) => c.say.map((x, li) => ({ si, text: x.text ?? x, say: x.speak || x.text || x, gap: si > 0 && li === 0 })));
  let voice, T; const vo = tmp + "/vo.wav";
  if (force === "say") { T = perLine(lines, vo, say); voice = "test"; }
  else if (process.env.ELEVENLABS_API_KEY) { try { T = await eleven(lines, vo); voice = "Jack John (ElevenLabs)"; } catch (e) { console.log(e.message); T = perLine(lines, vo, backup); voice = "backup voice, because: " + e.message; } }
  else { T = perLine(lines, vo, backup); voice = "backup voice (ELEVENLABS_API_KEY is not set)"; }
  const ear = spawnSync("python3", [path.join(DIR, "listen.py"), vo], { encoding: "utf8" }), heard = ear.status ? "not checked: " + (ear.stderr || "").trim().split("\n").at(-1).slice(0, 200) : ear.stdout.trim();
  const voiceEnd = T.at(-1).end, D = voiceEnd + 2.4; if (D > 75) throw new Bad([`video would be ${D.toFixed(0)} s, shorten the script`]);
  S.scenes.forEach((c, i) => { c.lines = lines.map((l, k) => ({ ...l, t: T[k].start })).filter((l) => l.si === i); c.t0 = i ? c.lines[0].t - 0.12 : 0; });
  S.scenes.forEach((c, i) => {
    c.t1 = S.scenes[i + 1]?.t0 ?? D; const n = COUNT[c.type]?.(c) || 0, L = c.lines.length, d = c.t1 - c.t0;
    // "at": elementin hansı sətirdə (0-dan) görünəcəyi; yoxdursa bərabər paylanır
    c.cue = Array.from({ length: n }, (_, j) => c.at?.[j] != null && c.lines[c.at[j]] ? c.lines[c.at[j]].t + 0.05 : L >= n ? c.lines[j].t + 0.05 : c.t0 + 0.35 + (d * 0.7 * j) / Math.max(1, n));
    for (let j = 1; j < n; j++) if (c.cue[j] <= c.cue[j - 1] + 0.15) c.cue[j] = c.cue[j - 1] + 0.35;
  });
  sfx(S, D, tmp + "/sfx.wav");
  const music = path.join(DIR, `music-${(S.music || 1 + (parseInt(sha.slice(0, 4), 16) % 3))}.mp3`);
  ff("-i", vo, "-stream_loop", "-1", "-i", music, "-i", tmp + "/sfx.wav", "-filter_complex", `[0]apad,aresample=44100,asplit[v][k];[1]volume=0.30,afade=t=out:st=${(D - 2).toFixed(2)}:d=2[m];[m][k]sidechaincompress=threshold=0.03:ratio=6:attack=15:release=260[md];[v][md][2]amix=3:normalize=0:duration=longest,atrim=0:${D.toFixed(2)}`, "-ar", "44100", "-ac", "2", "-t", D.toFixed(2), tmp + "/mix0.wav");
  const ln = "loudnorm=I=-14:TP=-1.5:LRA=9", m = JSON.parse(spawnSync("ffmpeg", ["-nostdin", "-hide_banner", "-i", tmp + "/mix0.wav", "-af", ln + ":print_format=json", "-f", "null", "-"], { encoding: "utf8" }).stderr.match(/\{[^{}]*\}/)[0]);
  ff("-i", tmp + "/mix0.wav", "-af", `${ln}:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`, "-ar", "44100", tmp + "/mix.wav");

  // ---------- 4. kadrlar ----------
  const { chromium } = await import("playwright"); const b = await chromium.launch({ channel: "chrome", args: ["--allow-file-access-from-files"] });
  const photos = JSON.parse(fs.readFileSync(path.join(DIR, "photos.json"))), errs = new Set();
  const open = async (st) => { const p = await b.newPage({ viewport: { width: 1080, height: 1920 } }); p.on("pageerror", (e) => errs.add("page: " + e.message)); await p.addInitScript(({ S, st, photos }) => { window.SPEC = S; window.STORE = st; window.PHOTOS = photos; }, { S, st, photos }); await p.goto(pathToFileURL(path.join(DIR, "film.html")).href); await p.waitForFunction("window.READY", null, { timeout: 20000 }).catch(() => errs.add("page did not start")); return p; };
  const shoot = async (st, out, a, z) => { fs.mkdirSync(out); const n = Math.round((z - a) * FPS); let k = 0; await Promise.all(Array.from({ length: Math.max(2, Math.min(4, os.cpus().length)) }, async () => { const p = await open(st); while (k < n && !errs.size) { const i = k++; await p.evaluate((t) => seek(t), a + i / FPS); await p.screenshot({ path: `${out}/${String(i).padStart(5, "0")}.jpg`, type: "jpeg", quality: 93 }); } (await p.evaluate("ERR")).forEach((x) => errs.add(x)); await p.close(); })); };
  const enc = (d, o) => ff("-framerate", String(FPS), "-i", d + "/%05d.jpg", "-c:v", "libx264", "-preset", "slow", "-crf", "20", "-pix_fmt", "yuv420p", o);
  const CUT = Math.floor((S.scenes.at(-1).t0 - 0.3) * FPS) / FPS;
  try {
    const p = await open(stores[0]); if (!errs.size) for (const c of S.scenes) await p.evaluate((t) => seek(t), c.t1 - 0.4); (await p.evaluate("ERR")).forEach((x) => errs.add(x)); await p.close(); if (errs.size) throw new Bad([...errs]);
    await shoot(stores[0], tmp + "/main", 0, CUT); if (errs.size) throw new Bad([...errs]); enc(tmp + "/main", tmp + "/main.mp4");
    const [y, mo] = slug.split("-"), dir = `${y}/${mo}`, media = {}; fs.mkdirSync(path.join(ROOT, dir), { recursive: true });
    for (const st of stores) {
      await shoot(st, `${tmp}/${st.key}`, CUT, D); if (errs.size) throw new Bad([...errs]); enc(`${tmp}/${st.key}`, `${tmp}/${st.key}.mp4`);
      fs.writeFileSync(tmp + "/c.txt", `file main.mp4\nfile ${st.key}.mp4\n`); const rel = `${dir}/${slug}-${st.key}.mp4`;
      ff("-f", "concat", "-i", tmp + "/c.txt", "-i", tmp + "/mix.wav", "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart", path.join(ROOT, rel)); media[st.key] = PROXY + rel;
    }
    // yoxlama vərəqi: hər səhnədən 2 kadr + hər mağazanın son kartı
    const ts = S.scenes.slice(0, -1).flatMap((c) => [c.t0 + (c.t1 - c.t0) * 0.5, c.t1 - 0.35]), q = await open(stores[0]); let i = 0; const shot = async (p, t) => { await p.evaluate((t) => seek(t), t); await p.screenshot({ path: `${tmp}/s${String(i++).padStart(3, "0")}.jpg`, type: "jpeg", quality: 90 }); };
    for (const t of ts) await shot(q, t); await q.close(); for (const st of stores) { const p = await open(st); await shot(p, D - 0.3); await p.close(); }
    const cols = 6; ff("-i", tmp + "/s%03d.jpg", "-vf", `scale=360:-2,tile=${cols}x${Math.ceil(i / cols)}:padding=8`, "-frames:v", "1", "-q:v", "4", path.join(DIR, "reports", slug + "-sheet.jpg"));
    report({ ok: true, duration: +D.toFixed(1), voice, script: lines.map((l) => l.say).join(" "), heard, media, sheet: `studio/reports/${slug}-sheet.jpg` }); console.log("OK", slug, D.toFixed(1) + "s", voice);
  } finally { await b.close(); }
}
fs.mkdirSync(path.join(DIR, "reports"), { recursive: true });
main().catch((e) => { report({ ok: false, errors: e.list || [e.message] }); console.log("FAILED\n" + (e.list || [e.stack]).join("\n")); }).finally(() => fs.rmSync(tmp, { recursive: true, force: true }));
