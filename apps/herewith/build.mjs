import {build} from 'esbuild';
import {rm,cp,readFile,writeFile,rename} from 'node:fs/promises';
import {createHash} from 'node:crypto';
await rm("dist",{recursive:true,force:true});
await cp("public","dist",{recursive:true});
// Render serves .webmanifest as a binary download. Use its JSON MIME mapping.
await rename("dist/manifest.webmanifest","dist/manifest.json");
await build({entryPoints:["src/main.tsx"],bundle:true,external:["*.ttf","*.webp"],minify:true,jsx:"automatic",format:"esm",outdir:"dist",target:["es2022","safari16"],define:{"process.env.NODE_ENV":'"production"'}});
let html=await readFile("index.html","utf8");
for(const ext of ["js","css"]){
  const file="main."+ext;
  const hash=createHash("sha256").update(await readFile("dist/"+file)).digest("hex").slice(0,12);
  html=html.replace(file,file+"?v="+hash);
}
await writeFile("dist/index.html",html);
