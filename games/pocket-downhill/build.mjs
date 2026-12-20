import { copyFileSync, mkdirSync } from 'node:fs';
mkdirSync('site/assets', {recursive:true});
for (const name of ['core','module']) {
  const file = 'three.' + name + '.min.js';
  copyFileSync('node_modules/three/build/' + file, 'site/' + file);
}
for (const font of ['barlow-condensed-latin-900-italic','barlow-condensed-latin-700-normal','barlow-latin-500-normal','barlow-latin-700-normal']) {
  const family = font.split('-latin')[0];
  copyFileSync('node_modules/@fontsource/' + family + '/files/' + font + '.woff2', 'site/assets/' + font + '.woff2');
}
copyFileSync('node_modules/@fontsource/barlow/LICENSE','site/assets/barlow-license.txt');
copyFileSync('node_modules/@fontsource/barlow-condensed/LICENSE','site/assets/barlow-condensed-license.txt');
copyFileSync('node_modules/three/LICENSE','site/assets/three-license.txt');
