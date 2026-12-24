import {fresh} from './logic.js';

const patterns = ['plain', 'spots', 'stripes', 'blaze', 'stars'];
const skills = ['run', 'swim'];
const names = ['Mochi', 'Pebble', 'Peach', 'Biscuit', 'Poppy', 'Bean', 'Puddle', 'Clover',
 'Mallow', 'Kiwi', 'Cocoa', 'Sunny', 'Miso', 'Cedar', 'Bramble', 'Fennel'];

// The original pair keep their familiar solid coats, but each carries a
// recessive pigment and marking that can surface in the very first clutch.
export function founder(i) {
 const skill = skills[i];
 return {
  uid:i, species:i, color:i, pattern:'plain', skill, generation:1, parents:[], parentNames:[],
  genes:{color:[i,i+4], pattern:['plain',i ? 'stripes' : 'spots'], affinity:[skill,skill]}
 };
}

const guests = [
 {name:'Sprig', species:0, color:3, pattern:'spots'},
 {name:'Plum',  species:1, color:2, pattern:'blaze'},
 {name:'Pearl', species:1, color:7, pattern:'stars'}
];

// Guests never occupy a slot. Rotating by generation keeps a new partner
// available when all the pets in the player's garden are closely related.
export function guestMate(s) {
 const p = s.pets[s.selected];
 let i = (p.generation-1) % guests.length;
 while (p.parents.includes(-1-i)) i = (i+1) % guests.length;
 const guest = guests[i], {color, pattern, species} = guest;
 return {
  ...founder(species), ...guest, uid:-1-i, born:true, bond:100,
  genes:{color:[color,color], pattern:[pattern,pattern], affinity:[skills[species],skills[species]]}
 };
}

function pairFor(s, guest) {
 return guest ? [s.pets[s.selected],guestMate(s)] : s.pets;
}

export function breedBlock(s, guest=false) {
 if (guest && s.nextId <= 2) return 'Make your first egg with the two garden pets.';
 const [a,b] = pairFor(s, guest);
 if (!a.born || !b.born) return guest ? 'Hatch the selected egg first.' : 'Hatch both eggs first.';
 if (a.uid === b.uid || a.parents.includes(b.uid) || b.parents.includes(a.uid)
  || a.parents.some(id => b.parents.includes(id))) return 'Close relatives. Try a guest or switch pets.';
 if (a.bond < 15 || b.bond < 15) return guest ? 'Raise this pet’s bond to 15.' : 'Raise both pets’ bond to 15.';
 if (s.berries < 4) return 'Gather 4 berries to make an egg.';
 return '';
}

// Alleles pass independently. The displayed coat is a blend, so a hidden
// pigment can skip generations instead of being replaced by the new color.
const blends = new Map([
 ['0,1',2], // amber + sky → lilac
 ['0,5',5], // amber + mint → mint
 ['1,4',4], // sky + rose → rose
 ['4,5',6], // rose + mint → sunset
 ['2,3',7], // lilac + lime → pearl
 ['1,3',5], // sky + lime → mint
 ['0,4',6]  // amber + rose → sunset
]);

function childGenes(a, b, rng) {
 const pick = pair => pair[rng() < .5 ? 0 : 1];
 const inherit = key => [pick(a.genes[key]),pick(b.genes[key])];
 const genes = {color:inherit('color'), pattern:inherit('pattern'), affinity:inherit('affinity')};
 const pigments = [...genes.color].sort().join(',');
 const color = blends.get(pigments) ?? pick(genes.color);
 const markings = genes.pattern.filter(m => m !== 'plain');
 const pattern = markings.includes('spots') && markings.includes('stripes') ? 'stars'
  : markings.length === 2 ? pick(markings) : markings[0] || 'plain';
 return {genes, color, pattern, skill:pick(genes.affinity), species:pick([a.species,b.species])};
}

function eggName(s) {
 const used = new Set([...s.pets,...s.reserve,...guests].map(p => p.name.toLowerCase()));
 let i = s.nextId - 2, name;
 do {
  const suffix = Math.floor(i / names.length);
  name = names[i % names.length] + (suffix ? suffix+1 : '');
  i++;
 } while (used.has(name.toLowerCase()));
 return name;
}

export function breed(s, rng=Math.random, guest=false) {
 if (breedBlock(s,guest)) return null;
 const [a,b] = pairFor(s,guest);
 const traits = childGenes(a,b,rng);
 // Start with a clean pet. Learned skills, records, worn parts, alignment
 // and prizes belong to the parents and are never copied with the genes.
 const egg = {
  ...fresh().pets[traits.species], ...traits, uid:s.nextId, name:eggName(s),
  generation:Math.max(a.generation,b.generation)+1, parents:[a.uid,b.uid], parentNames:[a.name,b.name],
  run:traits.species === 0 ? 23 : 19, swim:traits.species === 1 ? 23 : 19
 };
 egg[traits.skill] += 5;
 s.reserve.push(egg);
 s.nextId++;
 s.berries -= 4;
 return egg;
}

export function swap(s, index, reserveIndex) {
 if (![0,1].includes(index) || !Number.isInteger(reserveIndex) || !s.reserve[reserveIndex]) return false;
 const arriving = s.reserve[reserveIndex];
 s.reserve[reserveIndex] = s.pets[index];
 s.pets[index] = arriving;
 arriving.x = index*2-1;
 arriving.z = 3.2;
 s.selected = index;
 return true;
}

const isPair = (pair, valid) => Array.isArray(pair) && pair.length === 2 && pair.every(valid);
const isColor = c => Number.isInteger(c) && c >= 0 && c < 8;
const isPattern = m => patterns.includes(m);
const isSkill = k => skills.includes(k);

export function validHeritage(p) {
 if (!p || !Number.isSafeInteger(p.uid) || p.uid < 0 || ![0,1].includes(p.species)
  || !Number.isSafeInteger(p.generation) || p.generation < 1 || p.generation > Math.max(1,p.uid)
  || !isColor(p.color) || !isPattern(p.pattern) || !isSkill(p.skill)
  || !isPair(p.genes?.color,isColor) || !isPair(p.genes.pattern,isPattern)
  || !isPair(p.genes.affinity,isSkill) || !p.genes.affinity.includes(p.skill)) return false;
 if (p.uid < 2) return p.generation === 1 && Array.isArray(p.parents) && p.parents.length === 0
  && Array.isArray(p.parentNames) && p.parentNames.length === 0;
 return p.generation > 1 && isPair(p.parents,id => Number.isSafeInteger(id) && id >= -guests.length && id < p.uid)
  && p.parents[0] >= 0 && p.parents[0] !== p.parents[1]
  && isPair(p.parentNames,n => typeof n === 'string' && n.length <= 12);
}
