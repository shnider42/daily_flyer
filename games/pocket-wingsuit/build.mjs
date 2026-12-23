import {rm,mkdir,cp,copyFile} from 'node:fs/promises'
await rm('site',{recursive:true,force:true})
await cp('public','site',{recursive:true})
const vendors={
  'three/build/three.module.min.js':'three.js',
  '@fontsource/barlow-condensed/files/barlow-condensed-latin-800-italic.woff2':'title.woff2',
  '@fontsource/barlow-condensed/files/barlow-condensed-latin-600-normal.woff2':'hud.woff2',
  '@fontsource/dm-sans/files/dm-sans-latin-600-normal.woff2':'body.woff2',
  'three/LICENSE':'three-license.txt',
  '@fontsource/dm-sans/LICENSE':'dm-sans-license.txt',
  '@fontsource/barlow-condensed/LICENSE':'barlow-license.txt'
}
await mkdir('site/lib',{recursive:true})
for(const [from,to] of Object.entries(vendors))await copyFile('node_modules/'+from,'site/lib/'+to)

