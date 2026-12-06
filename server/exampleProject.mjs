import fs from "node:fs";
import path from "node:path";
import { ROOT } from "./paths.mjs";
import { createProject, listProjects, getProject, updateProject } from "./store.mjs";

export const EXAMPLE_TITLE = "Kenapa Jendela Pesawat Tidak Boleh Kotak?";

const SCENES_TEXT = [
  "Pesawat jet paling canggih di masanya, hancur cuma gara-gara jendelanya kotak!",
  "Tahun 1952, Comet jadi jet penumpang pertama. Super cepat, mewah, berjendela kotak elegan.",
  "Tapi mendadak, badan pesawatnya patah di langit. Padahal mesinnya baik-baik saja!",
  "Para insinyur panik! Tak ada bom, tak ada badai. Pelakunya menghilang!",
  "Mereka merendam badan pesawat di tangki air raksasa, lalu memompanya ribuan kali.",
  "Di percobaan ke-3057, krek! Muncul retakan tepat di sudut tajam jendelanya!",
  "Setiap terbang tinggi, kabin mengembang seperti balon, menekan kulit logam ribuan kali.",
  "Lengkungan bulat membagi tekanan merata. Sudut kotak menumpuknya di satu titik!",
  "Seperti biskuit! Patahkan dari pinggir itu susah, tapi beri takik kotak... langsung patah!",
  "Sejak itu, semua jendela pesawat dibuat oval. Sudut tajam dilarang total!",
  "Sekarang Bimo cuma berani makan roti bulat. Katanya, takut meledak di ketinggian!",
  "Bahkan hal sekecil bentuk jendela... bisa menjatuhkan...",
];

const DIRECTION = [
  { light: "golden", motion: "push-in", transition: "cut", sfx: "flash" },
  { light: "day", motion: "pull-out", transition: "whip", sfx: "chime" },
  { light: "space", motion: "dutch-tilt", transition: "flash", sfx: "impact" },
  { light: "night", motion: "pan-left", transition: "cut", sfx: "pop" },
  { light: "night", motion: "crane", transition: "whip", sfx: "whoosh" },
  { light: "space", motion: "push-in", transition: "cut", sfx: "impact" },
  { light: "day", motion: "orbit", transition: "cut", sfx: "pop" },
  { light: "night", motion: "pan-right", transition: "whip", sfx: "beep" },
  { light: "golden", motion: "dutch-tilt", transition: "flash", sfx: "impact" },
  { light: "day", motion: "pan-right", transition: "crossfade", sfx: "chime" },
  { light: "golden", motion: "push-in", transition: "cut", sfx: "pop" },
  { light: "golden", motion: "pull-out", transition: "cut", sfx: "whoosh" },
];

const CHARACTER_CONSISTENCY =
  "Bimo: flat 2D bean-head cartoon young male engineer, round cream skin head, short black side-parted hair with one playful cowlick tuft, thick round black glasses, bright yellow safety hard hat, light blue rolled-sleeve technician shirt, slightly crooked red necktie, charcoal grey trousers, brown shoes, big expressive oval eyes. " +
  "Pak Darma: flat 2D bean-head cartoon senior male engineer, slightly taller oval cream head, thick bushy black handlebar mustache, balding grey side hair, small rectangular spectacles, white lab coat over dark green sweater, dark brown trousers, black shoes, wooden clipboard and yellow pencil, calm deadpan expression.";

function parsePromptsFromDoc() {
  const map = new Map();
  const docPath = path.join(ROOT, "docs", "produksi-01-jendela-pesawat.md");
  if (!fs.existsSync(docPath)) return map;
  const md = fs.readFileSync(docPath, "utf8");
  const re = /### Scene (\d+)[\s\S]*?Prompt(?: Utama)? \(`comet_\d+\.png`\):\*\*\n```text\n([\s\S]*?)```/g;
  let m;
  while ((m = re.exec(md))) {
    map.set(Number(m[1]), m[2].trim());
  }
  return map;
}

export async function seedExampleProject() {
  const promptMap = parsePromptsFromDoc();
  const existing = (await listProjects()).find((p) => p.title === EXAMPLE_TITLE);
  const base = existing
    ? await getProject(existing.id)
    : await createProject({
        title: EXAMPLE_TITLE,
        aspect: "portrait",
        stylePreset: "comic-2d3d",
        stageMode: "diorama",
        script: SCENES_TEXT.join("\n\n"),
      });

  const scenes = base.scenes.map((s, i) => ({
    ...s,
    ...(DIRECTION[i] || {}),
    stageMode: "diorama",
    ...(promptMap.get(i + 1) ? { prompt: promptMap.get(i + 1) } : {}),
  }));

  return updateProject(base.id, {
    description:
      "Shorts #01 — Kisah nyata de Havilland Comet 1952 + analogi biskuit + seamless loop ending (±52 detik). Paket lengkap & 2 gambar insert makro: docs/produksi-01-jendela-pesawat.md",
    durationMode: "voice",
    tailPaddingSec: 0.35,
    characterConsistency: CHARACTER_CONSISTENCY,
    defaultLight: "golden",
    defaultMotion: "push-in",
    defaultTransition: "cut",
    scenes,
    voice: { ...base.voice, provider: "edge", voiceId: "id-ID-ArdiNeural", rate: "+8%", pitch: "+2Hz" },
    captions: {
      ...base.captions,
      enabled: true,
      style: "active-word",
      position: "bottom",
      fontSize: 76,
      wordsPerChunk: 2,
      uppercase: true,
      highlightColor: "#ffd43b",
    },
    audio: {
      ...base.audio,
      sfxEnabled: true,
      sfxVolumeDb: -5,
      musicEnabled: true,
      musicVolumeDb: -18,
      musicMood: "upbeat",
      targetLufs: -15,
    },
    post: { ...base.post, ink: true, dof: true, bloom: true, grade: true, gradeStrength: 0.25 },
  });
}
