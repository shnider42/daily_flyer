import {build} from 'esbuild';
import {mkdirSync,copyFileSync,existsSync} from 'node:fs';
mkdirSync('dist',{recursive:true});
for (const file of ['index.html','style.css','favicon.svg','garden.mp3','honeywood.webp','ripple.webp','moonfen.webp']) if(existsSync(file))copyFileSync(file,'dist/'+file);
for (const [name,w] of [['russo-one',400],['barlow',700]]){
 const src='node_modules/@fontsource/'+name+'/';
 copyFileSync(src+'files/'+name+'-latin-'+w+'-normal.woff2','dist/'+name+'.woff2');
 copyFileSync(src+'LICENSE','dist/'+name+'-license.txt');
}
copyFileSync('node_modules/three/LICENSE','dist/three-license.txt');
await build({entryPoints:['game.js'],outfile:'dist/game.js',bundle:true,minify:true,format:'iife',target:['safari15','es2020']});
