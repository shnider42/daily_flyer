import {build} from 'esbuild'
import {mkdir,copyFile} from 'node:fs/promises'
await mkdir('dist',{recursive:true});
for(let f of ['index.html','garden.css','bright.mp3'])await copyFile(f,'dist/'+f);
for(let [name,n] of [['fredoka',600],['nunito',800]]){
 let path='node_modules/@fontsource/'+name+'/';
 await copyFile(path+'files/'+name+'-latin-'+n+'-normal.woff2','dist/'+name+'.woff2');
 await copyFile(path+'LICENSE','dist/'+name+'.txt')
}
await copyFile('node_modules/three/LICENSE','dist/three.txt');
await build({entryPoints:['main.js'],outfile:'dist/garden.js',minify:true,bundle:true,target:'es2020',format:'iife'});
