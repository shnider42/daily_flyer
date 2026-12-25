// sRGB art direction. Reuse the same daylight, water and grass wherever sites
// share conditions. The units for mowing width and maintained surrounds are yards.
const skies = {
  clear:  [0x418dd3,0xc2d9e5,.37],
  marine: [0x679dc3,0xcad9db,.54],
  atlantic:[0x6288aa,0xc5d0d3,.64],
  upland: [0x3b82c7,0xb9d3e5,.45],
  warm:   [0x559dd3,0xd6e0de,.32],
  arid:   [0x5196cf,0xe5dac7,.10],
  trade:  [0x238ad4,0xbce1ea,.41]
}
// Fairway, putting surface, closely tended rough, exposed ground, sand,
// distance from a cut edge to the boundary with native vegetation.
const grounds = {
  georgia: [0x77b750,0xa1cd68,0x4b913e,0x776240,0xf7efde,12],
  meadow:  [0x72a74e,0x98c667,0x47793a,0x839352,0xf5e7c4,12],
  northern:[0x6da451,0x9bc86a,0x427840,0x888647,0xf5e2be,10],
  prairie: [0x83ab4c,0xaac762,0x657f32,0xc9ae67,0xefdbaa, 6],
  links:   [0x92aa56,0xb1c673,0x778839,0xb39e5c,0xe6d1a1, 4],
  irish:   [0x7da74d,0xa2c769,0x577e38,0xb8a158,0xeedbb2, 4],
  ocean:   [0x79aa56,0xa6c96d,0x507e39,0xafa561,0xffedc7, 8],
  pacific: [0x85ac56,0xaac768,0x5d803d,0xaf915f,0xf2dfbb, 8],
  tropic:  [0x66b357,0x9dce6a,0x398343,0x657839,0xffefce,11],
  lowland: [0x76ac53,0xa5c668,0x487d39,0xab9556,0xfaf0d9, 9],
  sandhill:[0x89ac51,0xacc870,0x78813f,0xb09a74,0xfce6c5, 1],
  sandbelt:[0x91a855,0xb2c16a,0x6f803f,0xb99b70,0xf7e6c4, 5],
  alpine:  [0x6ca957,0xa4ca74,0x407843,0x7d8a4e,0xf1e7c9, 7],
  sonoran: [0x69ac52,0x9ecd6e,0x477738,0xbb8c64,0xf8e6c5, 7],
  gulf:    [0x6bae54,0x9bcb67,0x467d3a,0xd7b478,0xffebc4,10],
  canyon:  [0x70ac53,0x9ece6a,0x46733b,0xc29872,0xffedc4, 5],
  savanna: [0x7eaa45,0xabc55d,0x546e30,0xb08d51,0xf5e1b7,10]
}
const water = {
  pond:0x266156, glacial:0x1b777c, bay:0x1c6278, north:0x285c71,
  pacific:0x0b5674, reef:0x008882, lake:0x1a607c, pool:0x1c7882
}
// Mowing follows the routing on links and some park courses. Crosscut
// and diagonal patterns occur on the more formally striped fairways.
const cuts = {
  plain: [0,9,.012,0], length:[0,7,.052,0], broad:[0,16,.063,0],
  diagonal:[.70,6,.064,0], diamond:[.78,6,.058,.034], cross:[1.57,6,.056,0]
}
function setting(ground,sky,wet,cut) {
  const [fair,green,rough,native,sand,margin]=grounds[ground]
  const [blue,haze,clouds]=skies[sky]
  const [angle,width,primary,secondary]=cuts[cut]
  return {fair,green,rough,native,sand,margin,blue,haze,clouds,water:water[wet],
    mowing:[Math.cos(angle)*Math.PI/width,Math.sin(angle)*Math.PI/width,primary,secondary]}
}

const sites = [
  setting('georgia','clear','pond','plain'),       // Augusta
  setting('meadow','clear','pond','diamond'),      // Aronimink
  setting('prairie','marine','bay','length'),      // Shinnecock
  setting('links','atlantic','north','plain'),     // Birkdale
  setting('ocean','marine','pacific','length'),    // Pebble
  setting('lowland','warm','pond','diamond'),      // Sawgrass
  setting('links','marine','north','broad'),       // Old Course
  setting('northern','clear','pond','length'),     // Brookline
  setting('tropic','trade','pacific','broad'),     // Kapalua
  setting('pacific','warm','pacific','diagonal'),  // Torrey
  setting('prairie','clear','pond','broad'),       // Oakmont
  setting('sandhill','warm','pond','plain'),       // Pinehurst
  setting('irish','atlantic','north','length'),    // Portrush
  setting('alpine','upland','glacial','length'),   // Banff
  setting('sonoran','arid','pool','diamond'),      // Scottsdale
  setting('irish','marine','north','plain'),       // Cabot
  setting('pacific','warm','pond','plain'),        // Riviera
  setting('lowland','marine','bay','length'),      // Kiawah
  setting('gulf','arid','pool','diagonal'),        // Majlis
  setting('sandbelt','clear','pond','plain'),      // Melbourne
  setting('alpine','clear','lake','cross'),        // Fuji
  setting('meadow','warm','pond','diamond'),       // Valderrama
  setting('prairie','marine','lake','cross'),      // Le Golf National
  setting('links','atlantic','pond','length'),     // Carnoustie
  setting('northern','clear','pond','broad'),      // Bethpage
  setting('prairie','marine','lake','plain'),      // Whistling Straits
  setting('links','marine','north','length'),      // Troon
  setting('irish','atlantic','north','plain'),     // County Down
  setting('irish','marine','north','length'),      // Ballybunion
  setting('savanna','warm','pond','length'),       // Leopard Creek
  setting('tropic','trade','reef','plain'),        // Teeth of the Dog
  setting('meadow','warm','pond','broad'),         // Southern Hills
  setting('sandbelt','trade','pool','plain'),      // Rio
  setting('tropic','warm','bay','diamond'),        // Serapong
  setting('ocean','clear','pacific','plain'),      // Cape Kidnappers
  setting('canyon','arid','pool','length')         // Wolf Creek
]
const range=setting('meadow','clear','pond','cross')
export function environment(ci) { return ci===-1?range:sites[ci] }
