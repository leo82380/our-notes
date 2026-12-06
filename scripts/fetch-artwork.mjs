// iTunes Search API로 곡마다 재킷 주소를 찾아 artwork.json에 저장해요.
// 이미지는 저장하지 않고 Apple 서버의 주소와 Apple Music 링크만 저장해요.
// 실행: node scripts/fetch-artwork.mjs                  (100곡 전체 다시 찾기)
//       MISSING_ONLY=1 node scripts/fetch-artwork.mjs   (재킷 없는 곡만 다시 찾기)
import { readFile, writeFile } from "node:fs/promises";

const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const baseSrc = html.match(/const BASE=(\[[\s\S]*?\]\n\]);/);
if (!baseSrc) throw new Error("index.html에서 BASE 곡 목록을 찾지 못했어요");
const BASE = Function(`return ${baseSrc[1]}`)();
const MISSING_ONLY = /^(1|true|yes)$/i.test(process.env.MISSING_ONLY || "");

const ARTIST = { mygo: "MyGO!!!!!", ave: "Ave Mujica", yume: "夢限大みゅーたいぷ", mill: "millsage", dumb: "一家Dumb Rock!", etc: "CRYCHIC" };
// 비교용: 문장부호·기호·공백을 모두 지우고 전각/반각을 맞춰요
const norm = x => String(x || "").normalize("NFKC").toLowerCase().replace(/[\p{P}\p{S}\s]/gu, "");
// 검색어용: 검색을 방해하는 기호만 공백으로 바꿔요
const plain = x => String(x || "").normalize("NFKC").replace(/[\p{S}\p{P}]/gu, " ").replace(/\s+/g, " ").trim();
const big = u => String(u || "").replace(/\/\d+x\d+(bb)?\.(jpg|png|webp)$/, "/200x200bb.jpg");
const sleep = ms => new Promise(r => setTimeout(r, ms));

function score(name, band, r) {
  const t = norm(name), a = norm(ARTIST[band]);
  const tn = norm(r.trackName), an = norm(r.artistName);
  if (!t || !tn) return 0;
  const title = tn === t ? 4 : (tn.startsWith(t) || t.startsWith(tn)) ? 3 : (tn.includes(t) || t.includes(tn)) ? 2 : 0;
  const artist = an.includes(a) || a.includes(an) ? 3 : 0;
  return title + artist;
}
function pick(name, band, results) {
  let best = null, bs = 0;
  for (const r of results) { const v = score(name, band, r); if (v > bs) { bs = v; best = r; } }
  return bs >= 5 ? best : null;   // 제목이 비슷하고 아티스트도 맞아야 채택
}

let calls = 0;
async function search(term, limit = 25) {
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&country=jp&media=music&entity=song&limit=${limit}`;
  for (let attempt = 0; attempt < 4; attempt++) {
    if (calls++) await sleep(3200);            // 분당 약 20회 제한을 지켜요
    const res = await fetch(url, { headers: { "User-Agent": "ournotes-tier (GitHub Pages fan tool)" } });
    if (res.ok) return (await res.json()).results || [];
    await sleep(30000 * (attempt + 1));        // 제한에 걸리면 기다렸다가 다시 시도
  }
  throw new Error(`검색 실패: ${term}`);
}

// 밴드 이름으로 크게 한 번 검색한 결과는 재사용해요
const byArtist = {};
async function artistSongs(band) {
  if (!byArtist[band]) byArtist[band] = await search(ARTIST[band], 200).catch(() => []);
  return byArtist[band];
}

// 여러 방법으로 차례대로 찾아봐요
async function find(name, band) {
  const terms = [...new Set([`${name} ${ARTIST[band]}`, `${plain(name)} ${ARTIST[band]}`, plain(name)])];
  for (const term of terms) {
    const r = pick(name, band, await search(term));
    if (r) return r;
  }
  return pick(name, band, await artistSongs(band));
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
  if (MISSING_ONLY && old[name]?.u) {          // 이미 찾은 곡은 그대로 둬요
    songs[name] = old[name];
    found++;
    continue;
  }
  try {
    const r = await find(name, band);
    songs[name] = r ? { u: big(r.artworkUrl100), l: r.trackViewUrl } : null;
    if (r) found++;
    console.log(`${r ? "O" : "-"} ${name}${r ? ` → ${r.trackName} / ${r.artistName}` : ""}`);
  } catch (e) {
    songs[name] = old[name] ?? null;            // 실패하면 이전 값 유지
    if (songs[name]?.u) found++;
    console.log(`! ${name}: ${e.message}`);
  }
}

await writeFile(new URL("../artwork.json", import.meta.url),
  JSON.stringify({ updated: new Date().toISOString(), source: "iTunes Search API (country=jp)", songs }, null, 1) + "\n");
console.log(`\n${found}/${BASE.length}곡 재킷을 찾았어요 (검색 ${calls}회)`);
