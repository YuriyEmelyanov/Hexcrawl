// PT3 dungeon turns default to thirty MINUTES OF TABLE TIME, not in-fiction time.
// A master's configured duration is applied at the start of the next turn;
// the current turn retains its own duration (including while paused).
// A standalone candle waits for the Ref; a linked dungeon uses the host's automatic DT boundary.
const MINUTE_MS=60*1000;
export const DUNGEON_TURN_MINUTES=30;
export const MAX_DUNGEON_TURN_MINUTES=1440;
export const DUNGEON_TURN_MS=DUNGEON_TURN_MINUTES*MINUTE_MS;
const integer=value=>Number.isSafeInteger(value)&&value>=0;
export function readDungeonTurnMinutes(value){
 return integer(value)&&value>=1&&value<=MAX_DUNGEON_TURN_MINUTES?value:undefined;
}
const minutesOf=value=>readDungeonTurnMinutes(value?.durationMinutes)??DUNGEON_TURN_MINUTES;
const durationOf=value=>minutesOf(value)*MINUTE_MS;
export function readDungeonClock(value){
 if(!value||typeof value!=='object'||Array.isArray(value)||!integer(value.turn)||value.turn<1||
    value.durationMinutes!==undefined&&!readDungeonTurnMinutes(value.durationMinutes)||
    !integer(value.elapsedMs)||value.elapsedMs>durationOf(value)||
    !(value.runningSince===null||integer(value.runningSince))||typeof value.shared!=='boolean')return;
 return {turn:value.turn,elapsedMs:value.elapsedMs,runningSince:value.runningSince,shared:value.shared,durationMinutes:minutesOf(value)};
}
export function dungeonElapsed(clock,now=Date.now()){
 if(!clock)return 0;
 return Math.min(durationOf(clock),clock.elapsedMs+(clock.runningSince===null?0:Math.max(0,now-clock.runningSince)));
}
export function changeDungeonClock(clock,op,now=Date.now(),configuredMinutes=minutesOf(clock)){
 if(!integer(now)||!readDungeonTurnMinutes(configuredMinutes))return null;
 if(op==='start')return clock?null:{turn:1,elapsedMs:0,runningSince:now,shared:true,durationMinutes:configuredMinutes};
 if(!clock)return null;
 const elapsedMs=dungeonElapsed(clock,now),duration=durationOf(clock);
 if(op==='end')return undefined;
 if(op==='pause'&&elapsedMs<duration&&clock.runningSince!==null)return {...clock,elapsedMs,runningSince:null};
 if(op==='resume'&&elapsedMs<duration&&clock.runningSince===null)return {...clock,runningSince:now};
 if(op==='next'){
  const turn=clock.turn+1;
  return integer(turn)?{...clock,turn,elapsedMs:0,runningSince:now,durationMinutes:configuredMinutes}:null;
 }
 if(op==='hide'&&clock.shared)return {...clock,shared:false};
 if(op==='share'&&!clock.shared)return {...clock,shared:true};
 return null;
}
export function dungeonClockDisplay(clock,master,now=Date.now()){
 if(!clock||!master&&!clock.shared)return;
 const elapsedMs=dungeonElapsed(clock,now);
 return {turn:clock.turn,elapsedMs,running:clock.runningSince!==null&&elapsedMs<durationOf(clock),durationMinutes:minutesOf(clock)};
}
export function dungeonTurn(display,deltaMs=0){
 if(!display||!integer(display.turn)||display.turn<1||!integer(display.elapsedMs)||
    display.durationMinutes!==undefined&&!readDungeonTurnMinutes(display.durationMinutes)||
    display.elapsedMs>durationOf(display)||typeof display.running!=='boolean')return;
 const duration=durationOf(display);
 const elapsed=Math.min(duration,display.elapsedMs+(display.running?Math.max(0,Math.floor(deltaMs)):0));
 const seconds=Math.ceil((duration-elapsed)/1000);
 const complete=elapsed===duration;
 return {number:display.turn,remaining:String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0'),
   running:display.running&&!complete,complete,fraction:(duration-elapsed)/duration};
}
