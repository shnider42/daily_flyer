/** Short battlefield cues; the complete wording remains in the paused Orders view. */
const OBJECTIVES=new Map([
  ['Hold the trench under Weber’s orders','Hold the trench'],
  ['Report to Feldwebel Weber','Report to Weber'],
  ['Wait for Weber’s whistle','Wait for the whistle'],
  ['Cross to the shell-hole line','Cross to the shell holes'],
  ['Secure the enemy trench','Secure the enemy trench'],
  ['Meet Jakob and Ernst at the junction','Meet Jakob and Ernst'],
  ['Bring Jakob and Ernst to the square','Reach the village square'],
  ['Hold the village square','Hold the square'],
  ['Withdraw with Jakob and Ernst','Withdraw with the squad'],
]);
export const compactObjective=text=>OBJECTIVES.get(text)||String(text||'Follow the field marker');
export const isSpokenOrder=text=>/^[^:]+:\s*[“"]/.test(String(text||''));
export function compactInteraction(text=''){
  if(!text)return '';
  if(text.startsWith('Help '))return 'Hold Help · '+text.slice(5);
  if(text==='Wait for the whistle — stay below the parapet')return 'Stay low · wait for the whistle';
  if(text==='Return to the ordered position')return 'Return to your position';
  if(text==='The bay is contested — defenders are still inside')return 'Trench contested · defenders inside';
  if(text==='Jakob and Ernst are moving along the captured trench')return 'Wait for Jakob and Ernst';
  if(text==='Recover your wounded squadmate before withdrawing')return 'Recover your wounded squadmate';
  if(text==='Bring Jakob and Ernst to the rear road')return 'Bring both men to the rear road';
  return String(text);
}
export function compactFieldMessage(text=''){
  if(isSpokenOrder(text))return '';
  if(text.startsWith('Incoming artillery'))return 'Incoming artillery · take cover';
  if(text.includes('is wounded.'))return text.split('is wounded.')[0]+'wounded · hold Help nearby';
  if(text.startsWith('Completed:'))return 'Order completed';
  if(text.startsWith('Smoke blocks'))return 'Smoke deployed';
  return String(text);
}
export function battleCue(hud,notice=''){
  return {text:notice||compactInteraction(hud?.interaction),alert:!!notice,
    progress:notice?0:Math.max(0,Math.min(1,hud?.interactionProgress||0))};
}
