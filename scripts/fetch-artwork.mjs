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

// "(Cover)", "[cover ver.]", "カバー" 같은 꼬리를 떼고 비교해요
const uncover = x => String(x || "").replace(/[\(\[（【]\s*(cover|カバー)[^\)\]）】]*[\)\]）】]|\s*-\s*cover\b.*$/gi, "");
function score(name, band, r) {
  const t = norm(name), a = norm(ARTIST[band]);
  const tn = norm(uncover(r.trackName)), an = norm(r.artistName);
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
async function search(term, limit = 50, entity = "song") {
  return get(`https://itunes.apple.com/search?term=${encodeURIComponent(term)}&country=jp&media=music&entity=${entity}&limit=${limit}`);
}
async function get(url) {
  for (let attempt = 0; attempt < 4; attempt++) {
    if (calls++) await sleep(3200);            // 분당 약 20회 제한을 지켜요
    const res = await fetch(url, { headers: { "User-Agent": "ournotes-tier (GitHub Pages fan tool)" } });
    if (res.ok) return (await res.json()).results || [];
    await sleep(30000 * (attempt + 1));        // 제한에 걸리면 기다렸다가 다시 시도
  }
  throw new Error(`검색 실패: ${url}`);
}

// 밴드의 전체 곡·앨범(싱글) 목록을 한 번만 받아서 재사용해요
const catalog = {};
async function bandCatalog(band) {
  if (catalog[band]) return catalog[band];
  const out = [];
  try {
    const want = norm(ARTIST[band]);
    const artists = (await search(plain(ARTIST[band]), 10, "musicArtist")).filter(a => norm(a.artistName) === want || norm(a.artistName).includes(want));
    for (const a of artists.slice(0, 2)) {
      const songs = (await get(`https://itunes.apple.com/lookup?id=${a.artistId}&entity=song&limit=200&country=jp`)).filter(r => r.wrapperType === "track");
      const albums = (await get(`https://itunes.apple.com/lookup?id=${a.artistId}&entity=album&limit=200&country=jp`)).filter(r => r.wrapperType === "collection")
        // 싱글 이름을 곡 이름처럼 비교할 수 있게 바꿔요 ("○○ - Single" 같은 꼬리 제거)
        .map(c => ({ trackName: String(c.collectionName).replace(/\s*-\s*(Single|EP)$/i, ""), artistName: c.artistName, artworkUrl100: c.artworkUrl100, trackViewUrl: c.collectionViewUrl }));
      out.push(...songs, ...albums);
    }
  } catch (e) { console.log(`! ${ARTIST[band]} 목록을 못 받았어요: ${e.message}`); }
  return (catalog[band] = out);
}

// 여러 방법으로 차례대로 찾아봐요
const near = {};   // 못 찾은 곡의 가까운 후보 (원인 확인용)
async function find(name, band, isCover) {
  const p = plain(name), a = plain(ARTIST[band]);
  const terms = [...new Set([`${name} ${ARTIST[band]}`, `${p} ${a}`, ...(isCover ? [`${p} cover ${a}`, `${p} (cover)`] : []), p])];
  const seen = [];
  for (const term of terms) {
    const rs = await search(term);
    const r = pick(name, band, rs);
    if (r) return r;
    seen.push(...rs);
  }
  const cat = await bandCatalog(band);
  const r = pick(name, band, cat);
  if (r) return r;
  // 제목이 비슷한 후보를 점수순으로 5개 남겨요
  const t = norm(name);
  near[name] = [...seen, ...cat]
    .map(x => ({ x, v: score(name, band, x) + (norm(uncover(x.trackName)).includes(t.slice(0, 3)) ? 1 : 0) }))
    .filter(o => o.v > 0).sort((a, b) => b.v - a.v)
    .filter((o, i, arr) => arr.findIndex(q => q.x.trackName === o.x.trackName && q.x.artistName === o.x.artistName) === i)
    .slice(0, 5).map(o => `${o.x.trackName} / ${o.x.artistName}`);
  near[name].push(`(${ARTIST[band]} 전체 목록 ${cat.length}개 확인)`);
  return null;
}

let old = {};
try { old = JSON.parse(await readFile(new URL("../artwork.json", import.meta.url), "utf8")).songs || {}; } catch {}
let overrides = {};
try { overrides = JSON.parse(await readFile(new URL("../artwork-overrides.json", import.meta.url), "utf8")); } catch {}

const songs = {};
let found = 0;
for (const [name, band, isCover] of BASE) {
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
    const r = await find(name, band, isCover);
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
  JSON.stringify({ updated: new Date().toISOString(), source: "iTunes Search API (country=jp)", songs, notFound: near }, null, 1) + "\n");
console.log(`\n${found}/${BASE.length}곡 재킷을 찾았어요 (검색 ${calls}회)`);
