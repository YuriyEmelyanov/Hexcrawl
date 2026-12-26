import {parseChatDice,rollChatDice} from '../../src/vttDice.ts';
import {projectVttCalendar} from '../../src/vttCalendar.ts';
import {readRollHistory} from './roll-history.mjs';

// Commit the actual rest events with the same authoritative room write as
// the resource/time change. Delivery and recovery use the existing chat
// relay and history, never a second journal or a new dice throw.
export function appendCrowRestEvent(room,event){
 if(!room||!event||!['start','finish','interrupt','roll','encounter'].includes(event.kind)||!['gm','public'].includes(event.visibility))throw Error('Invalid rest event');
 let text=typeof event.text==='string'?{ru:event.text,en:event.text}:event.text;
 // Calendar settings are authoritative for audience. A public entry may
 // contain the game time only if the players could see it at that moment.
 const time=room.expedition?.clock&&room.calendar?.mode==='date-time'&&
   (event.visibility==='gm'?room.calendar.time:projectVttCalendar(room.calendar)?.time);
 if(time&&text)text={ru:text.ru+' · '+time,en:text.en+' · '+time};
 const rolls=[];
 const inputRolls=Array.isArray(event.rolls)?event.rolls: event.formula!==undefined?[event]:[];
 for(const input of inputRolls){
  const dice=parseChatDice(input.formula);
  if(!dice||!Array.isArray(input.faces))throw Error('Invalid recorded rest roll');
  const expected=dice.groups.flatMap(g=>Array(g.count).fill(g.sides));
  if(input.faces.length!==expected.length||input.faces.some((face,i)=>!Number.isInteger(face)||face<(expected[i]==='F'?-1:1)||face>(expected[i]==='F'?1:expected[i])))throw Error('Invalid recorded rest faces');
  let i=0;
  const reconstructed=rollChatDice(dice,()=>input.faces[i]-(expected[i++]==='F'?-1:1));
  if(input.total!==undefined&&input.total!==reconstructed.total)throw Error('Incorrect recorded rest total');
  rolls.push(reconstructed);
 }
 if(event.kind==='roll'&&!rolls.length)throw Error('Rest roll must include actual faces');
 const history=room.rollHistory??[];
 // Prefix with the history ordinal so simultaneous events sort in their
 // committed chronology in the archive. The UUID is only an event identity.
 const id=history.length.toString(16).padStart(16,'0')+crypto.randomUUID().replaceAll('-','')+crypto.randomUUID().replaceAll('-','').slice(0,16);
 const row=readRollHistory([{id,at:Date.now(),visibility:event.visibility,restEvent:{kind:event.kind,text},context:{actor:{role:'system'},...(room.calendar&&{calendar:room.calendar})},rolls}])?.[0];
 if(!row)throw Error('Invalid rest history event');
 return {...room,rollHistory:[...history,row]};
}
