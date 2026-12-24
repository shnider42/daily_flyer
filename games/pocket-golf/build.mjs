import {build} from 'esbuild'
import {mkdirSync,copyFileSync,readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
mkdirSync('dist',{recursive:true})
copyFileSync('crest.svg','dist/crest.svg')
for(const weight of [600,800,900])copyFileSync('node_modules/@fontsource/nunito/files/nunito-latin-'+weight+'-normal.woff2','dist/tour'+weight+'.woff2')
for(const lib of ['three','@fontsource/nunito'])copyFileSync('node_modules/'+lib+'/LICENSE','dist/'+lib.split('/').at(-1)+'-license.txt')
const {outputFiles}=await build({entryPoints:['main.js'],loader:{'.mp3':'binary'},write:false,bundle:true,minify:true,format:'iife',target:['safari15','es2020']})
let html=readFileSync('index.html','utf8')
for(const [ext,src] of [['js',outputFiles[0].text],['css',readFileSync('style.css')]]){
  const file='tour-'+createHash('sha256').update(src).digest('hex').slice(0,10)+'.'+ext
  writeFileSync('dist/'+file,src);html=html.replace('main.'+ext,file)
}
writeFileSync('dist/index.html',html)
