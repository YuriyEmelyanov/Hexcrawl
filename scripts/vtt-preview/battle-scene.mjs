import {crowConditionIds,crowActiveConditions} from './crow-vitals.mjs';
import {changeCrowSheet} from '../../src/vttHeroCards.ts';
import terrainCatalog from '../../src/rendering/engravingCatalog.json' with {type:'json'};
import {palette} from '../../src/expedition.ts';
import {getHeroAvatarId,isHeroAvatarId} from './hero-identity.mjs';
import {activeHeroCards} from './crow-lifecycle.mjs';
import {controlsHero, findHeroPlayer} from './hero-access.mjs';
import {nextPlaybackRevision} from './room.mjs';
import {getCrowOpponent} from './crow-opponents-catalog.mjs';

import {battleImageDimensions as dimensions,decodeBattleImage as decode,maxAssetBytes,maxDimension,maxAssetPixels,maxBattleUploadBytes,maxBattleWorkspaceAssetBytes} from './battle-image.mjs';
export {maxBattleUploadBytes};
const blankCellSize = 24;
const maxWorkspaceBytes=6*1024*1024;
const sceneBudgetFloor=8*1024;
const encoder=new TextEncoder();
const maxParticipants = 64;
const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
const int = (value,min,max) => Number.isSafeInteger(value) && value >= min && value <= max;
const cleanName = value => typeof value === 'string' && value.trim().length <= 120 && value.trim();
const kinds = new Set(['battle-create','battle-grid','battle-open','battle-pause','battle-add-hero','battle-add-opponent',
  'battle-move','battle-unplace','battle-remove','battle-update-opponent','battle-order','battle-turn','battle-mark-add','battle-mark-remove','battle-load','battle-rename','battle-delete','battle-condition']);
export const isGuestBattleSceneWrite=kind=>kind==='battle-move'||kind==='battle-mark-add'||kind==='battle-mark-remove'||kind==='battle-condition';
export const isBattleSceneWrite = kind => kinds.has(kind) || kind === 'battle-opponent-action';
// Character-sheet actions keep their normal public result. Battlefield actions
// must match the shown scene and its sharing state; a paused board is GM-only.
export function battleHeroActionVisibility(room,action,master,heroId){
 if(room.state.mapMode==='crows'&&activeCard(room,heroId)?.crow?.Unconscious===1)return null;
 const {battleSceneId,battleSceneStatus}=action;
 if(battleSceneId===undefined&&battleSceneStatus===undefined)return 'public';
 const scene=room.battleScene;
 if(!uuid(battleSceneId)||!['active','paused'].includes(battleSceneStatus)||
    scene?.id!==battleSceneId||scene.status!==battleSceneStatus||
    !scene.participants.some(p=>p.kind==='hero'&&p.heroId===heroId&&p.position))return null;
 return scene.status==='active'?'public':master?'gm':null;
}

const checkedAssets=new WeakMap();
function readAsset(input,id) {
  if (!input || !uuid(id) || !['image/png','image/jpeg','image/webp'].includes(input.mime) ||
      typeof input.data !== 'string' || input.data.length > Math.ceil(maxAssetBytes/3)*4 || input.data.length % 4) return;
  const {mime,width,height,data}=input;
  const known=checkedAssets.get(input);
  if(!known||known.mime!==mime||known.width!==width||known.height!==height||known.data!==data){
    if(!/^[A-Za-z0-9+/]+={0,2}$/.test(data))return;
    const bytes=decode(data);
    if(bytes.length>maxAssetBytes)return;
    const [actualWidth,actualHeight]=dimensions(bytes,mime)??[];
    if(!int(width,1,maxDimension)||!int(height,1,maxDimension)||width*height>maxAssetPixels||
      width!==actualWidth||height!==actualHeight)return;
  }
  const clean={id,mime,width,height,data};
  const marker={mime,width,height,data};
  checkedAssets.set(input,marker);
  checkedAssets.set(clean,marker);
  return clean;
}

