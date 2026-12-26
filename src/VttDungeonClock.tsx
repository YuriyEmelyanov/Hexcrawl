import {useEffect,useState} from 'react';
import {DUNGEON_TURN_MINUTES,MAX_DUNGEON_TURN_MINUTES,readDungeonTurnMinutes,dungeonTurn,type DungeonClock,type DungeonClockDisplay,type DungeonClockOperation} from '../scripts/vtt-preview/dungeon-clock.mjs';

export function VttDungeonClock({clock,display,language,disabled,send,hidden=false,configuredMinutes=DUNGEON_TURN_MINUTES}:{
 clock?:DungeonClock;display?:DungeonClockDisplay;language:'ru'|'en';disabled:boolean;hidden?:boolean;configuredMinutes?:number;
 send?:(op:DungeonClockOperation)=>void;
}){
 const ru=language==='ru';
 // Calculate time from the elapsed duration measured by the host rather than
 // the guest's wall clock, which can run in another timezone or be inaccurate.
 const [receipt,setReceipt]=useState(()=>performance.now());
 const [tick,setTick]=useState(()=>performance.now());
 useEffect(()=>{const now=performance.now();setReceipt(now);setTick(now);
  if(!display?.running)return;
  const timer=window.setInterval(()=>setTick(performance.now()),200);
  return ()=>window.clearInterval(timer);
 },[display]);
 const dt=dungeonTurn(display,tick-receipt);
 const t=(r:string,en:string)=>ru?r:en;
 if(!dt)return send&&<button type="button" className="secondary vtt-dungeon-start" data-dungeon-start hidden={hidden} disabled={disabled}
  title={t(`Войти в подземелье и начать первый ход (${configuredMinutes} мин реального времени)`,`Enter dungeon and start the first turn (${configuredMinutes} minutes of real time)`)} onClick={()=>send('start')}
  aria-label={t('Начать ход подземелья','Start dungeon turn')}><svg viewBox="0 0 28 34" height="27" width="23" aria-hidden="true">
   <path d="M3 30H25L22 33H6Z" fill="currentColor"/><rect x="9" y="12" width="10" height="18" rx="1" fill="none" stroke="currentColor"/><path d="M14 12V9M14 8C8 5 13 3 14 0C15 3 20 5 14 8Z" fill="currentColor"/></svg></button>;
 const top=30-18*dt.fraction,color=dt.fraction*(display?.durationMinutes??DUNGEON_TURN_MINUTES)<1?'#ca7860':'#efe0a5';
 const action=(op:DungeonClockOperation,label:string,icon:string)=><button type="button" data-dungeon-op={op} aria-label={label} title={label} disabled={disabled} onClick={()=>send?.(op)}>{icon}</button>;
 return <div className="vtt-dungeon-clock" data-dungeon-clock hidden={hidden} data-dungeon-running={dt.running} data-dungeon-turn={dt.number} data-dungeon-duration={display?.durationMinutes??DUNGEON_TURN_MINUTES} data-dungeon-complete={dt.complete}>
  <div className="vtt-dungeon-readout">
   <svg viewBox="0 -4 28 38" height="31" width="26" aria-hidden="true">
    <path d="M3 30H25L22 33H6Z" fill="currentColor"/>
    <rect x="9" y={top} width="10" height={30-top} rx="1" fill={color} stroke="currentColor"/>
    <path d={'M14 '+top+'v-3'} stroke="currentColor" strokeWidth="1.2"/>
    {!dt.complete&&<path d={'M14 '+(top-4)+'c-6 -3 -1 -7 0 -11c1 4 6 8 0 11Z'} fill="#e2aa5d" stroke="#ae7442" strokeWidth=".7" opacity={dt.running?1:.6}/>}
   </svg>
   <div><small>{t('Ход','Turn')} {dt.number}</small><strong data-dungeon-remaining role="timer">{dt.remaining}</strong>{!dt.running&&<small role="status">{dt.complete?t('Ход окончен','Turn ended'):t('Пауза','Paused')}</small>}</div>
  </div>
  {send&&<div className="vtt-dungeon-actions">
   {!dt.complete&&(dt.running?action('pause',t('Пауза','Pause'),'Ⅱ'):action('resume',t('Продолжить','Resume'),'▶'))}
   {action('next',dt.complete?t('Начать следующий ход','Start next turn'):t('Завершить текущий ход и начать следующий','End current turn and start the next'),'»')}
   {clock?.shared?action('hide',t('Скрыть таймер от игроков','Hide clock from players'),'◉'):action('share',t('Показать таймер игрокам','Share clock with players'),'⊘')}
   {action('end',t('Закончить исследование подземелья','End dungeon exploration'),'■')}
  </div>}
 </div>;
}

// The field is a game setting, not a local widget preference or current-turn edit.
export function VttDungeonDurationSetting({value,active,language,disabled,save}:{
 value:number;active?:number;language:'ru'|'en';disabled:boolean;save:(minutes:number)=>Promise<boolean|undefined>;
}){
 const ru=language==='ru';
 const [draft,setDraft]=useState(String(value));
 useEffect(()=>setDraft(String(value)),[value]);
 const parsed=draft.trim()!==''&&readDungeonTurnMinutes(Number(draft));
 const valid=typeof parsed==='number';
 return <form className="vtt-dungeon-duration-setting" onSubmit={async event=>{
  event.preventDefault();
  if(valid&&parsed!==value&&!disabled)await save(parsed);
 }}>
  <label>{ru?'Длительность хода, мин':'Turn duration, min'}
   <input type="number" data-vtt-dungeon-duration min={1} max={MAX_DUNGEON_TURN_MINUTES} step={1} required value={draft} disabled={disabled}
     onChange={event=>setDraft(event.currentTarget.value)}/></label>
  <button type="submit" data-vtt-dungeon-duration-save className="secondary" disabled={disabled||!valid||parsed===value}
    aria-label={ru?'Установить длительность хода':'Set turn duration'} title={ru?'Установить длительность хода':'Set turn duration'}>✓</button>
  {active!==undefined&&active!==value&&<small role="status">{ru?`Текущий ход: ${active} мин. Новая длительность — со следующего хода.`:`Current turn: ${active} min. New duration applies to the next turn.`}</small>}
 </form>
}
