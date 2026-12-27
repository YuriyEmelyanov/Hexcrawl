import type {DungeonMap,DungeonView} from '../scripts/vtt-preview/dungeon-exploration.mjs';

type Send=(op:string,fields?:Record<string,unknown>)=>Promise<boolean|undefined>;
const mapName=(map:DungeonMap,ru:boolean)=>map.name||((ru?'Без названия':'Untitled')+' · '+map.id.slice(0,4));
export function DungeonMaps({dungeon,ru,disabled,send,openBattle,addMap}:{dungeon:DungeonView;ru:boolean;disabled:boolean;send:Send;openBattle:()=>void;addMap:()=>void}){
 const t=(r:string,en:string)=>ru?r:en;
 const maps=dungeon.maps??[],attachable=dungeon.attachableMaps??[];
 return <section data-dungeon-maps className="vtt-dungeon-maps">
  <header><strong>{t('Карты','Maps')}</strong><button type="button" className="secondary" data-dungeon-map-add disabled={disabled} onClick={addMap}>{t('＋ Карта','＋ Map')}</button></header>
  {maps.map(map=><button type="button" className="secondary" key={map.id} data-dungeon-map={map.id} aria-current={map.current?'true':undefined}
    disabled={disabled} onClick={async()=>{if(await send('map-open',{sceneId:map.id}))openBattle();}}>{mapName(map,ru)}{map.current&&<small>{map.active?t('Игроки видят','Shared'):t('Открыта','Current')}</small>}</button>)}
  {!!attachable.length&&<select data-dungeon-map-attach aria-label={t('Привязать готовую карту','Link a prepared map')} disabled={disabled} value="" onChange={event=>{const sceneId=event.currentTarget.value;if(sceneId)void send('map-attach',{sceneId});}}>
   <option value="">{t('Привязать готовую карту…','Link a prepared map…')}</option>{attachable.map(map=><option value={map.id} key={map.id}>{mapName(map,ru)}</option>)}
  </select>}
 </section>;
}
export function DungeonEncounterMap({dungeon,encounterId,ru,disabled,send,openBattle}:{dungeon:DungeonView;encounterId:string;ru:boolean;disabled:boolean;send:Send;openBattle:()=>void}){
 const maps=(dungeon.maps??[]).filter(map=>!map.encounterId||map.encounterId===encounterId);
 if(!maps.length)return null;
 const label=ru?'Выбрать готовую карту':'Choose a prepared map';
 return <select data-dungeon-encounter-map={encounterId} aria-label={label} disabled={disabled} value="" onChange={async event=>{const sceneId=event.currentTarget.value;if(sceneId&&await send('battle',{encounterId,sceneId}))openBattle();}}>
  <option value="">{label+'…'}</option>{maps.map(map=><option value={map.id} key={map.id}>{mapName(map,ru)}</option>)}
 </select>;
}
