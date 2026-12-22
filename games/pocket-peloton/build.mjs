import {cpSync,copyFileSync,rmSync} from 'node:fs';
rmSync('site',{recursive:true,force:true});
cpSync('public','site',{recursive:true});
const copy=(from,to)=>copyFileSync('node_modules/'+from,'site/'+to);
copy('three/build/three.module.js','three.module.js');
copy('three/LICENSE','three-LICENSE.txt');
for(const [font,styles] of [['barlow-condensed',['900-italic','800-normal']],['dm-sans',['700-normal','500-normal']]]){
  copy('@fontsource/'+font+'/LICENSE',font+'-LICENSE.txt');
  for(const style of styles)copy('@fontsource/'+font+'/files/'+font+'-latin-'+style+'.woff2',font+'-'+style+'.woff2');
}
