import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const site = process.env.SITE;
const req = createRequire(path.join(site, "package.json"));
const load = async (n) => (await import(pathToFileURL(req.resolve(n)).href)).default;
const react = await load("@vitejs/plugin-react");
const tailwind = await load("@tailwindcss/vite");
const stub = (n) => path.join(here, "stubs", n);
export default {
  root: here,
  publicDir: path.join(site, "public"),
  plugins: [react(), tailwind()],
  define: { "process.env": {} },
  resolve: {
    dedupe: ["katex", "react", "react-dom", "@tanstack/react-query", "@tanstack/react-router"],
    alias: [
      { find: "@/integrations/supabase/client", replacement: stub("supabase.ts") },
      { find: "@/integrations/supabase/auth-middleware", replacement: stub("empty.ts") },
      { find: "@/lib/course-image", replacement: stub("course-image.ts") },
      { find: "@/lib/auth-store", replacement: stub("auth-store.ts") },
      { find: /^@tanstack\/react-start(\/.*)?$/, replacement: stub("start.ts") },
      { find: /^@\//, replacement: site + "/src/" },
      { find: /^(react|react-dom|react-router|@tanstack\/react-router|@tanstack\/react-query|lucide-react)(\/.*)?$/, replacement: site + "/node_modules/$1$2" },
    ],
  },
  build: { outDir: path.join(here, "dist"), emptyOutDir: true, minify: false },
  server: { fs: { strict: false } },
};
