// v3.7 載入加速：把前台打包進 dist/（bundle 合併請求、JS/CSS 壓縮、版本化快取）
// 需要 terser + clean-css（devDependencies）；未安裝時退回「只合併不壓縮」仍可部署。
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const VERSION = pkg.version.replace(/\.0$/, "");
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(path.join(dist, "src"), { recursive: true });

let terser = null, CleanCSS = null;
try { terser = await import("terser"); } catch { console.warn("⚠️ 未安裝 terser，JS 只合併不壓縮"); }
try { CleanCSS = (await import("clean-css")).default; } catch { console.warn("⚠️ 未安裝 clean-css，CSS 不壓縮"); }

async function minJs(code, name){
  if (!terser) return code;
  const out = await terser.minify(code, { compress: true, mangle: true });
  if (out.error) throw new Error(`minify ${name}: ${out.error.message}`);
  return out.code;
}
const read = f => fs.readFileSync(path.join(root, f), "utf8");
const write = (f, c) => fs.writeFileSync(path.join(dist, f), c);

// 共用 bundle：多人/單機都載入的 5 個模組合併成 1 個請求
const shared = ["src/weather.js","src/art.js","src/audio.js","src/immersive.js","src/ui.js"];
const bundle = await minJs(shared.map(f => `/* ${f} */\n` + read(f)).join("\n;\n"), "bundle");
write("src/bundle.js", bundle);
write("src/game.js", await minJs(read("src/game.js"), "game"));
const css = read("src/style.css");
write("src/style.min.css", CleanCSS ? new CleanCSS({ level: 2 }).minify(css).styles : css);

// HTML：換成 bundle/min css、加版本參數（長快取）、online 內嵌 JS 壓縮
async function buildHtml(file){
  let html = read(file);
  html = html.replace('href="src/style.css"', `href="src/style.min.css?v=${VERSION}"`);
  for (const f of shared)
    html = html.replace(`<script src="${f}"></script>\n`, "");
  html = html.replace("</body>",
    `<script src="src/bundle.js?v=${VERSION}"></script>\n</body>`);
  html = html.replace('<script src="src/game.js"></script>',
    `<script src="src/game.js?v=${VERSION}"></script>`);
  // bundle 必須在頁面邏輯之前：把 bundle 標籤移到第一個內嵌 script 之前（online），
  // 單機版則移到 game.js 之前
  const tag = `<script src="src/bundle.js?v=${VERSION}"></script>\n`;
  html = html.replace(tag, "");
  const anchor = html.indexOf('<script src="src/game.js') >= 0
    ? '<script src="src/game.js' : "<script>";
  html = html.replace(anchor, tag + anchor);
  if (file === "online.html" && terser){
    const m = html.match(/<script>([\s\S]*?)<\/script>(<script>if\("serviceWorker")/);
    if (m) html = html.replace(m[0], `<script>${await minJs(m[1], "online-inline")}</script>${m[2]}`);
  }
  write(file, html);
}
for (const f of ["index.html","online.html","single.html"]) await buildHtml(f);
for (const f of ["manifest.webmanifest","icon-192.png","icon-512.png"])
  fs.copyFileSync(path.join(root, f), path.join(dist, f));
if (fs.existsSync(path.join(root,"assets")))
  fs.cpSync(path.join(root,"assets"), path.join(dist,"assets"), {recursive:true}); // v5.9 sprite 圖

// Service Worker：版本戳 = 版號 + bundle 內容雜湊，改版自動換快取
const hash = crypto.createHash("sha256").update(bundle).digest("hex").slice(0, 8);
write("sw.js", read("sw.js").replaceAll("__CACHE_VERSION__", `${VERSION}-${hash}`));

const size = f => fs.statSync(path.join(dist, f)).size;
console.log(`✅ dist 打包完成 v${VERSION}（cache ${VERSION}-${hash}）`);
for (const f of ["online.html","src/bundle.js","src/game.js","src/style.min.css","sw.js"])
  console.log(`   ${f}: ${(size(f)/1024).toFixed(1)} KB`);
