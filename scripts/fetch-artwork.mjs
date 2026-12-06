// iTunes Search API로 곡마다 재킷 주소를 찾아 artwork.json에 저장해요.
// 이미지는 저장하지 않고 Apple 서버의 주소와 Apple Music 링크만 저장해요.
// 실행: node scripts/fetch-artwork.mjs   (Node 18 이상)
import { readFile, writeFile } from "node:fs/promises";

const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const baseSrc = html.match(/const BASE=(\[[\s\S]*?\]\n\]);/);
if (!baseSrc) throw new Error("index.html에서 BASE 곡 목록을 찾지 못했어요");
const BASE = Function(`return ${baseSrc[1]}`)();

const ARTIST = { mygo: "MyGO!!!!!", ave: "Ave Mujica", yume: "夢限大みゅーたいぷ", mill: "millsage", dumb: "一家Dumb Rock!", etc: "CRYCHIC" };
const norm = x => String(x || "").normalize("NFKC").toLowerCase().replace(/[\s・·!?、。,.\-~〜()（）'"’‘“”†:：]/g, "");
const big = u => String(u || "").replace(/\/\d+x\d+(bb)?\.(jpg|png|webp)$/, "/200x200bb.jpg");
const sleep = ms => new Promise(r => setTimeout(r, ms));

function pick(name, band, results) {
  const t = norm(name), a = norm(ARTIST[band]);
  let best = null, bs = 0;
  for (const r of results) {
    const tn = norm(r.trackName), an = norm(r.artistName);
    const v = (tn === t ? 4 : (tn.includes(t) || t.includes(tn)) ? 2 : 0) + (an.includes(a) ? 3 : 0);
    if (v > bs) { bs = v; best = r; }
  }
  return bs >= 5 ? best : null;
}

async function search(term) {
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&country=jp&media=music&entity=song&limit=10`;
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(url, { headers: { "User-Agent": "ournotes-tier (GitHub Pages fan tool)" } });
    if (res.ok) return (await res.json()).results || [];
    // 제한에 걸리면 기다렸다가 다시 시도
    await sleep(30000 * (attempt + 1));
  }
  throw new Error(`검색 실패: ${term}`);
}

let old = {};
try { old = JSON.parse(await readFile(new URL("../artwork.json", import.meta.url), "utf8")).songs || {}; } catch {}
let overrides = {};
try { overrides = JSON.parse(await readFile(new URL("../artwork-overrides.json", import.meta.url), "utf8")); } catch {}

const songs = {};
let found = 0;
for (const [name, band] of BASE) {
  const ov = overrides[name];
  if (ov === null || (ov && /^https:\/\//.test(ov.u || ""))) {   // 직접 지정: null이면 재킷 없음, u가 있으면 그 재킷 (u가 비어 있으면 자동 검색)
    songs[name] = ov ? { u: ov.u, l: /^https:\/\//.test(ov.l || "") ? ov.l : "https://music.apple.com/" } : null;
    if (ov) found++;
    continue;
  }
  try {
    const r = pick(name, band, await search(`${name} ${ARTIST[band] || ""}`));
    songs[name] = r ? { u: big(r.artworkUrl100), l: r.trackViewUrl } : null;
    if (r) found++;
    console.log(`${r ? "O" : "-"} ${name}${r ? ` → ${r.trackName} / ${r.artistName}` : ""}`);
  } catch (e) {
    songs[name] = old[name] ?? null;              // 실패하면 이전 값 유지
    if (songs[name]?.u) found++;
    console.log(`! ${name}: ${e.message}`);
  }
  await sleep(3200);                              // 분당 약 20회 제한을 지켜요
}

await writeFile(new URL("../artwork.json", import.meta.url),
  JSON.stringify({ updated: new Date().toISOString(), source: "iTunes Search API (country=jp)", songs }, null, 1) + "\n");
console.log(`\n${found}/${BASE.length}곡 재킷을 찾았어요`);
