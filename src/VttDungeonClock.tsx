import {useEffect,useRef,useState} from 'react';
import {DungeonMaps,DungeonEncounterMap} from './VttDungeonMaps';
import {DungeonGreed} from './VttDungeonGreed';
import type {DungeonChoice,DungeonView} from '../scripts/vtt-preview/dungeon-exploration.mjs';
import {DUNGEON_TURN_MINUTES,MAX_DUNGEON_TURN_MINUTES,readDungeonTurnMinutes,dungeonTurn,type DungeonClock,type DungeonClockDisplay,type DungeonClockOperation} from '../scripts/vtt-preview/dungeon-clock.mjs';

export function VttDungeonClock({clock,display,language,disabled,send,hidden=false,configuredMinutes=DUNGEON_TURN_MINUTES,dungeon,choices=[],inside=false,onDungeon,onOpenDungeon,onRest}:{
 clock?:DungeonClock;display?:DungeonClockDisplay;language:'ru'|'en';disabled:boolean;hidden?:boolean;configuredMinutes?:number;
 send?:(op:DungeonClockOperation)=>void;
 dungeon?:DungeonView;choices?:DungeonChoice[];inside?:boolean;onDungeon?:(op:string,fields?:Record<string,unknown>)=>Promise<boolean|undefined>;onOpenDungeon?:()=>void;onRest?:()=>void;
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
 const dialog=useRef<HTMLDialogElement>(null);
 const open=()=>dialog.current?.showModal();
 const close=()=>dialog.current?.close();
 useEffect(()=>{if(!dungeon&&!choices.length)dialog.current?.close();},[dungeon?.id,choices.length]);
 const t=(r:string,en:string)=>ru?r:en;
 if(dungeon?.resting)return <div className="vtt-dungeon-clock" data-dungeon-resting hidden={hidden}><button type="button" onClick={onRest}>{t('Отдых в подземелье','Dungeon rest')}</button></div>;
 if(!dt&&inside)return <div className="vtt-dungeon-clock" data-dungeon-inside>{t('Подземелье','Dungeon')}</div>;
 if(!dt)return send&&<><button type="button" className="secondary vtt-dungeon-start" data-dungeon-start hidden={hidden} disabled={disabled}
  title={t(`Войти в подземелье и начать первый ход (${configuredMinutes} мин реального времени)`,`Enter dungeon and start the first turn (${configuredMinutes} minutes of real time)`)} onClick={()=>choices.length?open():send('start')}
  aria-label={t('Начать ход подземелья','Start dungeon turn')}><svg viewBox="0 0 28 34" height="27" width="23" aria-hidden="true">
   <path d="M3 30H25L22 33H6Z" fill="currentColor"/><rect x="9" y="12" width="10" height="18" rx="1" fill="none" stroke="currentColor"/><path d="M14 12V9M14 8C8 5 13 3 14 0C15 3 20 5 14 8Z" fill="currentColor"/></svg></button>{choices.length>0&&<dialog ref={dialog} className="vtt-dungeon-dialog"><header><strong>{t('Вход в подземелье','Enter dungeon')}</strong><button type="button" onClick={close} aria-label={t('Закрыть','Close')}>×</button></header>{choices.map(c=><button type="button" key={c.pointId} disabled={disabled} data-dungeon-enter={c.pointId} onClick={async()=>{if(await onDungeon?.('enter',{pointId:c.pointId}))close();}}>{c.label||t('Точка интереса','Point of interest')}</button>)}</dialog>}</>;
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
  {dungeon&&onDungeon&&<><div className="vtt-dungeon-actions">
   <button type="button" onClick={onOpenDungeon} data-dungeon-expand title={t('Подземелье','Dungeon')} aria-label={t('Подземелье','Dungeon')}>☷{dungeon.encounters.length?` !${dungeon.encounters.length}`:''}</button>
   <button type="button" data-dungeon-op="next" disabled={disabled} aria-label={t('Завершить текущий ход и начать следующий','End current turn and start the next')} title={t('Завершить ход: свет и встреча','End turn: light and encounter')} onClick={()=>void onDungeon('next',{turn:dt.number})}>»</button>
  </div>{!dungeon.lights.length&&<small className="vtt-dungeon-urgent" data-dungeon-dark>{t('Нет света','No light')}</small>}</>}
  {send&&!dungeon&&<div className="vtt-dungeon-actions">
   {!dt.complete&&(dt.running?action('pause',t('Пауза','Pause'),'Ⅱ'):action('resume',t('Продолжить','Resume'),'▶'))}
   {action('next',dt.complete?t('Начать следующий ход','Start next turn'):t('Завершить текущий ход и начать следующий','End current turn and start the next'),'»')}
   {clock?.shared?action('hide',t('Скрыть таймер от игроков','Hide clock from players'),'◉'):action('share',t('Показать таймер игрокам','Share clock with players'),'⊘')}
   {action('end',t('Закончить исследование подземелья','End dungeon exploration'),'■')}
  </div>}
 </div>;
}

// A persistent workspace, not a modal: switching to Chat/Characters/Battle
// must never be blocked by exploration management. The timer widget remains a
// shortcut to this one surface; no duplicate heroes/loot or greed estimate.
export function VttDungeonWorkspace({dungeon,clock,language,disabled,send,onDungeon,onBattle,onRest,onAddMap}:{
 dungeon:DungeonView;clock?:DungeonClock;language:'ru'|'en';disabled:boolean;
 send:(op:DungeonClockOperation)=>void;onDungeon:(op:string,fields?:Record<string,unknown>)=>Promise<boolean|undefined>;
 onBattle:()=>void;onRest:()=>void;onAddMap:()=>void;
}){
 const ru=language==='ru',t=(r:string,en:string)=>ru?r:en,turn=clock?.turn??1;
 const locked=disabled||dungeon.resting;
 const clockAction=(op:DungeonClockOperation,label:string,icon:string)=><button type="button" data-dungeon-op={op} aria-label={label} title={label} disabled={locked} onClick={()=>send(op)}>{icon}</button>;
 const exitBlocked=dungeon.lights.length>0||dungeon.encounters.length>0||dungeon.activeBattle||dungeon.resting;
 return <section className="vtt-dungeon-workspace" data-dungeon-workspace aria-label={t('Управление подземельем','Dungeon management')}>
  <header><strong>{dungeon.label||t('Подземелье','Dungeon')}</strong><small>{t('Ход','Turn')} {turn}</small></header>
  {dungeon.resting?<button type="button" data-dungeon-rest-open onClick={onRest}>{t('Отдых в подземелье','Dungeon rest')}</button>:<>
   <div className="vtt-dungeon-actions vtt-dungeon-toolbar">
    {clock&&clock.elapsedMs<(clock.durationMinutes??DUNGEON_TURN_MINUTES)*60000&&(clock.runningSince!==null?clockAction('pause',t('Пауза','Pause'),'Ⅱ'):clockAction('resume',t('Продолжить','Resume'),'▶'))}
    {clock?.shared?clockAction('hide',t('Скрыть таймер от игроков','Hide clock from players'),t('Скрыть','Hide')):clockAction('share',t('Показать таймер игрокам','Share clock with players'),t('Показать','Share'))}
    <button type="button" data-dungeon-next-panel title={t('Завершить текущий ход и начать следующий','End current turn and start the next')} disabled={locked} onClick={()=>void onDungeon('next',{turn})}>{t('Ход','Turn')} »</button>
   </div>
   <DungeonGreed dungeon={dungeon} turn={turn} ru={ru} disabled={locked} send={onDungeon}/>
   <DungeonMaps dungeon={dungeon} ru={ru} disabled={locked} send={onDungeon} openBattle={onBattle} addMap={onAddMap}/>
   <section><header><strong>{t('Свет','Light')}</strong>{!dungeon.lights.length&&<small className="vtt-dungeon-urgent">{t('Нет света','No light')}</small>}</header>
    {!dungeon.lightChoices.length&&<small>{t('Нет факелов, свечей или фонарей в руках','No torches, candles or lanterns in hand')}</small>}
    {dungeon.lightChoices.map(l=><div key={l.id} className="dungeon-light-row"><span>{l.hero} · {ru?l.nameRu:l.nameEn} <b>{l.remaining}d6</b></span>{l.remaining>0&&<button type="button" data-dungeon-light={l.id} aria-pressed={l.lit} disabled={locked} onClick={()=>void onDungeon(l.lit?'douse':'light',{entryId:l.id})}>{l.lit?t('Погасить','Douse'):t('Зажечь','Light')}</button>}{l.canRefuel&&!l.lit&&<button type="button" disabled={locked} data-dungeon-refuel={l.id} onClick={()=>void onDungeon('refuel',{entryId:l.id})}>{t('Масло','Oil')}</button>}</div>)}
    {dungeon.results.map(l=><small key={l.id} data-dungeon-light-result>{l.hero} · {l.name}: {l.rolls.join(', ')} → {l.remaining}d6</small>)}
   </section>
   <section><div className="dungeon-light-row"><strong>{t('Встречи','Encounters')}</strong><span className="vtt-dungeon-en"><button type="button" data-dungeon-en="down" disabled={locked||dungeon.en===1} aria-label={t('Уменьшить EN','Decrease EN')} onClick={()=>void onDungeon('en',{en:dungeon.en-1})}>−</button><span>EN {dungeon.en}</span><button type="button" data-dungeon-en="up" disabled={locked||dungeon.en===5} aria-label={t('Увеличить EN','Increase EN')} onClick={()=>void onDungeon('en',{en:dungeon.en+1})}>+</button></span><button type="button" disabled={locked} data-dungeon-noise title={t('Дополнительная проверка из-за громкого действия','Extra encounter check for a loud action')} onClick={()=>void onDungeon('noise')}>{t('Шум','Noise')}</button></div>
    {dungeon.lastCheck&&<small data-dungeon-last-check>{t('Последняя проверка','Last check')}: {dungeon.lastCheck.die}/{dungeon.lastCheck.en} · {dungeon.lastCheck.die<=dungeon.lastCheck.en?t('Встреча','Encounter'):t('Нет встречи','No encounter')}</small>}
    {dungeon.encounters.map(c=><div key={c.id} data-dungeon-encounter={c.id}><small>{t('Ход','Turn')} {c.turn} · {c.die===1?t('Сейчас','Now'):t('Признак → встреча в следующем ходу','Sign → encounter during next turn')}</small><div className="vtt-dungeon-encounter-actions">{!c.sceneId&&<DungeonEncounterMap dungeon={dungeon} encounterId={c.id} ru={ru} disabled={locked} send={onDungeon} openBattle={onBattle}/>}<button type="button" data-dungeon-battle={c.id} disabled={locked} onClick={async()=>{if(await onDungeon('battle',{encounterId:c.id}))onBattle();}}>{c.sceneId?t('Открыть бой','Open battle'):t('Подготовить бой','Prepare battle')}</button><button type="button" data-dungeon-resolve={c.id} disabled={locked} onClick={()=>void onDungeon('resolve',{encounterId:c.id})}>{c.sceneId?t('Вернуться к исследованию','Return to exploration'):t('Разыграна без боя','Resolved without battle')}</button></div></div>)}
   </section>
   <div className="dungeon-light-row"><button type="button" data-dungeon-rest-open disabled={locked} onClick={onRest}>{t('Отдых','Rest')}</button><button type="button" data-dungeon-exit disabled={locked||exitBlocked} onClick={()=>void onDungeon('exit')}>{t('Выйти из подземелья','Leave dungeon')}</button></div>
   {exitBlocked&&<small>{[dungeon.activeBattle&&t('Завершите бой','Finish battle'),dungeon.encounters.length>0&&t('Разыграйте встречи','Resolve encounters'),dungeon.lights.length>0&&t('Погасите свет','Douse lights')].filter(Boolean).join(' · ')}</small>}
  </>}
 </section>;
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
  <label><span>{ru?'Длительность':'Duration'}</span>
   <input aria-label={ru?'Длительность хода, мин':'Turn duration, min'} type="number" data-vtt-dungeon-duration min={1} max={MAX_DUNGEON_TURN_MINUTES} step={1} required value={draft} disabled={disabled}
     onChange={event=>setDraft(event.currentTarget.value)}/><span>{ru?'мин':'min'}</span></label>
  <button type="submit" data-vtt-dungeon-duration-save className="secondary" hidden={parsed===value} disabled={disabled||!valid||parsed===value}
    aria-label={ru?'Установить длительность хода':'Set turn duration'} title={ru?'Установить длительность хода':'Set turn duration'}>✓</button>
  {active!==undefined&&active!==value&&<small role="status">{ru?`Текущий ход: ${active} мин. Новая длительность — со следующего хода.`:`Current turn: ${active} min. New duration applies to the next turn.`}</small>}
 </form>
}
