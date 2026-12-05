/** Authored close-range acoustic details. Numbers describe a game mix, never
 * measured pressure levels or material/ammunition specifications. A body and
 * gas/energy decay stay audible underneath recorded reports; target contacts
 * reuse only the timbre, not the gunshot itself. */
const freeze = value => { if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); } return value; };
const detail = (body, vent, impact, mode = 'ballistic') => ({body,vent,impact,mode});
// body: frequency, end frequency, duration, gain.
// vent: onset, duration, gain, frequency, end frequency.
// impact: contact pitch, body weight, debris texture, settling time.
export const WEAPON_ACOUSTIC_DETAILS = freeze({
  'red-ryder':detail([620,410,.062,.008],[.012,.065,.014,1550,740],[1.28,.22,.18,.72]),
  'ruger-1022':detail([360,210,.083,.018],[.019,.112,.024,2300,1050],[1.21,.38,.43,.83]),
  cz457:detail([415,245,.112,.016],[.026,.154,.021,2900,1420],[1.25,.34,.40,.89]),
  glock17:detail([248,130,.116,.029],[.021,.102,.032,1750,620],[1.08,.57,.63,.93]),
  m1911:detail([158,79,.225,.039],[.036,.198,.037,1100,380],[.87,.79,.58,1.08]),
  glock22:detail([282,113,.151,.033],[.017,.125,.031,2180,710],[1.13,.65,.70,.97]),
  remington700:detail([179,66,.290,.045],[.038,.235,.039,2560,690],[1.19,.85,.89,1.05]),
  winchester94:detail([192,88,.216,.039],[.029,.185,.033,1420,455],[1.03,.82,.75,1.10]),
  garand:detail([161,61,.282,.048],[.046,.227,.043,1820,520],[1.14,.92,.91,1.07]),
  mosin:detail([127,47,.385,.053],[.058,.322,.046,2050,410],[1.16,.97,.94,1.13]),
  barrett:detail([106,39,.485,.067],[.024,.390,.061,1240,285],[.95,1.35,1.19,1.20]),
  boys:detail([84,31,.590,.075],[.039,.520,.067,910,220],[.82,1.48,1.30,1.25]),
  m249:detail([312,148,.079,.024],[.019,.080,.027,2820,920],[1.23,.72,.90,.87]),
  'brown-bess':detail([151,44,.470,.057],[.063,.670,.058,1280,255],[.76,1.02,.93,1.35]),
  remington870:detail([187,67,.257,.048],[.037,.249,.045,1560,490],[.96,.48,.66,1.12]),
  akm:detail([231,91,.093,.035],[.026,.104,.032,2230,620],[1.11,.85,.92,.95]),
  mp5:detail([341,164,.055,.024],[.014,.059,.023,2670,1160],[1.15,.59,.61,.81]),
  fal:detail([173,58,.258,.046],[.033,.239,.041,2430,610],[1.17,.96,.97,1.09]),
  trg42:detail([133,44,.379,.058],[.028,.342,.051,2790,550],[1.22,1.13,1.12,1.15]),
  marlin1895:detail([119,41,.319,.052],[.043,.284,.045,1140,310],[.85,1.06,.96,1.19]),
  'lahti-l39':detail([73,27,.805,.082],[.031,.660,.075,1540,245],[.80,1.66,1.42,1.35]),
  xm109:detail([64,25,.940,.088],[.044,.755,.080,1180,195],[.73,1.82,1.55,1.42]),
  'kestrel-coil':detail([317,89,.424,.050],[.033,.438,.044,5700,1250],[1.32,1.12,1.40,1.03],'coil'),
  'helios-plasma':detail([143,38,.685,.063],[.071,.920,.064,1480,280],[.89,1.18,.72,1.45],'plasma'),
  'vesper-sonic':detail([91,29,.820,.079],[.041,.710,.052,620,170],[.68,1.70,1.10,1.32],'resonance'),
});
export function getAcousticDetail(weaponOrId) {
  const id = typeof weaponOrId === 'string' ? weaponOrId : weaponOrId?.id;
  return Object.hasOwn(WEAPON_ACOUSTIC_DETAILS,id) ? WEAPON_ACOUSTIC_DETAILS[id] : null;
}
export function createReportDetailLayers(weaponOrId) {
  const detail = getAcousticDetail(weaponOrId);
  if (!detail) return [];
  const [frequency,endFrequency,duration,gain] = detail.body;
  const [at,airDuration,airGain,airFrequency,airEnd] = detail.vent;
  return [
    {kind:'tone',role:'signature',detail:'structure',at:.006,duration,gain,frequency,endFrequency,wave:'sine',attack:.003,hold:.007},
    {kind:'noise',role:'signature',detail:detail.mode==='ballistic'?'muzzle-gas':'energy-decay',at,duration:airDuration,gain:airGain,frequency:airFrequency,endFrequency:airEnd,filter:'bandpass',q:.64,attack:.006,hold:Math.min(.045,airDuration*.1)},
  ];
}
