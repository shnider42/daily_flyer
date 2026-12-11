/** Shared allowlist for standalone co-op. Never reads or writes campaign saves. */
import {CHAPTERS} from './campaign.mjs';
import {OPERATIONS,getOperation} from './operation-catalog.mjs';
import {FIELD_TESTS,getFieldTest} from './field-tests.mjs';

export const COOP_DIFFICULTIES = Object.freeze(['story','standard','veteran']);
const entries = [
  ...CHAPTERS.filter(chapter=>chapter.mission).map(chapter=>({
    id:chapter.mission.id,title:chapter.title,year:chapter.year,date:chapter.date,
    location:chapter.location,description:chapter.summary||chapter.mission.objective,
    objective:chapter.mission.objective,group:chapter.year===1918?'WWI battles':'WWII campaign battles',
    kind:'campaign',chapterId:chapter.id,
  })),
  ...OPERATIONS.map(operation=>({
    id:operation.id,title:operation.title,year:operation.year,date:operation.date,
    location:operation.location,description:operation.summary,objective:operation.mission.objective,
    group:'WWII operations',kind:'operation',theaterLabel:operation.theaterLabel,
  })),
  ...FIELD_TESTS.map(test=>({
    id:`field:${test.id}`,title:test.title,year:test.year,date:String(test.year),
    location:'Isolated field test',description:test.description,objective:test.description,
    group:'Field tests',kind:'field-test',fieldTestId:test.id,
  })),
];
export const COOP_BATTLES = Object.freeze(entries.map(entry=>Object.freeze(entry)));
export const DEFAULT_COOP_BATTLE = COOP_BATTLES[0].id;

/** Return an independent, server-approved specification; never accept mission JSON. */
export function getCoopBattle(id) {
  if(typeof id!=='string')return null;
  const metadata=COOP_BATTLES.find(entry=>entry.id===id);if(!metadata)return null;
  if(metadata.kind==='campaign') {
    const chapter=CHAPTERS.find(entry=>entry.id===metadata.chapterId);
    return {...structuredClone(metadata),mission:{...structuredClone(chapter.mission),year:chapter.year},
      briefing:structuredClone(chapter.scenes||[]),debrief:structuredClone(chapter.debrief||[])};
  }
  if(metadata.kind==='operation') {
    const operation=getOperation(id);
    return {...structuredClone(metadata),mission:operation.mission,briefing:operation.briefing,
      debrief:operation.debrief,fictionNote:operation.fictionNote,viewpoint:operation.viewpoint};
  }
  const test=getFieldTest(metadata.fieldTestId);
  return {...structuredClone(metadata),mission:test.mission,options:test.options,
    briefing:[],debrief:[],checks:test.checks};
}
