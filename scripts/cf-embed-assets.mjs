// Publicación alternativa en Cloudflare SIN el binding de assets.
//
// Por qué: desde la sesión en la nube, el proxy sustituye el JWT con el que wrangler
// sube los archivos estáticos (401 en /workers/assets/upload). Este script mete los
// archivos de .open-next/assets dentro del propio Worker (módulos «Data») y crea una
// entrada que los sirve antes de pasar la petición a OpenNext.
// Uso: npm run cf:build && node scripts/cf-embed-assets.mjs && npx wrangler deploy -c wrangler.embedded.jsonc
// La vía recomendada sigue siendo Workers Builds conectado a GitHub (wrangler.jsonc normal).
import { readdirSync, statSync, mkdirSync, copyFileSync, writeFileSync, rmSync } from "node:fs";
import { join, relative, extname } from "node:path";

const ROOT = ".open-next";
const ASSETS = join(ROOT, "assets");
const OUT = join(ROOT, "embedded");
const TYPES = {
  ".js": "application/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".ico": "image/x-icon", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8",
  ".json": "application/json", ".webp": "image/webp",
};

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const files = walk(ASSETS).filter((p) => !p.endsWith("BUILD_ID"));
let imports = "";
let entries = "";
files.forEach((file, i) => {
  copyFileSync(file, join(OUT, `a${i}.bin`));
  const urlPath = "/" + relative(ASSETS, file).split("\\").join("/");
  imports += `import a${i} from "./a${i}.bin";\n`;
  entries += `  ${JSON.stringify(urlPath)}: [a${i}, ${JSON.stringify(TYPES[extname(file)] ?? "application/octet-stream")}],\n`;
});
writeFileSync(join(OUT, "assets.mjs"), `${imports}\nexport const ASSETS = {\n${entries}};\n`);

writeFileSync(
  join(ROOT, "entry-embedded.mjs"),
  `import worker from "./worker.js";
import { ASSETS } from "./embedded/assets.mjs";
export * from "./worker.js";

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    const asset = ASSETS[pathname];
    if (asset && (request.method === "GET" || request.method === "HEAD")) {
      const immutable = pathname.startsWith("/_next/static/");
      return new Response(request.method === "HEAD" ? null : asset[0], {
        headers: {
          "content-type": asset[1],
          "cache-control": immutable ? "public, max-age=31536000, immutable" : "public, max-age=3600",
          "x-content-type-options": "nosniff",
        },
      });
    }
    return worker.fetch(request, env, ctx);
  },
};
`,
);
console.log(`Incrustados ${files.length} archivos estáticos en ${OUT}`);
