// The four invented clubs: names, short codes, kit colours and crowd colours, plus squad names
// built from syllables so every player has a name on the back of the shirt.
import { createRandom } from './random.js';

export const CLUBS = [
  {
    name: 'Harbor Herons',
    code: 'HER',
    shirt: '#e8f4f2',
    trim: '#0f8f86',
    shorts: '#0f8f86',
    socks: '#e8f4f2',
    number: '#0b5f59',
    keeper: '#f2c14e',
    crowd: ['#0f8f86', '#e8f4f2', '#16b3a7'],
    motto: 'Wings over the water',
  },
  {
    name: 'Copper Foxes',
    code: 'CFX',
    shirt: '#e2672b',
    trim: '#1b1b1f',
    shorts: '#1b1b1f',
    socks: '#e2672b',
    number: '#1b1b1f',
    keeper: '#7ad0ff',
    crowd: ['#e2672b', '#1b1b1f', '#f59a5c'],
    motto: 'Quick, clever, relentless',
  },
  {
    name: 'Northgate Owls',
    code: 'NGO',
    shirt: '#1d2d6b',
    trim: '#f0c419',
    shorts: '#f4f4f4',
    socks: '#1d2d6b',
    number: '#f0c419',
    keeper: '#9be15d',
    crowd: ['#1d2d6b', '#f0c419', '#3a4fa8'],
    motto: 'Eyes open, night shift',
  },
  {
    name: 'Ember Vale',
    code: 'EMV',
    shirt: '#b3203a',
    trim: '#ffd8a8',
    shorts: '#ffffff',
    socks: '#b3203a',
    number: '#ffffff',
    keeper: '#34d1bf',
    crowd: ['#b3203a', '#ffffff', '#e0475f'],
    motto: 'Kindled at the valley mill',
  },
];

const FIRST = ['Ari', 'Bo', 'Cai', 'Dara', 'Eli', 'Fen', 'Ged', 'Hal', 'Iko', 'Jun', 'Kit', 'Lio', 'Mak', 'Nils', 'Oro', 'Pim', 'Rui', 'Sol', 'Tavi', 'Ulo', 'Vik', 'Wes', 'Yan', 'Zeb'];
const START = ['Bram', 'Cor', 'Dal', 'Esk', 'Fal', 'Gar', 'Hol', 'Kes', 'Lun', 'Mor', 'Nor', 'Ost', 'Pel', 'Quil', 'Ros', 'Sten', 'Tor', 'Var', 'Wen'];
const END = ['by', 'dale', 'ford', 'gard', 'ley', 'mere', 'ner', 'ova', 'ric', 'sen', 'stad', 'ton', 'vik', 'well'];

/** Eleven shirt numbers and names for a club, the same every match. */
export function squadFor(clubIndex) {
  const rng = createRandom(9001 + clubIndex * 131);
  const numbers = [1, 2, 5, 4, 3, 7, 6, 8, 11, 9, 10];
  const used = new Set();
  return numbers.map((number) => {
    let surname;
    do surname = rng.pick(START) + rng.pick(END);
    while (used.has(surname));
    used.add(surname);
    return { number, first: rng.pick(FIRST), surname };
  });
}
