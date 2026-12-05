// Authored presentation, not measured weapon or material performance. Each gun
// has its own plume, flash, venting and impact signature; budgets live in effects.
const freeze = Object.freeze;
const color = (...rgb) => freeze(rgb);
const smoke = color(.73,.77,.75), powder = color(.87,.88,.81);
const hot = color(1,.61,.22), white = color(.80,.94,1), violet = color(.68,.40,1), blue = color(.27,.77,1);
const profile = (kind,count,life,size,density,flashLife,flashScale,ports,casingScale,extra={}) => freeze({
  kind,count,life,size,density,flashLife,flashScale,ports,casingScale,
  flashColor:hot,smokeColor:smoke,sparkColor:hot,shock:0,streak:0,vent:.16,
  impactScatter:1,impactDust:1,impactDuration:1,energyMode:'kinetic',...extra,
});
export const WEAPON_VISUAL_PROFILES = freeze({
  'red-ryder':profile('air',0,0,0,0,0,0,0,.1,{vent:0,impactScatter:.28,impactDust:.30,impactDuration:.55}),
  'ruger-1022':profile('rimfire',5,.86,.044,.21,.024,.56,0,.42,{vent:.12,impactScatter:.61,impactDust:.65,impactDuration:.72}),
  cz457:profile('rimfire',4,.94,.042,.20,.021,.47,0,.43,{vent:.08,impactScatter:.58,impactDust:.62,impactDuration:.76}),
  glock17:profile('pistol',7,1.12,.070,.25,.035,.86,0,.72,{impactScatter:.88,impactDuration:.88}),
  m1911:profile('pistol',8,1.44,.082,.29,.048,1.0,0,.90,{impactScatter:1.04,impactDust:1.10,impactDuration:1.05}),
  glock22:profile('pistol',7,1.23,.074,.27,.033,.94,0,.79,{impactScatter:1.12,impactDust:.96,impactDuration:.91}),
  remington700:profile('rifle',10,1.54,.079,.28,.040,1.06,0,1.12,{vent:.12,impactScatter:1.18,impactDuration:1.11}),
  winchester94:profile('rifle',10,1.67,.084,.30,.047,1.01,0,1.04,{vent:.13,impactScatter:1.04,impactDust:1.11,impactDuration:1.08}),
  garand:profile('rifle',11,1.63,.084,.30,.044,1.13,0,1.16,{vent:.20,impactScatter:1.23,impactDuration:1.13}),
  mosin:profile('rifle',13,1.94,.091,.34,.057,1.24,0,1.18,{vent:.10,impactScatter:1.28,impactDust:1.20,impactDuration:1.21}),
  barrett:profile('heavy',19,2.55,.126,.39,.068,1.41,6,1.55,{shock:.37,vent:.33,impactScatter:1.48,impactDust:1.38,impactDuration:1.32}),
  boys:profile('heavy',23,2.96,.141,.44,.079,1.56,8,1.70,{shock:.48,vent:.31,impactScatter:1.67,impactDust:1.51,impactDuration:1.43}),
  m249:profile('rifle',8,1.23,.071,.27,.028,.93,2,.78,{vent:.28,impactScatter:1.05,impactDust:.88,impactDuration:.91}),
  'brown-bess':profile('black-powder',34,5.2,.17,.57,.085,1.40,0,0,{smokeColor:powder,vent:.55,impactScatter:1.23,impactDust:1.32,impactDuration:1.35}),
  remington870:profile('shotgun',15,2.05,.103,.34,.062,1.23,0,1.43,{vent:.26,impactScatter:.75,impactDust:.78,impactDuration:.92}),
  akm:profile('rifle',10,1.48,.086,.31,.039,1.08,3,1.02,{vent:.24,impactScatter:1.12,impactDust:1.08,impactDuration:1.01}),
  mp5:profile('pistol',7,1.2,.076,.27,.030,.79,2,.73,{vent:.19,impactScatter:.91,impactDust:.82,impactDuration:.84}),
  fal:profile('rifle',12,1.73,.089,.33,.046,1.16,4,1.14,{vent:.23,impactScatter:1.26,impactDust:1.16,impactDuration:1.15}),
  trg42:profile('heavy',14,2.0,.105,.35,.055,1.23,6,1.25,{shock:.20,vent:.19,impactScatter:1.35,impactDust:1.25,impactDuration:1.25}),
  marlin1895:profile('rifle',15,2.1,.112,.34,.063,1.28,0,1.27,{vent:.20,impactScatter:1.39,impactDust:1.42,impactDuration:1.30}),
  'lahti-l39':profile('heavy',28,3.40,.158,.46,.088,1.77,10,2.10,{shock:.62,vent:.42,impactScatter:1.84,impactDust:1.70,impactDuration:1.52}),
  xm109:profile('heavy',30,3.65,.176,.49,.096,1.94,10,2.35,{shock:.76,vent:.47,impactScatter:1.95,impactDust:1.85,impactDuration:1.63}),
  'kestrel-coil':profile('coil',9,1.25,.060,.18,.055,1.08,6,1.05,{energyMode:'coil',flashColor:white,sparkColor:blue,smokeColor:color(.61,.80,.86),streak:1,shock:.26,vent:.30,impactScatter:1.61,impactDust:1.15,impactDuration:1.28}),
  'helios-plasma':profile('plasma',19,2.45,.115,.30,.13,1.38,4,1.18,{energyMode:'plasma',flashColor:color(1,.65,.18),sparkColor:color(1,.45,.18),smokeColor:color(.72,.59,.43),streak:.72,shock:.56,vent:.55,impactScatter:1.18,impactDust:1.40,impactDuration:1.65}),
  'vesper-sonic':profile('resonance',11,1.45,.10,.19,.075,.73,0,1.15,{energyMode:'sonic',flashColor:violet,sparkColor:violet,smokeColor:color(.66,.58,.79),streak:.30,shock:1,vent:.23,impactScatter:1.83,impactDust:1.70,impactDuration:1.80}),
});
const fallback=profile('rifle',9,1.45,.086,.28,.045,1,0,1);
export function getShotVisualProfile(weapon={}) {
  return WEAPON_VISUAL_PROFILES[weapon.id] || (weapon.feed==='reservoir'?WEAPON_VISUAL_PROFILES['red-ryder']:weapon.action==='muzzle'?WEAPON_VISUAL_PROFILES['brown-bess']:fallback);
}
export const MATERIAL_VISUAL_PROFILES=freeze({
  paper:freeze({color:'#dcd0ae',shape:freeze([1.35,1.0,.10]),gravity:1.25,drag:2.7,life:1.3,size:1.0,spin:5.4}),
  cardboard:freeze({color:'#bc9e71',shape:freeze([1.15,.80,.18]),gravity:3.0,drag:1.7,life:1.05,size:1.15,spin:4.2}),
  steel:freeze({color:'#b1b9b7',shape:freeze([1.1,.35,.22]),gravity:9.2,drag:.22,life:.9,size:.65,spin:8.0}),
  tin:freeze({color:'#b3c0c0',shape:freeze([1.50,.7,.09]),gravity:5.4,drag:1.15,life:1.1,size:1.3,spin:6.5}),
  glass:freeze({color:'#a3d8cf',shape:freeze([1.3,.7,.13]),gravity:7.7,drag:.30,life:1.15,size:.87,spin:7.2}),
  ceramic:freeze({color:'#dc8651',shape:freeze([1,.85,.24]),gravity:8.6,drag:.40,life:1.0,size:1.08,spin:5.5}),
  wood:freeze({color:'#c5a16c',shape:freeze([.35,2.8,.28]),gravity:5.6,drag:.75,life:1.35,size:1.05,spin:6.2}),
  concrete:freeze({color:'#c0bdae',shape:freeze([1.10,.82,.72]),gravity:9.0,drag:.20,life:1.0,size:1.3,spin:4.0}),
  water:freeze({color:'#9ec6d0',shape:freeze([.48,1.65,.48]),gravity:7.0,drag:.65,life:.85,size:.7,spin:.2}),
  earth:freeze({color:'#9e8e6b',shape:freeze([.8,.65,.7]),gravity:8.0,drag:.45,life:1.0,size:1.0,spin:3.8}),
});
export const getMaterialVisualProfile=material=>MATERIAL_VISUAL_PROFILES[material]||MATERIAL_VISUAL_PROFILES.earth;