function blankAsset(cell,shape,id) {
  const {columns,rows}=shape??{};
  if (!int(columns,1,160)||!int(rows,1,160)) return;
  if (!cell) return;
  // Match createRoomArtwork's canonical regional map base fill, including water.
  const key=cell.water??cell.biome;
  const color=(key&&Object.hasOwn(terrainCatalog,key)?terrainCatalog[key]:terrainCatalog.plain_deciduous_forest).color;
  return {kind:'blank',id,width:columns*blankCellSize,height:rows*blankCellSize,color};
}
function readBlankAsset(input) {
  if (!uuid(input.id)||!int(input.width,1,maxDimension)||!int(input.height,1,maxDimension)||!int(input.width/blankCellSize,1,160)||!int(input.height/blankCellSize,1,160)||
      typeof input.color!=='string'||!/^#[0-9a-f]{6}$/i.test(input.color)) return;
  return {kind:'blank',id:input.id,width:input.width,height:input.height,color:input.color};
}

function readGrid(input,asset) {
  if (asset.kind==='blank') return {columns:asset.width/blankCellSize,rows:asset.height/blankCellSize,
    cellSize:blankCellSize,offsetX:0,offsetY:0};
  const {columns,offsetX=0,offsetY=0}=input??{};
  if (!int(columns,1,160) || !int(offsetX,0,asset.width-1) || !int(offsetY,0,asset.height-1)) return;
  const cellSize=input.cellSize ?? (asset.width-offsetX)/columns;
  const rows=Math.floor((asset.height-offsetY)/cellSize + 1e-8);
  if (typeof cellSize!=='number' || !Number.isFinite(cellSize) || cellSize < 1 || columns*cellSize+offsetX > asset.width+1e-8 || !int(rows,1,160)) return;
  return {columns,rows,cellSize,offsetX,offsetY};
}

const validPosition = (p,g,s) => p && int(p.col,0,g.columns-s) && int(p.row,0,g.rows-s);
const overlaps = (a,b) => a.position && b.position && a.position.col < b.position.col+b.size &&
  b.position.col < a.position.col+a.size && a.position.row < b.position.row+b.size && b.position.row < a.position.row+a.size;
const validBoard = (participants,grid) => participants.every((p,i) => (!p.position || validPosition(p.position,grid,p.size)) &&
  !participants.slice(0,i).some(other => overlaps(p,other)));
const positionOf = p => p && Number.isSafeInteger(p.col) && Number.isSafeInteger(p.row) ? {col:p.col,row:p.row} : null;
const activeCard = (room,id) => activeHeroCards(room).find(card => card.id === id);
const sameWrite = (scene,action) => scene && scene.id === action.sceneId && scene.revision === action.revision;
const readHex = hex => hex && int(hex.q,-1e7,1e7) && int(hex.r,-1e7,1e7) ? {q:hex.q,r:hex.r} : null;
const coord = hex => hex ? `${hex.q},${hex.r}` : null;
const labelsFor = scene => ({id:scene.id,hex:scene.hex??null,name:scene.name??'',status:scene.status,revision:scene.revision});
const nullScenePointer = action => action.sceneId===undefined && action.revision===undefined;
const pause = scene => scene.status==='paused'?scene:{...scene,status:'paused',revision:scene.revision+1};
const sceneSize = ({mapAsset:{data,...mapAsset},...scene}) => Math.max(sceneBudgetFloor,
  encoder.encode(JSON.stringify({...scene,mapAsset})).byteLength);
const assetSize=scene=>{
  const data=scene.mapAsset.data;
  return data?data.length*3/4-(data.endsWith('==')?2:data.endsWith('=')?1:0):0;
};
const fitsWorkspace = (current,archive) => {
  const values=Object.values(archive);
  const bytes=(current?assetSize(current):0)+values.reduce((sum,scene)=>sum+assetSize(scene),0);
  if(bytes>maxBattleWorkspaceAssetBytes)return false;
  return (values.length+Number(Boolean(current)))*sceneBudgetFloor<=maxWorkspaceBytes &&
    (current?sceneSize(current):0)+values.reduce((sum,scene)=>sum+sceneSize(scene),0)<=maxWorkspaceBytes;
};
function modified(room,battleScene,battleSceneArchive=room.battleSceneArchive??{},rejected) {
  if (!fitsWorkspace(battleScene,battleSceneArchive)) { rejected?.('battle-storage-full');return null; }
  const {battleScene:_current,battleSceneArchive:_archive,...retained}=room;
  return {...retained,...(battleScene&&{battleScene}),battleSceneArchive,
    state:nextPlaybackRevision(room.state)};
}

export const projectBattleSceneIndex = room => [room.battleScene,...Object.values(room.battleSceneArchive??{})]
  .filter(Boolean).map(labelsFor);

// Allow bounded game metadata on GM-only custom cards, not HTML or opaque serialized objects.
function safeData(value,depth=0) {
  if (depth>4) return false;
  if (typeof value === 'number') return Number.isFinite(value) && Math.abs(value)<=1e7;
  if (typeof value === 'string') return value.length<=600;
  if (value === null || typeof value === 'boolean') return true;
  if (Array.isArray(value)) return value.length<=32 && value.every(v=>safeData(v,depth+1));
  if (!value || typeof value !== 'object') return false;
  const entries=Object.entries(value);
  return entries.length<=32 && entries.every(([k,v])=>/^[a-zA-Z0-9_-]{1,48}$/.test(k) &&
    !['__proto__','constructor','prototype'].includes(k) && safeData(v,depth+1));
}
function readStats(value) { return value && !Array.isArray(value) && typeof value === 'object' && safeData(value) && JSON.stringify(value).length<=4500; }
function readActions(value) { return Array.isArray(value) && safeData(value) && JSON.stringify(value).length<=6000; }
const catalogToken = (token,profileId) => typeof token === 'string' && /^[\w-]{1,100}$/.test(profileId) &&
  ['/crows/opponents/','crows/opponents/','./crows/opponents/'].some(prefix => ['svg','webp','png'].some(ext=>token===prefix+profileId+'.'+ext));

const humanTemplate=id=>{const p=getCrowOpponent(id);return p?.category==='human'?p:undefined;};
const profileState=profile=>({size:profile.size,
  stats:{...profile.stats,...Object.fromEntries(["power","variantPower","stamina","ad","speed","slots"].filter(key=>profile[key]!==undefined).map(key=>[key,profile[key]]))},
  actions:profile.actions,traits:profile.traits??[],sizeClass:profile.sizeClass,category:profile.category,source:profile.source});

function addOpponent(room,action) {
  if (action.profileId !== undefined) {
    if (room.state.mapMode !== 'crows' || typeof action.profileId!=='string'||action.templateId!==undefined) return;
    const profile=getCrowOpponent(action.profileId);
    if (!profile || !int(profile.size,1,8)) return;
    const names=profile.name;
    return {name:typeof names === 'string'?names:names.ru??names.en, nameI18n:typeof names==='object'?names:undefined,
      profileId:profile.id,...profileState(profile),
      ...(catalogToken(profile.token,profile.id) && {token:profile.token})};
  }
  if (!cleanName(action.name) || !int(action.size??1,1,8) ||
      (action.stats !== undefined && !readStats(action.stats)) || (action.actions !== undefined && !readActions(action.actions)) ||
      (action.sourceCardId !== undefined && (typeof action.sourceCardId!=='string'||action.sourceCardId.length>128))) return;
  if(room.state.mapMode==='crows') {
    const template=humanTemplate(action.templateId===undefined?'commoner':action.templateId);
    if(!template)return;
    return {name:cleanName(action.name),templateId:template.id,token:template.token,...profileState(template)};
  }
  if(action.templateId!==undefined)return;
  return {name:cleanName(action.name),size:action.size??1,stats:action.stats??{},actions:action.actions??[],
    ...(action.sourceCardId && {sourceCardId:action.sourceCardId})};
}

const markLimit=128;
const markPointLimit=256;
const scenePointLimit=4096;
const masterMarkColor='#e3c4a4';
const safeLabel=(value,max) => typeof value==='string' && value.trim().length<=max &&
  !/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(value) && value.trim();
function markPosition(p,asset) {
  if (!p || typeof p.x!=='number' || typeof p.y!=='number' || !Number.isFinite(p.x) || !Number.isFinite(p.y) ||
      p.x<0 || p.y<0 || p.x>asset.width || p.y>asset.height) return;
  return {x:Math.round(p.x*10)/10,y:Math.round(p.y*10)/10};
}
function readMarkBody(mark,asset) {
  if (mark?.kind==='text') {
    const position=markPosition(mark,asset);
    const text=safeLabel(mark.text,160);
    return position && text ? {kind:'text',...position,text}:undefined;
  }
  if (mark?.kind!=='stroke' || !Array.isArray(mark.points) || !int(mark.points.length,2,markPointLimit)) return;
  const points=mark.points.map(p=>markPosition(p,asset));
  return points.every(Boolean) && points.some(p=>p.x!==points[0].x || p.y!==points[0].y) ? {kind:'stroke',points}:undefined;
}
const pointCount=marks=>marks.reduce((total,m)=>total+(m.points?.length??0),0);
function markAuthor(room,master,player) {
  if (master) return {author:'master',authorName:'',color:masterMarkColor};
  const cards=activeHeroCards(room);
  const controlled=cards.findIndex(card=>controlsHero(room.heroAccess,card.id,player.id));
  const heroColor=controlled>=0?room.expedition?.profiles?.find(profile=>profile.id===cards[controlled].id)?.color:undefined;
  const registryIndex=room.heroAccess.players.findIndex(row=>row.id===player.id);
  return {author:player.id,authorName:safeLabel(player.name,64)||'Player',
    color:palette.includes(heroColor)?heroColor:palette[(controlled>=0?controlled:registryIndex)%palette.length]};
}
function readMarks(value,asset) {
  if (value===undefined) return [];
  if (!Array.isArray(value)||value.length>markLimit) return;
  const ids=new Set();
  const marks=[];
  for(const entry of value) {
    const body=readMarkBody(entry,asset);
    if (!body||!uuid(entry.id)||ids.has(entry.id)||!(entry.author==='master'||uuid(entry.author))||
        (entry.author==='master'?entry.authorName!=='':!safeLabel(entry.authorName,64))||
        (entry.author==='master'?entry.color!==masterMarkColor:!palette.includes(entry.color))) return;
    ids.add(entry.id);
    marks.push({...body,id:entry.id,author:entry.author,authorName:entry.authorName,color:entry.color});
  }
  if (pointCount(marks)<=scenePointLimit) return marks;
}

export async function changeBattleScene(room,action,master,{digestMap,heroAccessToken,rejected}={}) {
  const scene=room.battleScene;
  if (!master && !isGuestBattleSceneWrite(action.kind)) return null;
  const archive=room.battleSceneArchive??{};
  const newWorkspace=(current,saved=archive) => modified(room,current,saved,rejected);
  const stale=() => { rejected?.('battle-scene-changed');return null; };
  if (action.kind === 'battle-create') {
    const replacing=action.replace!==undefined;
    if (replacing && !sameWrite(scene,action.replace??{})) return stale();
    if (action.blank!==undefined && (action.asset!==undefined||action.grid!==undefined))return null;
    const hex=readHex(action.hex===undefined?(replacing?scene.hex:room.state.position):action.hex);
    const cell=hex&&room.cells.get(coord(hex));
    if (!cell) { rejected?.('battle-no-party-hex');return null; }
    if (replacing && coord(scene.hex)!==coord(hex)) return null;
    const name=action.name===undefined?(replacing?scene.name??'':''):safeLabel(action.name,100);
    if (name===false) return null;
    const id=crypto.randomUUID();
    const mapAsset=action.blank===undefined?readAsset(action.asset,id):blankAsset(cell,action.blank,id);
    const grid=mapAsset && readGrid(action.grid,mapAsset);
    if (!grid) return null;
    if (replacing) {
      if (!validBoard(scene.participants,grid) || !readMarks(scene.marks,mapAsset)) {
        rejected?.('battle-map-does-not-fit');return null;
      }
      return newWorkspace({...scene,name,mapAsset,grid,mapRevision:scene.revision+1,revision:scene.revision+1});
    }
    const status=action.private!==true && coord(hex)===coord(room.state.position)?'active':'paused';
    const created={id:crypto.randomUUID(),revision:0,status,phase:'setup',hex,name,
      activeParticipantId:null,order:[],round:0,grid,mapAsset,participants:[],marks:[]};
    return newWorkspace(created,scene?{...archive,[scene.id]:pause(scene)}:archive);
  }
  if (action.kind==='battle-load') {
    if (scene ? !sameWrite(scene,action) : !nullScenePointer(action)) return stale();
    if (!uuid(action.id) || (action.hex!==null&&!readHex(action.hex))) return null;
    const target=scene?.id===action.id?scene:archive[action.id];
    if (!target || coord(target.hex)!==coord(action.hex))return null;
    if (target===scene)return room;
    const {[target.id]:_loaded,...saved}=archive;
    if (scene)saved[scene.id]=pause(scene);
    return newWorkspace(pause(target),saved);
  }
  if (action.kind==='battle-rename'||action.kind==='battle-delete') {
    if (!uuid(action.sceneId)) return null;
    const target=scene?.id===action.sceneId?scene:archive[action.sceneId];
    if (!sameWrite(target,action)) return stale();
    if (action.kind==='battle-delete') {
      if (target===scene) return newWorkspace(undefined);
      const {[target.id]:_deleted,...saved}=archive;
      return newWorkspace(scene,saved);
    }
    const name=safeLabel(action.name,100);
    if (!name)return null;
    if (name===target.name)return room;
    const renamed={...target,name,revision:target.revision+1};
    return target===scene?newWorkspace(renamed):newWorkspace(scene,{...archive,[target.id]:renamed});
  }
  // Mark additions/removals are non-overlapping edits identified by scene/mark ID.
  // Concurrent token moves or another player's annotation must not discard a stroke.
  const markEdit=action.kind==='battle-mark-add'||action.kind==='battle-mark-remove';
  const sameMarkScene=markEdit&&scene&&scene.id===action.sceneId&&int(action.revision,scene.mapRevision??0,scene.revision);
  if (!sameWrite(scene,action)&&!sameMarkScene) {
    rejected?.('battle-scene-changed');
    return null;
  }
  if (!scene || !kinds.has(action.kind)) return null;
  const commit = patch => newWorkspace({...scene,...patch,revision:scene.revision+1});
  if (action.kind === 'battle-open' || action.kind === 'battle-pause') {
    const status=action.kind==='battle-open'?'active':'paused';
    return scene.status===status?room:commit({status});
  }
  if (scene.status !== 'active' && !master) return null;
  const index=scene.participants.findIndex(p=>p.id===action.id);
  const target=scene.participants[index];
  if (action.kind==='battle-move' && target?.kind==='hero' && !activeCard(room,target.heroId)) return null;
  const player=master?undefined:await findHeroPlayer(room.heroAccess,heroAccessToken,digestMap);
  if (!master && (!player || (['battle-move','battle-condition'].includes(action.kind) &&
      (target?.kind!=='hero' || !controlsHero(room.heroAccess,target.heroId,player.id))))) return null;
  const setParticipant = patch => {
    const participants=scene.participants.map((p,i)=>i===index?{...p,...patch}:p);
    return validBoard(participants,scene.grid)?commit({participants}):null;
  };
  switch (action.kind) {
    case 'battle-condition': {
      if(room.state.mapMode!=='crows'||!target?.position||!crowConditionIds.includes(action.condition)||typeof action.enabled!=='boolean'||!uuid(action.requestId))return null;
      if(target.kind==='hero'){
        const card=activeCard(room,target.heroId);
        if(!card?.crow)return null;
        if(crowActiveConditions(card.crow).includes(action.condition)===action.enabled)return room;
        const cards=changeCrowSheet(room.heroCards??[],{id:card.id,requestId:action.requestId,cardRevision:card.revision,crowChange:{values:{['crow.'+action.condition]:action.enabled?1:0},positions:{}}},master?'master':player.id,()=>true);
        if(!cards)return null;
        if(cards===room.heroCards)return room;
        const changed=commit({});
        return changed&&{...changed,heroCards:cards};
      }
      const old=target.conditions??[];
      if(old.includes(action.condition)===action.enabled)return room;
      return setParticipant({conditions:crowConditionIds.filter(id=>id===action.condition?action.enabled:old.includes(id))});
    }
    case 'battle-mark-add': {
      const marks=scene.marks??[];
      const body=readMarkBody(action.mark,scene.mapAsset);
      if (!body || marks.length>=markLimit || pointCount([...marks,body])>scenePointLimit) return null;
      return commit({marks:[...marks,{...body,id:crypto.randomUUID(),...markAuthor(room,master,player)}]});
    }
    case 'battle-mark-remove': {
      const marks=scene.marks??[];
      const mark=marks.find(mark=>mark.id===action.id);
      if (!mark || (!master&&mark.author!==player.id)) return null;
      return commit({marks:marks.filter(item=>item!==mark)});
    }
    case 'battle-grid': {
      if (scene.mapAsset.kind==='blank')return null;
      const grid=readGrid(action.grid,scene.mapAsset);
      return grid && validBoard(scene.participants,grid)?commit({grid}):null;
    }
    case 'battle-add-hero':
    case 'battle-add-opponent': {
      if (scene.participants.length>=maxParticipants) return null;
      let profile;
      const kind=action.kind==='battle-add-hero'?'hero':'opponent';
      if (kind==='hero') {
        const card=activeCard(room,action.heroId);
        if (!card || scene.participants.some(p=>p.heroId===card.id)) return null;
        profile={heroId:card.id,name:card.name,size:1};
      } else profile=addOpponent(room,action);
      const position=positionOf(action.position);
      if (!profile || (action.position!=null && !position)) return null;
      const p={...profile,id:crypto.randomUUID(),kind,position};
      // A custom NPC receives a built-in portrait from its random UUID. This
      // does not consume any rule/dice randomness, and reloads stay stable.
      if(kind==='opponent'&&!p.profileId&&!p.templateId)p.avatarId=getHeroAvatarId(p);
      const participants=[...scene.participants,p];
      return validBoard(participants,scene.grid)?commit({participants,order:[...scene.order,p.id]}):null;
    }
    case 'battle-move': {
      // A GM can relocate a carried/dragged creature; a player cannot move
      // their own speed-zero token voluntarily. Initial placement is allowed.
      if(!master&&room.state.mapMode==='crows'&&target?.position&&target.kind==='hero'){
        const crow=activeCard(room,target.heroId)?.crow;
        if(crow?.Unconscious===1||crow?.Grabbed===1)return null;
      }
      const position=positionOf(action.position);
      return target && position?setParticipant({position}):null;
    }
    case 'battle-unplace': return target?setParticipant({position:null}):null;
    case 'battle-remove': {
      if (!target) return null;
      const order=scene.order.filter(id=>id!==target.id);
      const activeParticipantId=scene.activeParticipantId===target.id ? order[scene.order.indexOf(target.id)]??order[0]??null : scene.activeParticipantId;
      return commit({participants:scene.participants.filter(p=>p!==target),order,activeParticipantId,
        ...(!order.length&&{phase:'setup',round:0})});
    }
    case 'battle-update-opponent': {
      const {name,size,stats,actions,avatarId,templateId}=action.changes??{};
      if(templateId!==undefined){
        if(room.state.mapMode!=='crows'||target?.kind!=='opponent'||target.profileId||Object.keys(action.changes).length!==1)return null;
        const template=humanTemplate(templateId);
        return template?setParticipant({templateId,token:template.token,...profileState(template)}):null;
      }
      const validManualActions=actions===undefined||(!target?.profileId&&!target?.templateId&&readActions(actions)&&
        new Set(actions.map(a=>a.id)).size===actions.length&&actions.every(a=>a&&uuid(a.id)&&cleanName(a.name)&&a.kind==='fixed'&&
          Object.keys(a).every(k=>['id','kind','name','effect'].includes(k))&&(a.effect===undefined||typeof a.effect==='string'&&a.effect.length<=600)));
      if (target?.kind!=='opponent' || (name!==undefined&&!cleanName(name)) || (size!==undefined&&!int(size,1,8)) ||
          (stats!==undefined&&!readStats(stats))||!validManualActions ||
          (avatarId!==undefined&&(target.profileId||(!isHeroAvatarId(avatarId)&&!(avatarId===null&&target.templateId))))) return null;
      return setParticipant({...(name!==undefined&&{name:cleanName(name),nameI18n:undefined}),
        ...(size!==undefined&&{size}),...(stats!==undefined&&{stats}),...(actions!==undefined&&{actions}),
        ...(avatarId!==undefined&&{avatarId:avatarId??undefined})});
    }
    case 'battle-order': {
      const order=action.order;
      return Array.isArray(order)&&order.length===scene.participants.length&&new Set(order).size===order.length&&
        order.every(id=>scene.participants.some(p=>p.id===id))?commit({order:[...order]}):null;
    }
    case 'battle-turn': {
      if (action.phase==='setup' && action.next!==true && action.activeParticipantId==null)
        return commit({phase:'setup',activeParticipantId:null,round:0});
      if (!scene.order.length || (action.phase!==undefined&&action.phase!=='turns')) return null;
      const i=scene.order.indexOf(scene.activeParticipantId);
      if (action.next===true && action.activeParticipantId!==undefined) return null;
      const id=action.next===true ? scene.order[(i+1)%scene.order.length] : action.activeParticipantId??scene.activeParticipantId??scene.order[0];
      if (!scene.order.includes(id)) return null;
      return commit({phase:'turns',activeParticipantId:id,round:Math.max(1,scene.round+(action.next===true&&i===scene.order.length-1?1:0))});
    }
    default: return null;
  }
}

export function projectBattleScene(room,master,playerId) {
  const scene=room.battleScene;
  if (!scene || (!master && scene.status!=='active')) return;
  const {id,revision,status,phase,activeParticipantId,order,round,grid,mapAsset:{data,...mapAsset},participants}=scene;
  const visible=master?participants:participants.filter(p=>p.kind!=='opponent'||p.position!==null);
  const visibleIds=new Set(visible.map(p=>p.id));
  const canAnnotate=master || Boolean(playerId&&room.heroAccess?.players.some(player=>player.id===playerId)) && status==='active';
  const marks=(scene.marks??[]).map(({author,...mark})=>({...mark,canDelete:canAnnotate&&(master||author===playerId)}));
  return {id,revision,status,phase,hex:scene.hex??null,name:scene.name??'',
    activeParticipantId:visibleIds.has(activeParticipantId)?activeParticipantId:null,order:order.filter(id=>visibleIds.has(id)),
    round,grid,mapAsset,canAnnotate,marks,...(room.state.mapMode==='crows'&&{conditionsEnabled:true}),participants:visible.map(p=>{
    const card=p.kind==='hero'?activeCard(room,p.heroId):undefined;
    const name=card?.name??p.name;
    const canMove=master || Boolean(card && playerId && controlsHero(room.heroAccess,p.heroId,playerId));
    // Older custom NPC saves had no avatar. Their UUID provides the same
    // stable default on every projection without mutating the saved room.
    const avatarId=card ? getHeroAvatarId(card) : p.kind==='opponent'&&!p.profileId ? (p.templateId?p.avatarId:getHeroAvatarId(p)) : undefined;
    const conditions=room.state.mapMode==='crows'&&(card?.crow||p.kind==='opponent')&&(master||p.position)?(card?crowActiveConditions(card.crow):p.conditions??[]):undefined;
    if (master) return {...p,name,canMove,...(conditions!==undefined&&{conditions}),...(p.templateId&&{token:humanTemplate(p.templateId)?.token}),...(avatarId&&{avatarId})};
    const {id,kind,size,position,nameI18n}=p;
    const token=p.templateId?humanTemplate(p.templateId)?.token:p.token;
    return {id,kind,name,size,position,canMove,...(conditions!==undefined&&{conditions}),...(canMove&&card&&{heroId:p.heroId}),...(token&&{token}),...(nameI18n&&{nameI18n}),...(avatarId&&{avatarId})};
  })};
}

export function battleSceneAsset(room,master,id) {
  const scene=room.battleScene;
  if (!scene || scene.mapAsset.kind==='blank' || (!master && scene.status!=='active') || id!==scene.mapAsset.id) return;
  return {mime:scene.mapAsset.mime,bytes:decode(scene.mapAsset.data)};
}

export function readBattleScene(value) {
  if (value===undefined) return;
  const bad=()=>{throw new Error('Invalid saved VTT battle scene');};
  if (!value || !uuid(value.id) || !int(value.revision,0,Number.MAX_SAFE_INTEGER) || !['active','paused'].includes(value.status) ||
      !['setup','turns'].includes(value.phase) || !int(value.round,0,Number.MAX_SAFE_INTEGER) ||
      (value.hex!=null&&!readHex(value.hex)) || (value.name!==undefined&&value.name!==''&&!safeLabel(value.name,100)) ||
      (value.mapRevision!==undefined&&!int(value.mapRevision,0,value.revision))) return bad();
  const mapAsset=value.mapAsset?.kind==='blank'?readBlankAsset(value.mapAsset):readAsset(value.mapAsset,value.mapAsset?.id);
  const grid=mapAsset&&readGrid(value.grid,mapAsset);
  const {participants,order,activeParticipantId}=value;
  if (!grid||!Array.isArray(participants)||participants.length>maxParticipants||!Array.isArray(order) || order.length!==participants.length ||
      participants.some(p=>!p||!uuid(p.id)||!['hero','opponent'].includes(p.kind)||!cleanName(p.name)||!int(p.size,1,8)||
      (p.kind==='hero'&&typeof p.heroId!=='string')||(p.token&&!catalogToken(p.token,p.profileId??p.templateId)) ||
      (p.avatarId!==undefined&&(p.kind!=='opponent'||p.profileId||!isHeroAvatarId(p.avatarId)))||
      (p.templateId!==undefined&&(p.kind!=='opponent'||p.profileId||!humanTemplate(p.templateId)))||
      (p.conditions!==undefined&&(p.kind!=='opponent'||!Array.isArray(p.conditions)||new Set(p.conditions).size!==p.conditions.length||p.conditions.some(id=>!crowConditionIds.includes(id))))||
      (p.position!==null&&!validPosition(p.position,grid,p.size))) || new Set(order).size!==order.length ||
      !order.every(id=>participants.some(p=>p.id===id)) || !validBoard(participants,grid) ||
      (value.phase==='setup'?(activeParticipantId!==null||value.round!==0):(!order.includes(activeParticipantId)||value.round<1))) return bad();
  const marks=readMarks(value.marks,mapAsset);
  if (!marks) return bad();
  return {...value,mapAsset,grid,...(value.marks!==undefined&&{marks})};
}

export function readBattleWorkspace(current,saved,partyPosition) {
  if (current===undefined&&saved===undefined)return {};
  let battleScene=readBattleScene(current);
  if (battleScene&&battleScene.hex===undefined)battleScene={...battleScene,hex:readHex(partyPosition)};
  if (saved!==undefined && (!saved||typeof saved!=='object'||Array.isArray(saved))) throw new Error('Invalid saved VTT battle archive');
  const indices=Object.entries(saved??{});
  if (indices.length>maxWorkspaceBytes/sceneBudgetFloor)throw new Error('Invalid saved VTT battle archive');
  const battleSceneArchive=Object.fromEntries(indices.map(([id,value])=>{
    const archived=readBattleScene(value);
    if (!archived||!uuid(id)||archived.id!==id||id===battleScene?.id||archived.status!=='paused')
      throw new Error('Invalid saved VTT battle archive');
    return [id,archived];
  }));
  if (!fitsWorkspace(battleScene,battleSceneArchive))throw new Error('Saved VTT battles exceed capacity');
  return {...(battleScene&&{battleScene}),...(saved!==undefined&&{battleSceneArchive})};
}
