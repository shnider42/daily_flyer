// A dispatch that follows through on the specific bargain at stake.
const cables = [
  ['Car six passes the bridge. The stationmaster counts 312 children on the far platform.',
   'The train remains at the border. Families spend the night by the station clock.'],
  ['Both announcers read the same bulletin. An address from the summit follows on both stations.',
   'The announcer replays the end of the broadcast. Neither capital can confirm when talks will resume.'],
  ['The ferry sounds its horn. The first bottles arrive at the clinic before dawn.',
   'The harbor stays dark. The clinic has to transfer its patients to the mainland.'],
  ['The presses run again. The first bundle lands on the steps with a new headline.',
   'The papers go out unchanged. By sunrise a crowd has gathered outside the summit.'],
  ['Both island mayors take their seats. One reaches for the microphone.',
   'The two mayors leave together. The reserved chairs stay empty.'],
  ['A caretaker cracks the valve in the school basement. The first radiator knocks.',
   'A notice goes up on the school gates. Classes are suspended until the heat returns.'],
  ['The clerks carry a new list outside. A woman finds both of her brothers on it.',
   'The families copy down the same old names. They will return in the morning.'],
  ['The choir boards the last flight. The conductor calls down the aisle for a head count.',
   'The departure board goes blank. Ground staff bring blankets to the gate.'],
  ['The ambassadors face the cameras side by side. Both flags are flying again.',
   'The flagpoles stand bare. The ambassador takes the first car to the airport.'],
  ['The sheds open. The crews move the flour indoors just before the rain gets worse.',
   'The crews cover what they can. The city bakers cut tomorrow’s orders in half.'],
  ['The interpreter reads the final line twice. For the first time all night, the drafts match.',
   'The interpreter leaves two versions on the table. No one agrees which one to print.'],
  ['The line stays open through dawn. An operator brings a chair to the last person in line.',
   'At midnight the call cuts out. A man in the queue keeps the receiver to his ear.']
];
export function dispatch(entry){
  return cables[entry.topic][entry.seals?0:1];
}
