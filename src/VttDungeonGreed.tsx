import type {DungeonView} from '../scripts/vtt-preview/dungeon-exploration.mjs';

/** GM only. The room's automatic default is used unless the Ref changes it;
 * no separate confirmation is required for ordinary visits. */
export function DungeonGreed({dungeon,turn,ru,disabled,send}:{dungeon:DungeonView;turn:number;ru:boolean;disabled:boolean;send:(op:string,fields?:Record<string,unknown>)=>Promise<boolean|undefined>}){
 if(dungeon.greedLocked||turn>3||dungeon.resting)return null;
 const t=(r:string,en:string)=>ru?r:en;
 return <div className="dungeon-light-row" role="group" aria-label={t('Посещение','Visit')}>
  <span>{dungeon.greedEligibility==='unknown'?t('История неизвестна','History unknown'):t('Вылазка','Expedition')}</span>
  <div className="vtt-dungeon-actions">
   {(['first','return'] as const).map(value=><button type="button" key={value} data-dungeon-greed={value} aria-pressed={dungeon.greedEligibility===value} disabled={disabled} title={value==='first'?t('Первое посещение или полностью новый данж','First visit or completely new dungeon'):t('Повторное посещение','Repeat visit')} onClick={()=>void send('greed-classify',{greedEligibility:value})}>{value==='first'?t('Первая','First'):t('Повторная','Repeat')}</button>)}
  </div>
 </div>;
}
