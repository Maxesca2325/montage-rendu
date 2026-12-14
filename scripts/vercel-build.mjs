import { execSync } from "node:child_process";
import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, ".vercel", "output");
const fn = join(out, "functions", "fn.func");

rmSync(out, { recursive: true, force: true });
execSync("npm run build:editeur", { cwd: root, stdio: "inherit" });

mkdirSync(fn, { recursive: true });
cpSync(join(root, "editeur", "dist"), join(out, "static"), { recursive: true });

await build({
  entryPoints: [join(root, "serveur", "vercel.ts")],
  outfile: join(fn, "index.mjs"),
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  banner: {
    js: [
      "import { createRequire as __cr } from 'node:module';",
      "import { fileURLToPath as __fu } from 'node:url';",
      "import { dirname as __dn } from 'node:path';",
      "const require = __cr(import.meta.url);",
      "globalThis.__MONTAGE_ROOT__ = __dn(__fu(import.meta.url));",
    ].join("\n"),
  },
  logLevel: "warning",
});

cpSync(
  join(root, "node_modules", "@resvg", "resvg-wasm", "index_bg.wasm"),
  join(fn, "index_bg.wasm"),
);

writeFileSync(
  join(fn, ".vc-config.json"),
  JSON.stringify(
    {
      runtime: "nodejs22.x",
      handler: "index.mjs",
      launcherType: "Nodejs",
      shouldAddHelpers: false,
      maxDuration: 60,
      memory: 1024,
    },
    null,
    2,
  ),
);

writeFileSync(
  join(out, "config.json"),
  JSON.stringify(
    {
      version: 3,
      routes: [
        {
          src: "^/(api/.*|mcp|oauth/.*|\\.well-known/.*)$",
          dest: "/fn?__p=/$1",
        },
        { handle: "filesystem" },
      ],
    },
    null,
    2,
  ),
);

console.log("Vercel output pret dans .vercel/output");
