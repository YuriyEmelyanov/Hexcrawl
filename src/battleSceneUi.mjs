import {classicBasicActions} from '../scripts/vtt-preview/classic-basic-actions.mjs';
import {prepareBattleImage} from './battleImageUpload.mjs';
import {crowVitalIcon,crowVitalArrow,crowConditions,crowConditionName,crowConditionIcon} from '../scripts/vtt-preview/crow-vitals.mjs';
import {crowOpponentRange} from '../scripts/vtt-preview/battle-opponent-action-text.mjs';
import {crowPT3ItemNotes} from '../scripts/vtt-preview/crow-pt3-item-notes.mjs';
import {creatureAppearance} from '../scripts/vtt-preview/creature-catalog.mjs';
import {createClassicParameters,mountHeroAvatarPicker} from '../scripts/vtt-preview/hero-identity.mjs';

const svgEl = tag => document.createElementNS('http://www.w3.org/2000/svg',tag);
const markLimit=256;
function mapMarkPath(points) {
 return points.map((point,index)=>(index?'L':'M')+point.x+' '+point.y).join(' ');
}
const M = {
 ru: {
savedScenes:'Бои на этом гексе', noSavedScenes:'Здесь пока нет боёв.', newScene:'Новый бой', sceneName:'Название боя',
rename:'Переименовать', deleteScene:'Удалить', deleteSceneConfirm:'Удалить бой', cancelEdit:'Отмена',
sceneList:'К списку боёв', sharedBattle:'У игроков', shareBattle:'Показать игрокам', hideBattle:'Скрыть от игроков', more:'Подробнее', moreTools:'Настройки поля', storageFull:'Хранилище боёв заполнено. Сохраните резервную копию и удалите ненужный бой.', mapDoesNotFit:'Расстановка не помещается на новой карте. Выберите более крупное поле или переместите токены.',

selectTool:'Выбор / перемещение токенов', pencilTool:'Карандаш', textTool:'Текст', eraseTool:'Удалить свою метку',
eraseToolAll:'Удалить метку', textOnMap:'Текст на карте', addText:'Поставить текст',
tapForText:'Нажмите на карту, чтобы поставить текст.', typeForText:'Введите текст метки.', annotationTools:'Разметка карты',
markSaved:'Метка на карте', markRemoved:'Метка удалена', annotation:'Метка',

  boardSource:'Основа карты', rasterBoard:'Изображение', blankBoard:'Пустое поле',
rows:'Клеток по вертикали', createBlank:'Создать поле', blankNeedsParty:'Сначала поставьте отряд на карту мира.',
  battle:'Бой', regional:'К карте мира', resume:'Продолжить бой', setup:'Подготовить бой', image:'Изображение карты',
  cols:'Клеток по горизонтали', import:'Загрузить карту', uploading:'Загружаем карту…', invalid:'Не удалось открыть PNG, JPEG или WebP (до 100 МБ).',
  failed:'Действие не применилось. Проверьте текущее состояние и повторите.', badImage:'Не удалось открыть карту боя.',
  participants:'Участники', heroes:'Герои', add:'Добавить участника', opponents:'Противники', search:'Поиск по названию',
  bestiary:'Бестиарий Crows', bestiaryShort:'Бестиарий', customShort:'+ NPC', reserve:'В запас', reserveHint:'Добавить в запас, не ставя на поле', catalogPlace:'Перетащите существо на поле или нажмите и выберите клетку.', privateRoll:'Только мастер', privateResult:'Результат в чате мастера.', all:'Все', monster:'Монстры', animal:'Животные', human:'NPC', blank:'Свой противник', name:'Имя противника', addToList:'Добавить в список',
  noMatches:'Ничего не найдено.', noHeroes:'Нет доступных героев.', unplaced:'Не на поле', place:'Выберите клетку на карте.',
  grid:'Настройка сетки', scale:'Размер клетки, пикс.', x:'Сдвиг X, пикс.', y:'Сдвиг Y, пикс.', save:'Применить',
  turn:'Ход', noTurn:'Не назначен', next:'Следующий', phase:'Фаза', order:'Порядок хода', up:'Выше', down:'Ниже',
  remove:'Убрать из участников боя', unplace:'Снять с поля', actions:'Действия', stats:'Параметры',
  keyboard:'Стрелки выбирают клетку; Enter размещает токен.', board:'Карта боя', cell:'Клетка', needMap:'Мастер ещё не открыл карту боя.',
  actionSent:'Результат действия в чате.', viewStatus:'Сцена сохранена.', stamina:'Выносливость', ad:'Защита', speed:'Скорость',
  strength:'Сила', agility:'Ловкость', mind:'Разум', power:'Мощь', size:'Размер', replace:'Заменить карту',
  replaceWarning:'Заменить основу карты этой сцены? Расстановка сохранится, если помещается.', ready:'Готов', loading:'Загрузка карты…'
 },
 en: {
savedScenes:'Battles in this hex', noSavedScenes:'No saved battles in this hex.', newScene:'New battle', sceneName:'Battle name',
rename:'Rename', deleteScene:'Delete', deleteSceneConfirm:'Delete battle', cancelEdit:'Cancel',
sceneList:'Battle list', sharedBattle:'Shared', shareBattle:'Show to players', hideBattle:'Hide from players', more:'Details', moreTools:'Field settings', storageFull:'Battle storage is full. Export a backup and delete an unused battle.', mapDoesNotFit:'The token placement does not fit the new map. Choose a larger field or move the tokens.',

selectTool:'Select / move tokens', pencilTool:'Pencil', textTool:'Text', eraseTool:'Delete your mark',
eraseToolAll:'Delete a mark', textOnMap:'Map text', addText:'Place text',
tapForText:'Tap the map to place the text.', typeForText:'Enter the annotation text.', annotationTools:'Map annotations',
markSaved:'Mark added', markRemoved:'Mark deleted', annotation:'Mark',
  boardSource:'Battle map source', rasterBoard:'Image', blankBoard:'Blank field',
rows:'Cells down', createBlank:'Create field', blankNeedsParty:'Place the party on the world map first.',
  battle:'Battle', regional:'World map', resume:'Resume battle', setup:'Set up battle', image:'Map image',
  cols:'Cells across', import:'Upload map', uploading:'Uploading map…', invalid:'Could not open PNG, JPEG, or WebP (up to 100 MB).',
  failed:'The action was not applied. Check the current state and try again.', badImage:'Could not load the battle map.',
  participants:'Participants', heroes:'Heroes', add:'Add participant', opponents:'Opponents', search:'Search by name',
  bestiary:'Crows bestiary', bestiaryShort:'Bestiary', customShort:'+ NPC', reserve:'Reserve', reserveHint:'Add to reserve without placing on the map', catalogPlace:'Drag a creature onto the map, or tap it and choose a cell.', privateRoll:'GM only', privateResult:'Result in GM chat.', all:'All', monster:'Monsters', animal:'Animals', human:'NPCs', blank:'Custom opponent', name:'Opponent name', addToList:'Add to list',
  noMatches:'No matches.', noHeroes:'No available heroes.', unplaced:'Off the map', place:'Choose a cell on the map.',
  grid:'Grid settings', scale:'Cell size, px', x:'X offset, px', y:'Y offset, px', save:'Apply',
  turn:'Turn', noTurn:'Not assigned', next:'Next', phase:'Phase', order:'Turn order', up:'Earlier', down:'Later',
  remove:'Remove from battle', unplace:'Remove from map', actions:'Actions', stats:'Stats',
  keyboard:'Use arrow keys to select a cell; Enter places the token.', board:'Battle map', cell:'Cell', needMap:'The GM has not opened a battle map.',
  actionSent:'Action result posted in chat.', viewStatus:'Scene saved.', stamina:'Stamina', ad:'Defense', speed:'Speed',
  strength:'Strength', agility:'Agility', mind:'Mind', power:'Power', size:'Size', replace:'Replace map',
  replaceWarning:'Replace this scene’s map? Tokens stay placed if they still fit.', ready:'Ready', loading:'Loading map…'
 }
};
const el = (tag, cls, value) => {
 const node = document.createElement(tag);
 if (cls) node.className = cls;
 if (value !== undefined) node.textContent = value;
 return node;
};
const button = (label, fn, disabled = false, secondary = true) => {
 const b = el('button', secondary ? 'secondary' : '', label);
 b.type = 'button'; b.disabled = disabled; b.addEventListener('click', fn); return b;
};
const inputLabel = (label, input) => {
 const labelNode = el('label', 'battle-scene-field'); labelNode.append(el('span', '', label), input); return labelNode;
};
const numberInput = (value, min, max) => {
 const n = el('input'); n.type = 'number'; n.inputMode = 'numeric'; n.min = min; n.max = max; n.value = value; n.required = true; return n;
};
const textOf = (value, lang) => typeof value === 'string' ? value : value?.[lang] ?? value?.en ?? value?.ru ?? '';
const norm = value => String(value).normalize('NFKC').toLowerCase().trim();
const supportedImages = new Set(['image/png','image/jpeg','image/webp']);
function portrait(node, label, url) {
 const text = el('span','battle-scene-initials', Array.from(label.trim()).slice(0,2).join('').toLocaleUpperCase() || '•');
 text.setAttribute('aria-hidden','true');
 if (!url) { node.append(text); return; }
 const img = el('img');
 img.alt = ''; img.draggable = false; img.loading = 'lazy'; img.src = url;
 img.addEventListener('error', () => img.replaceWith(text), {once:true}); node.append(img);
}
/** UI state is local and disposable; room state remains authoritative. */
export function mountBattleScene(board, panel, options) {
 let current;
 let editingField=null,zoom=1,fieldSource='';
 let chosen = null, page = 'regional', search = '', filter = 'all', source = '', orderOpen = false;
 let busy = false, status = '', error = false, cursor = null, lastView = '', disposed = false;
 let assetKey = '', assetUrl = '', imageRequest;
 const loadedImages=new Map();let loadedImageBytes=0;
 function retainImage(key,blob){
  if(loadedImages.has(key))return;
  loadedImages.set(key,blob);loadedImageBytes+=blob.size;
  while(loadedImageBytes>32*1024*1024&&loadedImages.size>1) {
   const first=loadedImages.keys().next().value;
   loadedImageBytes-=loadedImages.get(first).size;loadedImages.delete(first);
  }
 }
 function loadBattleImage(key,signal){
  const blob=loadedImages.get(key);
  if(blob){loadedImages.delete(key);loadedImages.set(key,blob);return Promise.resolve(blob);}
  return options.loadImage(key,signal);
 }
 const world = options.world;
 const compendium = options.compendium;
 let lastCompendiumKey='';
 let compendiumProfileId;
 const root = board.closest('.map-card,.vtt-room-card');
 board.classList.add('battle-scene-board');
 panel.classList.add('battle-scene-panel');
 const canvas = el('div','battle-scene-canvas');
 const stage = el('div','battle-scene-stage');
 const mapImage = el('img','battle-scene-image'); mapImage.alt = ''; mapImage.draggable = false;
 const grid = el('div','battle-scene-grid');
 const tokens = el('div','battle-scene-tokens');
 const conditionLayer=el('div','battle-scene-conditions');
 const cursorNode = el('div','battle-scene-cursor');
 const trails=svgEl('svg');trails.classList.add('battle-move-trails');trails.setAttribute('aria-hidden','true');
 let trailKey='',lastPositions=new Map(),ghostSource=null,ghostId=null;
 const boardMessage = el('p','battle-scene-board-message');
 const fieldTools=el('div','battle-field-tools');
 const fieldQuick=el('div','battle-field-quick');
 const abilityDialog=el('dialog','battle-ability-dialog');
 abilityDialog.setAttribute('aria-labelledby','battle-ability-title');
 const conditionDialog=el('dialog','battle-condition-dialog');
 conditionDialog.setAttribute('aria-label','Conditions');
 const conditionBody=el('div','battle-condition-picker');conditionDialog.append(conditionBody);
 conditionDialog.addEventListener('click',e=>{if(e.target===conditionDialog)conditionDialog.close();});
 const abilityBody=el('div','battle-ability-detail');
 abilityDialog.append(abilityBody);
 abilityDialog.addEventListener('click',e=>{if(e.target===abilityDialog)abilityDialog.close();});
 fieldQuick.hidden=true;
 const fieldOnly=()=>Boolean(root?.classList.contains('is-panel-collapsed')||panel.closest('[role=tabpanel][hidden]'));
 let hoveredId=null,hoverTimer=0,abilityScrollId=null,abilityScrollTop=0,expandedDefenseId=null,crowdedExpandedId=null;
 const editorHost=()=>selected()?.position||fieldOnly()?fieldQuick:panel;
 const focusEditor=key=>(editorHost().querySelector('[data-battle-edit-value="'+key+'"]')??panel.querySelector('[data-battle-edit-value="'+key+'"]'))?.focus({preventScroll:true});

 const marksSvg=svgEl('svg'), existingMarks=svgEl('g'), previewMark=svgEl('path');
 marksSvg.classList.add('battle-scene-marks');
 marksSvg.setAttribute('aria-hidden','true');
 previewMark.classList.add('battle-scene-mark-preview');
 marksSvg.append(existingMarks,previewMark);
 let tool='select', markDraft=null, textPoint=null, markText='', chosenMark=null;
 const textEditor=el('form','battle-scene-map-text-editor');textEditor.hidden=true;
 const textInput=el('input');textInput.type='text';textInput.maxLength=160;textInput.required=true;
 textInput.enterKeyHint='done';textInput.dataset.battleMarkText='';
 const textCommit=button('✓',()=>{});textCommit.type='submit';
 const textCancel=button('×',()=>{clearTextDraft();stage.focus({preventScroll:true});});
 textEditor.append(textInput,textCommit,textCancel);
 textInput.addEventListener('input',()=>{markText=textInput.value;});
 for(const name of ['click','pointerdown','pointerup','touchstart','touchend'])textEditor.addEventListener(name,e=>e.stopPropagation());
 textEditor.addEventListener('submit',e=>{e.preventDefault();e.stopPropagation();textSave();});
 textEditor.addEventListener('keydown',e=>{
   e.stopPropagation();if(e.key==='Escape'){e.preventDefault();clearTextDraft();stage.focus({preventScroll:true});}
 });
 function clearTextDraft(){textPoint=null;markText='';textInput.value='';textEditor.hidden=true;}
 function positionTextEditor() {
   const a=asset();if(textEditor.hidden||!textPoint||!a)return;
   const r=stage.getBoundingClientRect(),c=canvas.getBoundingClientRect();if(!r.width||!r.height)return;
   const view=window.visualViewport;
   const left=Math.max(0,c.left-r.left),right=Math.min(r.width,c.right-r.left);
   const top=Math.max(0,c.top-r.top),bottom=Math.min(r.height,c.bottom-r.top,(view?view.offsetTop+view.height:innerHeight)-r.top);
   if(right-left<=0||bottom-top<=0)return;
   const x=textPoint.x/a.width*r.width,y=textPoint.y/a.height*r.height;
   const end=textPoint.x>a.width*.72;
   const available=end?x-left:right-x;
   const width=Math.min(272,right-left,Math.max(Math.min(160,right-left),available));
   textEditor.dataset.align=end?'end':'start';textEditor.style.width=width+'px';
   const h=textEditor.offsetHeight||44;
   textEditor.style.left=Math.max(left,Math.min(right-width,end?x-width:x))+'px';
   textEditor.style.top=Math.max(top,Math.min(bottom-h,y<Math.max(14,(geom()?.cell??32)*.62)/a.height*r.height?y:y-h/2))+'px';
 }
 function drawTextEditor(focus=false){
   const show=tool==='text'&&Boolean(textPoint)&&allowedMarks();
   textEditor.hidden=!show;
   if(!show)return;
   const x=labels();textInput.setAttribute('aria-label',x.textOnMap);textInput.placeholder=x.typeForText;
   textCommit.title=x.addText;textCommit.setAttribute('aria-label',x.addText);textCommit.disabled=blocked();
   textCancel.title=x.cancelEdit;textCancel.setAttribute('aria-label',x.cancelEdit);
   positionTextEditor();if(focus)textInput.focus({preventScroll:true});
 }
 function selectedMark(){return current?.scene?.marks?.find(m=>m.id===chosenMark&&m.canDelete);}
 function selectMark(mark,event){if(tool!=='select'||!allowedMarks()||!mark.canDelete||blocked())return;
   if(event){
     // A painted mark may cross a token; the token is the primary target.
     const target=document.elementsFromPoint(event.clientX,event.clientY).map(n=>n.closest('[data-battle-token]')).find(Boolean);
     const participant=target&&list().find(p=>p.id===target.dataset.battleToken);
     if(participant){selectToken(participant);return;}
     if(chosen&&chosen.type!=='participant'){placeAt(hit(event));return;}
   }
   chosenMark=chosenMark===mark.id?null:mark.id;chosen=null;editingField=null;fieldSource='';actorMore=false;
   cursor=null;drawCursor();draw();stage.focus({preventScroll:true});
 }
 function removeSelectedMark(){const mark=selectedMark();if(tool!=='select'||!allowedMarks()||!mark||blocked())return;
   void go('battle-mark-remove',{id:mark.id},labels().markRemoved).then(ok=>{if(ok&&chosenMark===mark.id){chosenMark=null;draw();}});
 }
 const allowedMarks=()=>visible()&&(master()||(active()&&current?.scene?.canAnnotate===true));
 function drawMarks() {
   const a=asset(); if (!a) return;
   marksSvg.setAttribute('aria-hidden',String(tool!=='select'||!allowedMarks()));
   marksSvg.setAttribute('viewBox','0 0 '+a.width+' '+a.height);
   existingMarks.replaceChildren();
   for(const mark of current.scene?.marks||[]) {
     const node=svgEl(mark.kind==='stroke'?'path':'text');
     const color=/^#[0-9a-f]{6}$/i.test(mark.color)?mark.color:'#d09070';
     node.classList.add('battle-scene-mark', 'battle-scene-mark-'+mark.kind);
     node.style.setProperty('--battle-mark-color',color);
     if (mark.kind==='stroke') {
       const path=mapMarkPath(mark.points||[]);
       const halo=svgEl('path');halo.classList.add('battle-scene-mark-outline');halo.setAttribute('d',path);
       existingMarks.append(halo);node.setAttribute('d',path);
       if(tool==='select'&&allowedMarks()&&mark.canDelete){
         const hit=svgEl('path');hit.classList.add('battle-scene-mark-hit');hit.setAttribute('d',path);
         hit.dataset.battleMarkHit=mark.id;hit.addEventListener('click',e=>{e.stopPropagation();selectMark(mark,e);});
         existingMarks.append(hit);
       }
     }
     else {
       if(mark.x>a.width*.72) node.setAttribute('text-anchor','end');
       if(mark.y<Math.max(14,(geom()?.cell??32)*.62))node.setAttribute('dominant-baseline','hanging');
       node.textContent=mark.text;
       node.setAttribute('x',mark.x);node.setAttribute('y',mark.y);
       node.setAttribute('font-size',String(Math.max(14,(geom()?.cell??32)*.62)));
     }
     if (tool==='select'&&allowedMarks()&&mark.canDelete) {
       node.classList.add('is-erasable');node.classList.toggle('is-selected',chosenMark===mark.id);
       node.dataset.battleMarkId=mark.id;node.setAttribute('role','button');node.setAttribute('tabindex','0');
       node.setAttribute('aria-label',mark.text||labels().annotation);node.setAttribute('aria-pressed',String(chosenMark===mark.id));
       node.addEventListener('click',e=>{e.stopPropagation();selectMark(mark,e);});
       node.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();selectMark(mark);}});
     }
     existingMarks.append(node);
   }
   stage.dataset.battleTool=tool;drawTextEditor();
 }
 function nativePoint(e) {
   const a=asset(),r=stage.getBoundingClientRect();
   if (!a||!r.width||!r.height) return null;
   return {
     x:Math.max(0,Math.min(a.width-1,Math.round((e.clientX-r.left)*a.width/r.width))),
     y:Math.max(0,Math.min(a.height-1,Math.round((e.clientY-r.top)*a.height/r.height)))
   };
 }
 function clearDraft() {
   markDraft=null;chosenMark=null;clearTextDraft();previewMark.removeAttribute('d');
 }
 function selectTool(next) {
   tool=next;chosen=null;fieldSource='';editingField=null;clearDraft();draw();
 }
 function textSave() {
   const value=markText.trim(),point=textPoint;
   if (!point||!value||blocked()||!allowedMarks()) return;
   void go('battle-mark-add',{mark:{kind:'text',x:point.x,y:point.y,text:value}},labels().markSaved)
     .then(ok=>{if(ok&&textPoint===point){clearTextDraft();draw();}});
 }
 function drawAnnotationControls(section) {
   if (!allowedMarks()) return;
   const x=labels(), group=el('div','battle-scene-strip battle-scene-mark-tools');
   group.setAttribute('role','group');group.setAttribute('aria-label',x.annotationTools);
   for(const [id,name,glyph] of [['select',x.selectTool,''],['pencil',x.pencilTool,'✎'],['text',x.textTool,'T']]) {
     const b=button(glyph,()=>selectTool(id),blocked());
     if(id==='select'){
       const icon=svgEl('svg'),path=svgEl('path');
       icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('width','22');icon.setAttribute('height','22');
       icon.setAttribute('aria-hidden','true');icon.setAttribute('focusable','false');
       path.setAttribute('d','M5 3l14 11-7 1-3 6z');
       path.setAttribute('fill','none');path.setAttribute('stroke','currentColor');path.setAttribute('stroke-width','2');
       path.setAttribute('stroke-linejoin','round');path.setAttribute('stroke-linecap','round');icon.append(path);b.append(icon);
     }
     b.title=name;b.setAttribute('aria-label',name);b.setAttribute('aria-pressed',String(tool===id));
     b.dataset.battleMarkTool=id;group.append(b);
   }
   section.append(group);
   if(tool==='select'&&selectedMark()) {
     const remove=button('🗑',removeSelectedMark,blocked());remove.dataset.battleMarkDelete='';
     remove.title=master()?x.eraseToolAll:x.eraseTool;remove.setAttribute('aria-label',remove.title);group.append(remove);
   }
 }
 cursorNode.hidden = true;
 stage.append(mapImage,grid,marksSvg,trails,tokens,conditionLayer,cursorNode,textEditor);
 canvas.append(stage,boardMessage); board.append(fieldTools,canvas,fieldQuick,abilityDialog,conditionDialog);
 canvas.addEventListener('scroll',()=>{positionTextEditor();positionQuick();},{passive:true});
 window.visualViewport?.addEventListener('resize',positionTextEditor);
 const boardActors=el('nav','battle-scene-actor-strip');boardActors.hidden=true;board.append(boardActors);
 const bothTouches=e=>{
   if(e.touches.length!==2)return null;
   const [a,b]=e.touches;
   return {x:(a.clientX+b.clientX)/2,y:(a.clientY+b.clientY)/2,
     distance:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)};
 };
 let pinch=null,pan=null,touchDrag=null,suppressClicksUntil=0;
 function changeZoom(value,anchor,source=anchor) {
   if(stage.hidden)return;
   const previous=stage.getBoundingClientRect(),scroll=canvas.getBoundingClientRect();
   const target=anchor??{x:scroll.x+scroll.width/2,y:scroll.y+scroll.height/2};
   const origin=source??target;
   const x=(origin.x-previous.x)/Math.max(1,previous.width);
   const y=(origin.y-previous.y)/Math.max(1,previous.height);
   zoom=Math.max(1,Math.min(16,value));resize();
   const next=stage.getBoundingClientRect();
   canvas.scrollLeft+=next.x+next.width*x-target.x;
   canvas.scrollTop+=next.y+next.height*y-target.y;
 }
 board.addEventListener('wheel',e=>{
   // Ability rows are a scrollable control; their wheel never changes map scale.
   const actionRail=e.target.closest?.('.battle-selected-actions');
   if(actionRail){if(actionRail.scrollWidth>actionRail.clientWidth&&Math.abs(e.deltaY)>Math.abs(e.deltaX)){e.preventDefault();actionRail.scrollLeft+=e.deltaY;}return;}
   if(e.target.closest?.('.battle-ability-dialog'))return;
   if(stage.hidden||e.deltaY===0||!(canvas.contains(e.target)||(fieldQuick.hasAttribute('data-token-local')&&fieldQuick.contains(e.target))))return;
   e.preventDefault();changeZoom(zoom*(e.deltaY<0?1.18:1/1.18),{x:e.clientX,y:e.clientY});
 },{passive:false});
 board.addEventListener('touchstart',e=>{
   const touches=bothTouches(e);if(!touches||stage.hidden||!(canvas.contains(e.target)||(fieldQuick.hasAttribute('data-token-local')&&fieldQuick.contains(e.target))))return;
   e.preventDefault();pinch=touches;pan=null;
   if(touchDrag)cancelTouchDrag();
   markDraft=null;previewMark.removeAttribute('d');
 },{passive:false});
 board.addEventListener('touchmove',e=>{
   const next=bothTouches(e);if(!pinch||!next)return;
   e.preventDefault();changeZoom(zoom*next.distance/Math.max(1,pinch.distance),next,pinch);pinch=next;
 },{passive:false});
 const endPinch=e=>{
   if(!pinch||e.touches.length>=2)return;
   pinch=null;suppressClicksUntil=performance.now()+240;finishGesture();
 };
 board.addEventListener('touchend',endPinch);
 board.addEventListener('touchcancel',endPinch);
 canvas.addEventListener('pointerdown',e=>{
   if(stage.hidden||zoom===1||tool!=='select'||pinch||!e.isPrimary||e.button!==0||e.target.closest('[data-battle-token]'))return;
   pan={id:e.pointerId,x:e.clientX,y:e.clientY,left:canvas.scrollLeft,top:canvas.scrollTop,dragged:false};
 });
 canvas.addEventListener('pointermove',e=>{
   if(!pan||pan.id!==e.pointerId||pinch)return;
   const dx=e.clientX-pan.x,dy=e.clientY-pan.y;
   if(!pan.dragged&&Math.hypot(dx,dy)>6){pan.dragged=true;canvas.setPointerCapture(e.pointerId);canvas.dataset.panning='';}
   if(pan.dragged){canvas.scrollLeft=pan.left-dx;canvas.scrollTop=pan.top-dy;}
 });
 const endPan=e=>{
   if(!pan||pan.id!==e.pointerId)return;
   if(pan.dragged)suppressClicksUntil=performance.now()+150;
   pan=null;delete canvas.dataset.panning;finishGesture();
 };
 for(const name of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(name,endPan);
 // Suppress only the compatibility click from a completed gesture. A new
 // primary press is a new intent, even if it follows a drag immediately.
 board.addEventListener('pointerdown',e=>{if(e.isPrimary&&e.button===0&&!pinch)suppressClicksUntil=0;},true);
 board.addEventListener('click',e=>{
   if(e.detail!==0&&(canvas.contains(e.target)||fieldQuick.contains(e.target))&&performance.now()<suppressClicksUntil){e.preventDefault();e.stopImmediatePropagation();}
 },true);
 const labels = () => {
  const language=current?.language??'en',base=M[language];
  return current?.classic||current?.scene?.classic?{...base,bestiary:language==='ru'?'Бестиарий':'Bestiary'}:base;
 };
 const local = value => textOf(value,current?.language ?? 'en');
 const list = () => current?.scene?.participants || [];

 const asset = () => current?.scene?.mapAsset;
 const isScoped=()=>Boolean(current?.master&&current.inspector);
 const sameHex=(a,b)=>a?.q!==undefined&&b?.q!==undefined&&a.q===b.q&&a.r===b.r;
 let requestedScene=null, newSceneName='', renameScene=null, sceneUpload=false, creationHex;
 const active = () => current?.scene?.status === 'active';
 const master = () => Boolean(current?.master);
 const blocked = () => busy || !current?.enabled;
 const visible = () => page === 'battle' && Boolean(current?.scene) && (master() || active()) &&
  (current.workspaceOpen??(!isScoped()||current.inspector.open));
 const selected = () => chosen?.type === 'participant' ? list().find(x => x.id === chosen.id) : undefined;
 const movable = p => Boolean(p && (master() || p.canMove));
 const voluntaryMove=p=>movable(p)&&(master()||(!p.pet||p.canDrive)&&(!p.mountedOn||list().find(m=>m.id===p.mountedOn)?.canDrive)&&(!p.position||!p.conditions?.some(id=>id==='Grabbed'||id==='Unconscious')));
 const cardName = p => local(p.nameI18n ?? p.name) || current?.heroes?.find(h=>h.id===p.heroId)?.name || '—';
 const profile = p => (current?.classic||current?.scene?.classic?undefined:(current?.catalog || []).find(c => c.id === (p?.profileId??p?.templateId)))??(p?.pet&&p.petMaxStamina!==undefined?{stamina:p.petMaxStamina,ad:p.stats?.ad??0,actions:p.actions}:undefined);
 const worldHidden = value => {
  board.hidden = !value;
  board.classList.toggle('map-viewport',value);
  if (world) world.hidden = value;
  root?.toggleAttribute('data-battle-open', value);
 };
 function syncBoard() {
  if(paintingBlocked()){deferredPaint=true;return;}
  const ref = asset();
  const retained=Boolean(current?.enabled&&assetKey&&current.scene&&(master()||active())&&assetKey===ref?.id&&!visible());
  const key = (visible()||retained) && ref?.id ? ref.id : '';
  if (assetKey !== key) {
   assetKey = key; imageRequest?.abort();
   if (assetUrl) URL.revokeObjectURL(assetUrl);
   assetUrl = ''; mapImage.removeAttribute('src'); mapImage.hidden=true; stage.hidden=true;
   stage.style.removeProperty('--battle-blank-tint');
   stage.removeAttribute('data-battle-blank');
   boardMessage.textContent = key ? labels().loading : labels().needMap;
   if(key&&ref.kind==='blank') {
     if (!/^#[\da-f]{6}$/i.test(ref.color)) {
       boardMessage.textContent=labels().badImage;
     } else {
       stage.dataset.battleBlank='';
       stage.style.setProperty('--battle-blank-tint',ref.color);
       stage.hidden=false;boardMessage.textContent='';
     }
   } else if (key) {
    const controller = new AbortController(); imageRequest = controller;
    void loadBattleImage(key,controller.signal).then(blob => {
     if (!blob?.size || !supportedImages.has(blob.type)) throw new Error('image');
     if (disposed || controller.signal.aborted) return;
     retainImage(key,blob);
     assetUrl = URL.createObjectURL(blob); mapImage.src = assetUrl; mapImage.hidden=false;
     boardMessage.textContent = ''; stage.hidden = false; resize();
    }).catch(() => {
     if (!disposed && !controller.signal.aborted) boardMessage.textContent = labels().badImage;
    });
   }
  }
  worldHidden(visible());
  drawTokens(); resize(); drawMarks();
 }
 function geom() {
  const ref = asset(), g = current?.scene?.grid;
  if (!ref || !g || !g.columns || !g.rows) return null;
  return {cell:g.cellSize, x:g.offsetX || 0, y:g.offsetY || 0, cols:g.columns, rows:g.rows};
 }
 function resize() {
  if (board.hidden || !asset() || !geom()) return;
  const {width,height} = asset();
  const spaceW = canvas.clientWidth, spaceH = canvas.clientHeight;
  if (!spaceW || !spaceH) return;
  const ratio = Math.min(spaceW / width,spaceH / height)*zoom;
  stage.dataset.battleZoomed=String(zoom>1);
  stage.style.setProperty('--battle-zoom',String(zoom));
  stage.style.width = width * ratio + 'px'; stage.style.height = height * ratio + 'px';
  const g = geom();
  stage.style.setProperty('--battle-size',g.cell*ratio+'px');
  Object.assign(grid.style,{inset:'auto',left:g.x*ratio+'px',top:g.y*ratio+'px',
    width:g.cell*g.cols*ratio+'px',height:g.cell*g.rows*ratio+'px',backgroundPosition:'0 0'});

  drawCursor();positionTextEditor();positionQuick();
 }
 let dragInProgress=false,nativeDrag=null,deferredPaint=false,actorMore=false,settingsOpen=false;
 const paintingBlocked=()=>dragInProgress||!!touchDrag||!!pinch||Boolean(pan?.dragged);
 function finishGesture(){if(!paintingBlocked()&&deferredPaint){deferredPaint=false;syncBoard();draw();}}
 const observer = new ResizeObserver(resize); observer.observe(canvas);
 const toolbarObserver=new ResizeObserver(()=>{
  const h=fieldTools.getBoundingClientRect().bottom-board.getBoundingClientRect().top;
  board.style.setProperty('--battle-tools-height',Math.max(0,h)+'px');
 });toolbarObserver.observe(fieldTools);
 let prevFieldOnly=fieldOnly();
 const panelObserver=new MutationObserver(()=>{
  const next=fieldOnly();if(next===prevFieldOnly)return;
  prevFieldOnly=next;fieldSource='';if(current)draw();
 });
 if(root)panelObserver.observe(root,{attributes:true,attributeFilter:['class']});
 const sidePanel=panel.closest('.side-panel');if(sidePanel)panelObserver.observe(sidePanel,{attributes:true,subtree:true,attributeFilter:['hidden']});
 // A map token may span several cells. Keep the grabbed cell fixed relative to
 // its anchor; drag sources off the map instead place their anchor at the target.
 function dragItem(node,item,e){
  if(!node.matches('.battle-scene-token'))return item;
  const part=list().find(p=>p.id===item.id),p=part?.mountedOn?list().find(p=>p.id===part.mountedOn):part,grab=hit(e);
  if(!p?.position||!grab)return item;
  const size=p.size??1;
  return {...item,grab:{col:Math.max(0,Math.min(size-1,grab.col-p.position.col)),
   row:Math.max(0,Math.min(size-1,grab.row-p.position.row))}};
 }
 function dragSize(item){
  if(item?.type==='participant'){const p=list().find(p=>p.id===item.id);return (p?.mountedOn?list().find(q=>q.id===p.mountedOn):p)?.size??1;}
  if(item?.type==='pet')return current.scene?.petSources?.find(p=>p.id===item.id)?.size??1;
  if(item?.type==='hero')return current?.heroes?.find(p=>p.id===item.id)?.size??1;
  if(item?.type==='catalog')return current?.catalog?.find(p=>p.id===item.id)?.size??1;
  return 1;
 }
 function dragDestination(item,e){
  const cell=hit(e),g=geom(),size=dragSize(item);
  if(!cell||!g)return;
  const col=cell.col-(item?.grab?.col??0),row=cell.row-(item?.grab?.row??0);
  if(col<0||row<0||col+size>g.cols||row+size>g.rows)return;
  return {col,row};
 }
 function clearDragGhost(){
  tokens.querySelectorAll('[data-battle-drag-source]').forEach(n=>n.removeAttribute('data-battle-drag-source'));ghostSource=null;
  ghostId=null;cursorNode.replaceChildren();delete cursorNode.dataset.battleGhost;
 }
 function dragPreview(item,destination){
  if(item?.grab&&ghostId!==item.id){
   clearDragGhost();
   const source=list().find(p=>p.id===item.id),p=source?.mountedOn?list().find(p=>p.id===source.mountedOn):source;
   if(p){
    ghostId=item.id;
    const riders=list().filter(r=>r.mountedOn===p.id);
    for(const node of tokens.children)if(node.dataset.battleToken===p.id||riders.some(r=>r.id===node.dataset.battleToken))node.setAttribute('data-battle-drag-source','');
    cursorNode.dataset.battleGhost='';
    portrait(cursorNode,cardName(p),options.tokenUrl?.(p.token,p.profileId,p.avatarId));
    for(const rider of riders){const overlay=el('span','battle-mounted-ghost'),[dx,dy]=riderOffset(rider,p);overlay.style.width=overlay.style.height='calc(var(--battle-size) * .78)';overlay.style.left='calc(50% + var(--battle-size) * '+dx+')';overlay.style.top='calc(50% + var(--battle-size) * '+dy+')';portrait(overlay,cardName(rider),options.tokenUrl?.(rider.token,rider.profileId,rider.avatarId));cursorNode.append(overlay);}
   }
  }
  cursor=destination?{...destination,size:dragSize(item)}:null;drawCursor();
 }
 function touchDestination(e,item){
  const area=canvas.getBoundingClientRect();
  return e.clientX>=area.left&&e.clientX<area.right&&e.clientY>=area.top&&e.clientY<area.bottom?dragDestination(item,e):undefined;
 }
 function cancelTouchDrag(){
  if(!touchDrag)return;
  if(touchDrag.moved){suppressClicksUntil=performance.now()+180;cursor=null;drawCursor();}
  touchDrag=null;clearDragGhost();delete stage.dataset.battleTouchDrag;delete board.dataset.battleDragging;finishGesture();
 }
 function bindTouchDrag(node,item){
  // Do not install on Compendium results: the reference list must keep normal scrolling.
  if(!node.matches('.battle-scene-token,.battle-scene-portrait'))return;
  const dock=node.matches('.battle-scene-portrait');
  node.addEventListener('pointerdown',e=>{
   if(e.pointerType!=='touch'||!e.isPrimary||e.button!==0||tool!=='select'||blocked()||pinch||stage.hidden)return;
   touchDrag={id:e.pointerId,item:dragItem(node,item,e),x:e.clientX,y:e.clientY,moved:false,dock};
  });
  node.addEventListener('pointermove',e=>{
   const t=touchDrag;
   if(!t||t.id!==e.pointerId||pinch)return;
   const dx=e.clientX-t.x,dy=e.clientY-t.y;
   if(!t.moved){
    if(Math.hypot(dx,dy)<9)return;
    if(t.dock&&Math.abs(dx)>Math.abs(dy)*1.15){cancelTouchDrag();return;}
    t.moved=true;stage.dataset.battleTouchDrag='';board.dataset.battleDragging='';
    try{node.setPointerCapture(e.pointerId);}catch{}
   }
   e.preventDefault();dragPreview(t.item,touchDestination(e,t.item));
  });
  node.addEventListener('pointerup',e=>{
   const t=touchDrag;if(!t||t.id!==e.pointerId)return;
   const destination=t.moved&&!pinch?touchDestination(e,t.item):undefined;
   // A room update may have queued a repaint while the finger was down.
   // Commit a stationary tap on the still-connected node before releasing
   // the gesture; that repaint would otherwise remove its native click target.
   if(!t.moved&&!pinch){node.click();suppressClicksUntil=performance.now()+240;}
   cancelTouchDrag();if(destination)void place(t.item,destination);
  });
  for(const name of ['pointercancel','lostpointercapture'])node.addEventListener(name,e=>{
   if(touchDrag?.id===e.pointerId&&(name!=='lostpointercapture'||e.target===node))cancelTouchDrag();
  });
  node.addEventListener('click',e=>{
   if(e.detail!==0&&performance.now()<suppressClicksUntil){e.preventDefault();e.stopImmediatePropagation();}
  },true);
 }
 const beginDrag = (node,item) => {
  node.draggable = true;
  let grabbed;
  node.addEventListener('pointerdown',e=>{
   if(e.pointerType==='mouse'&&e.button===0)grabbed=dragItem(node,item,e);
  });
  node.addEventListener('pointerup',()=>{grabbed=null;});
  node.addEventListener('dragstart', e => {
   if (blocked() || !e.dataTransfer) {e.preventDefault();return;}
   dragInProgress=true;board.dataset.battleDragging='';nativeDrag=grabbed??dragItem(node,item,e);grabbed=null;
   e.dataTransfer.effectAllowed = 'move';
   e.dataTransfer.setData('application/x-hexcrawl-battle',JSON.stringify(nativeDrag));
  });
  node.addEventListener('dragend',()=>{nativeDrag=null;dragInProgress=false;delete board.dataset.battleDragging;clearDragGhost();cursor=null;drawCursor();finishGesture();});
  bindTouchDrag(node,item);
 };
 function choose(item) {
  editingField=null;actorMore=false;fieldSource='';chosenMark=null;
  chosen = chosen?.type === item.type && chosen?.id === item.id ? null : item;
  draw();
 }
 function selectToken(p) {
  hoveredId=null;clearTimeout(hoverTimer);
  if(!p.position&&!root?.classList.contains('is-panel-collapsed')&&panel.parentElement?.closest('[role=tabpanel][hidden]'))options.openBattle?.();
  choose({type:'participant',id:p.id});
  if(!p.position&&!fieldOnly()&&selected()?.id===p.id)requestAnimationFrame(()=>{
   const selection=panel.querySelector('[data-battle-selected]');
   const action=selection?.querySelector('.battle-selected-actions');
   const resources=selection?.querySelector('.battle-selected-resources');
   const last=resources??action;
   const scrollRegion=panel.closest('.side-panel');
   if(!last||!scrollRegion||!last.getClientRects().length)return;
   const edge=Math.min(innerHeight,scrollRegion.getBoundingClientRect().bottom);
   const bottom=last.getBoundingClientRect().bottom;
   if(bottom>edge-5)scrollRegion.scrollTop+=bottom-edge+5;
  });
 }
 function drawTrails(g,ref){
  const key=visible()&&g&&ref?JSON.stringify([current.scope,current.scene?.id,ref.id,g.cell,g.x,g.y,g.cols,g.rows]):'';
  if(key!==trailKey){trails.replaceChildren();lastPositions.clear();trailKey=key;}
  if(!key)return;
  trails.setAttribute('viewBox','0 0 '+ref.width+' '+ref.height);
  const next=new Map();
  for(const p of list()){
   if(!p.position)continue;
   const now={...p.position,size:p.size??1},prev=lastPositions.get(p.id);
   next.set(p.id,now);
   if(!prev||p.mountedOn||(prev.col===now.col&&prev.row===now.row))continue;
   const line=svgEl('line');line.classList.add('battle-move-trail');
   const center=(v,axis)=>g[axis]+g.cell*(v[axis==='x'?'col':'row']+v.size/2);
   for(const [prop,val] of [['x1',center(prev,'x')],['y1',center(prev,'y')],['x2',center(now,'x')],['y2',center(now,'y')]])line.setAttribute(prop,String(val));
   trails.append(line);setTimeout(()=>line.remove(),1650);
  }
  lastPositions=next;
 }
 function riderOffset(rider,mount){
  const riders=list().filter(p=>p.mountedOn===mount?.id),i=riders.findIndex(p=>p.id===rider.id),n=riders.length;
  const patterns={1:[[0,0]],2:[[-.45,0],[.45,0]],3:[[0,-.52],[-.48,.36],[.48,.36]],4:[[-.47,-.47],[.47,-.47],[-.47,.47],[.47,.47]]};
  return patterns[n]?.[i]??[0,0];
 }
 function drawTokens() {
  tokens.replaceChildren();conditionLayer.replaceChildren();
  const g = geom(), ref = asset();
  drawTrails(g,ref);
  if (!g || !ref) return;
  for (const p of [...list()].sort((a,b)=>Number(!!a.mountedOn)-Number(!!b.mountedOn))) {
   if (!p.position) continue;
   const node = button('',e => {e.stopPropagation(); selectToken(p);});
   const name = cardName(p); node.className = 'battle-scene-token';
   node.dataset.battleToken = p.id;
   node.dataset.side = p.kind === 'hero'||p.pet||p.classicAnimal ? 'hero' : 'opponent';
   if(p.mountedOn){node.dataset.battleMounted='';node.title=cardName(p)+' · '+(current.language==='ru'?'Верхом':'Mounted');}
   node.setAttribute('aria-pressed',String(selected()?.id===p.id));
   node.setAttribute('aria-label',name); node.title = name;
   node.style.left = (g.x + g.cell * p.position.col) / ref.width * 100 + '%';
   node.style.top = (g.y + g.cell * p.position.row) / ref.height * 100 + '%';
   node.style.width = node.style.height = 'calc(var(--battle-size) * ' + (p.size ?? 1) + ' - var(--battle-token-inset) * 2)';
   if(p.mountedOn){
    const mount=list().find(m=>m.id===p.mountedOn),offset=((mount?.size??2)-.78)/2,[dx,dy]=riderOffset(p,mount);
    node.style.zIndex='3';node.style.width=node.style.height='calc(var(--battle-size) * .78)';
    node.style.left=(g.x+g.cell*(p.position.col+offset+dx))/ref.width*100+'%';
    node.style.top=(g.y+g.cell*(p.position.row+offset+dy))/ref.height*100+'%';
    // The usual token inset would shift the center. The rider's own border
    // remains distinct but its centre matches the mount exactly.
    node.style.transform='none';
   }
   portrait(node, name, options.tokenUrl?.(p.token,p.profileId,p.avatarId));
   node.addEventListener('pointerenter',e=>{
    if(e.pointerType!=='mouse'||tool!=='select'||selected()||chosen)return;
    clearTimeout(hoverTimer);hoveredId=p.id;drawQuick();
   });
   node.addEventListener('pointerleave',e=>{
    if(e.pointerType==='mouse'&&hoveredId===p.id)deferHoverClose();
   });
   node.addEventListener('focus',()=>{if(node.matches(':focus-visible')&&!selected()&&!chosen&&tool==='select'){hoveredId=p.id;drawQuick();}});
   node.addEventListener('blur',()=>{if(hoveredId===p.id)deferHoverClose();});
   if (voluntaryMove(p)) beginDrag(node,{type:'participant',id:p.id});
   tokens.append(node);
   const badges=(p.classicConditions??[]).map(c=>({id:c.id,icon:c.icon,label:c.preset?crowConditionName(c.icon,current.language==='ru'):c.label})).concat((p.conditions??[]).map(id=>({id,icon:id,label:crowConditionName(id,current.language==='ru')})));
   if(badges.length){
    const row=el('div','battle-token-condition-row');row.dataset.battleConditions=p.id;
    row.style.left=node.style.left;row.style.top=(g.y+g.cell*(p.position.row+p.size))/ref.height*100+'%';
    row.style.width='calc(var(--battle-size) * '+(p.mountedOn ? .78 : p.size)+')';
    if(p.mountedOn)row.style.top=(parseFloat(node.style.top)+g.cell*.78/ref.height*100)+'%';
    row.style.setProperty('--condition-size','clamp(7px, calc(var(--battle-size) * '+(p.mountedOn ? .78 : p.size)+' / '+Math.max(3,badges.length)+'), 24px)');
    // Keep badges in the viewport when the token occupies the last grid row.
    const occupied=(col,row)=>list().some(other=>other.id!==p.id&&other.position&&col<other.position.col+other.size&&col+p.size>other.position.col&&row<other.position.row+other.size&&row+1>other.position.row);
    // Keep an indication at the token's lower edge if the next row is
    // occupied or outside the image. Never put it on top of a neighbor.
    row.toggleAttribute('data-bottom',!!p.mountedOn||p.position.row+p.size>=g.rows||occupied(p.position.col,p.position.row+p.size));
    for(const {id,icon,label} of badges){
     const badge=button('',e=>{e.stopPropagation();const next=!badge.hasAttribute('data-label');conditionLayer.querySelectorAll('[data-label]').forEach(n=>n.removeAttribute('data-label'));badge.toggleAttribute('data-label',next);});
     badge.className='battle-token-condition';badge.title=label;badge.setAttribute('aria-label',label);
     badge.append(crowConditionIcon(icon,current.language==='ru'),el('span','battle-condition-label',label));
     badge.addEventListener('pointerdown',e=>e.stopPropagation());
     badge.dataset.battleCondition=id;row.append(badge);
    }
    conditionLayer.append(row);
   }
  }
 }
 function hit(event) {
  const g = geom(), ref = asset(), r = stage.getBoundingClientRect();
  if (!g || !ref || !r.width || !r.height || stage.hidden) return;
  const col = Math.floor(((event.clientX - r.left)*ref.width/r.width - g.x)/g.cell);
  const row = Math.floor(((event.clientY - r.top)*ref.height/r.height - g.y)/g.cell);
  if (col >= 0 && col < g.cols && row >= 0 && row < g.rows) return {col,row};
 }
 function drawCursor() {
  const g = geom(), ref = asset();
  cursorNode.hidden = !cursor || !g || !ref;
  if (cursorNode.hidden) return;
  cursorNode.style.left = (g.x + cursor.col*g.cell)/ref.width*100+'%';
  cursorNode.style.top = (g.y + cursor.row*g.cell)/ref.height*100+'%';
  cursorNode.style.width = cursorNode.style.height = 'calc(var(--battle-size) * '+(cursor.size??1)+')';
 }
 async function go(kind, details={}, okStatus = '') {
  if (blocked()) return false;
  const s = current.scene;
  busy = true; error = false; status = ''; updateStatus();
  try {
   const r = await options.send(kind, kind === 'battle-create' ? details : {sceneId:s?.id,revision:s?.revision,...details});
   if (r!==true) {
    const code=typeof r==='object'&&r?r.code:undefined;
    if(code==='battle-storage-full'||code==='battle-map-does-not-fit') {
     status=code==='battle-storage-full'?labels().storageFull:labels().mapDoesNotFit;error=true;return false;
    }
    throw new Error('request');
   }
   status = okStatus; return true;
  } catch {
   error = true; status = labels().failed; return false;
  } finally {busy = false; if (!disposed) draw();}
 }
 function refToPlacement(item, position) {
  if (item?.type==='participant') {
   const p = list().find(x=>x.id===item.id);
   if (voluntaryMove(p)) return go('battle-move',{id:item.id,position});
  } else if(item?.type==='pet'&&current.scene?.petSources?.some(p=>p.id===item.id)){
   return go('battle-add-pet',{petId:item.id,position});
  } else if (master() && item?.type==='hero' && current.heroes?.some(h=>h.id===item.id)) {
   return go('battle-add-hero',{heroId:item.id,position});
  } else if (master() && item?.type==='catalog' && current.catalog?.some(h=>h.id===item.id)) {
   return go('battle-add-opponent',{profileId:item.id,position});
  }
 }
 async function place(item,position) {
  if (!position || !item || blocked()) return;
  const ok = await refToPlacement(item,position);
  if (ok && item.type!=='participant') { chosen = null; draw(); }
 }
 function placeAt(position) {
  // A selected token already on the map is never teleported by a stray tap.
  if(chosen?.type==='participant'&&list().find(p=>p.id===chosen.id)?.position)return;
  void place(chosen,position);
 }
stage.addEventListener('click',e=>{
 if(tool==='select') {if(chosenMark!==null){chosenMark=null;draw();return;}placeAt(hit(e));return;}
 if(tool!=='text'||!allowedMarks()||blocked())return;
 // A second tap with a nonempty draft must not move or automatically submit it.
 if(!textPoint||!markText.trim())textPoint=nativePoint(e);
 if(textPoint){textInput.value=markText;drawTextEditor(true);}
});
stage.addEventListener('pointerdown',e=>{
 if(tool!=='pencil'||!allowedMarks()||blocked()||!e.isPrimary||e.button!==0) return;
 const point=nativePoint(e); if (!point) return;
 e.preventDefault(); stage.setPointerCapture(e.pointerId);
 markDraft={pointerId:e.pointerId,points:[point]};
});
stage.addEventListener('pointermove',e=>{
 if(markDraft?.pointerId!==e.pointerId||markDraft.points.length>=markLimit) return;
 const point=nativePoint(e),last=markDraft.points.at(-1);
 if(!point||Math.hypot(last.x-point.x,last.y-point.y)<2)return;
 markDraft.points.push(point);previewMark.setAttribute('d',mapMarkPath(markDraft.points));
});
stage.addEventListener('pointerup',e=>{
 if (markDraft?.pointerId!==e.pointerId) return;
 const points=markDraft.points;markDraft=null;previewMark.removeAttribute('d');
 const last=nativePoint(e);
 if(last && points.length<markLimit && (last.x!==points.at(-1).x||last.y!==points.at(-1).y)) points.push(last);
 if(points.length>=2) void go('battle-mark-add',{mark:{kind:'stroke',points}},labels().markSaved);
});
for (const event of ['pointercancel','lostpointercapture']) stage.addEventListener(event,e=>{
 if (markDraft?.pointerId===e.pointerId) {markDraft=null;previewMark.removeAttribute('d');}
});
 stage.addEventListener('dragover', e => {
  if(tool!=='select'||!e.dataTransfer?.types.includes('application/x-hexcrawl-battle'))return;
  const destination=dragDestination(nativeDrag,e);
  if(nativeDrag)dragPreview(nativeDrag,destination);
  if(destination){e.preventDefault();e.dataTransfer.dropEffect='move';}
 });
 stage.addEventListener('dragleave',e=>{
  if(!stage.contains(e.relatedTarget)){cursor=null;drawCursor();}
 });
 stage.addEventListener('drop', e => {
  if(tool!=='select')return;
  try {
   const item = JSON.parse(e.dataTransfer?.getData('application/x-hexcrawl-battle'));
   e.preventDefault(); void place(item,dragDestination(item,e));
  } catch { /* Other drag types do not belong to this board. */ }
 });
 stage.tabIndex = 0;
 stage.addEventListener('focus', () => {
  if(tool!=='select'||chosenMark!==null)return;
  if (!cursor) cursor = selected()?.position ?? {col:0,row:0};
  drawCursor();
 });
 stage.addEventListener('blur', () => {cursor = null; drawCursor();});
 stage.addEventListener('keydown', e => {
  if(tool==='select'&&chosenMark&&(e.key==='Delete'||e.key==='Backspace')){e.preventDefault();removeSelectedMark();return;}
  if(tool==='select'&&chosenMark&&e.key==='Escape'){e.preventDefault();chosenMark=null;draw();return;}
  if (e.target !== stage || tool!=='select') return;
  const g = geom(); if (!g) return;
  const delta = {ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
  if (delta) {
   e.preventDefault();
   const c = cursor ?? {col:0,row:0};
   cursor = {col: Math.max(0,Math.min(g.cols-1,c.col+delta[0])),row:Math.max(0,Math.min(g.rows-1,c.row+delta[1]))};
   stage.setAttribute('aria-label',labels().board+' · '+labels().cell+' '+(cursor.col+1)+', '+(cursor.row+1)); drawCursor();
  } else if (e.key==='Enter'||e.key===' ') { e.preventDefault(); placeAt(cursor); }
 });
 function setPage(value) {
  editingField=null;
  page = value; chosen = null; source = ''; fieldSource=''; error = false; status = ''; tool='select'; clearDraft();
  syncBoard(); draw();
 }
 function updateStatus() {
  for(const node of [panel,fieldQuick].map(host=>host.querySelector('[data-battle-status]')))if(node){node.textContent = status; node.toggleAttribute('data-error',error);}
 }
 let draftFile, draftColumns=20, draftRows=15, draftBlankColumns=20, draftBoardSource='image';
 const setupFormIdentity=new WeakMap();
 function upload(section,replacing) {
  const x=labels(), form=el('form','battle-scene-form');
  setupFormIdentity.set(form,JSON.stringify([current.scope,replacing?'replace':'create',replacing?current.scene?.id:creationHex??current.inspector?.hex,draftBoardSource]));
  const mode=el('div','battle-scene-strip battle-scene-board-source');
  mode.setAttribute('role','group');mode.setAttribute('aria-label',x.boardSource);
  const fromImage=draftBoardSource==='image';
  for(const [kind,label] of [['image',x.rasterBoard],['blank',x.blankBoard]]) {
   const b=button(label,()=>{
    if(draftBoardSource!==kind){draftBoardSource=kind;draw();
     panel.querySelector('[data-battle-board-source="'+kind+'"]')?.focus({preventScroll:true});}
   },blocked());
   b.dataset.battleBoardSource=kind;b.setAttribute('aria-pressed',String(draftBoardSource===kind));mode.append(b);
  }
  form.append(mode);
  const sceneName=el('input');sceneName.required=true;sceneName.maxLength=80;sceneName.value=newSceneName;sceneName.dataset.battleSetupField='name';
  sceneName.addEventListener('input',()=>{newSceneName=sceneName.value;});
  if(isScoped()&&!replacing)form.append(inputLabel(x.sceneName,sceneName));
  const columns=numberInput(fromImage?draftColumns:draftBlankColumns,1,160);
  columns.dataset.battleSetupField='columns';
  const rows=fromImage?null:numberInput(draftRows,1,160);
  if(rows)rows.dataset.battleSetupField='rows';
  const blankUnavailable=!fromImage&&current.canCreateBlank===false;
  const submit=button(fromImage?x.import:x.createBlank,()=>{},blocked()||(fromImage&&!draftFile)||blankUnavailable,false);
  submit.type='submit';
  if(fromImage) {
   const file=el('input'); file.type='file';file.accept='image/png,image/jpeg,image/webp';
   const filename=el('small','',draftFile?.name||'');
   file.addEventListener('change',()=>{
    draftFile=file.files?.[0];filename.textContent=draftFile?.name||'';submit.disabled=blocked()||!draftFile;
   });
   form.append(inputLabel(x.image,file),filename);
  }
  columns.addEventListener('input',()=>{
   if(fromImage)draftColumns=columns.value;
   else draftBlankColumns=columns.value;
  });
  form.append(inputLabel(x.cols,columns));
  if(rows) {
   rows.addEventListener('input',()=>{draftRows=rows.value;});
   form.append(inputLabel(x.rows,rows));
  }
  form.append(submit);
  if(blankUnavailable)form.append(el('small','',x.blankNeedsParty));
  form.addEventListener('submit',async e=>{
   e.preventDefault();
   if(blocked()||(fromImage&&!draftFile)||blankUnavailable||(isScoped()&&!replacing&&!sceneName.value.trim()))return;
   if(replacing&&!window.confirm(x.replaceWarning))return;
   const scene=current.scene;
   const replace=replacing&&scene?{replace:{sceneId:scene.id,revision:scene.revision}}:{};
   let creation;
   if(fromImage) {
    let decoded;
    busy=true;error=false;status=x.uploading;updateStatus();
    try {decoded=await prepareBattleImage(draftFile);}
    catch {status=x.invalid;error=true;updateStatus();return;}
    finally {busy=false;}
    creation={asset:decoded,grid:{columns:Number(columns.value)}};
   } else creation={blank:{columns:Number(columns.value),rows:Number(rows.value)}};
   if(disposed||scene?.id!==current.scene?.id)return;
   const context=isScoped()?{hex:replacing?scene?.hex:creationHex??current.inspector.hex,...(!replacing&&{name:sceneName.value.trim()})}:{};
   sceneUpload=true;
   const ok=await go('battle-create',{...creation,...replace,...context,...(!replacing&&{private:true})});
   if(ok){
    draftFile=undefined;
    // The host may acknowledge the write before React applies the new scene.
    // Keep the pending entry flag until the new ID is observed, even on the same hex.
    if(!isScoped()||replacing||(current.scene?.id!==scene?.id&&sameHex(current.scene?.hex,context.hex))){
     sceneUpload=false;creationHex=undefined;setPage('battle');
    }
   }
   else sceneUpload=false;
  });
  section.append(form);
 }
 function gridAdjust(section) {
  const x=labels(), g=geom(), ref=asset(); if (!g || !ref || ref.kind==='blank') return;
  const details=el('section','battle-scene-setting-group');
  details.append(el('strong','',x.grid));
  const form=el('form','battle-scene-form'), cols=numberInput(g.cols,1,160);
  const scale=numberInput(g.cell,1,ref.width); scale.step='any';
  const left=numberInput(g.x,0,ref.width-1), top=numberInput(g.y,0,ref.height-1);
  cols.addEventListener('change',()=> {scale.value=String((ref.width-Number(left.value))/Number(cols.value));});
  form.append(inputLabel(x.cols,cols),inputLabel(x.scale,scale),inputLabel(x.x,left),inputLabel(x.y,top));
  const submit=button(x.save,()=>{},blocked());submit.type='submit';form.append(submit);
  form.addEventListener('submit',e=>{
   e.preventDefault();
   const offsetX=Number(left.value),offsetY=Number(top.value);
   const cellSize=Number(scale.value);
   const columns=Math.min(Number(cols.value),Math.floor((ref.width-offsetX+1e-8)/cellSize));
   if (columns<1||cellSize>ref.height-offsetY) {error=true;status=x.failed;updateStatus();return;}
   void go('battle-grid',{grid:{columns,cellSize,offsetX,offsetY}});
  });
  details.append(form); section.append(details);
 }
 function renderSources(section, fromCompendium=false,only,hidePicker=false,fieldPicker=false) {
  if (!master()) return;
  const x=labels(), controls=el('div','battle-scene-strip');
  const currentSource=fieldPicker?fieldSource:fromCompendium?'opponents':source;
  for (const kind of fromCompendium?[]:only??['heroes',...(current.catalog?.length?['opponents']:[]),'blank']) {
   const b = button(x[kind],()=>{source = source === kind ? '' : kind; draw();});
   b.setAttribute('aria-expanded',String(source===kind)); controls.append(b);
  }
  if (!fromCompendium&&!hidePicker) section.append(controls);
  if (!currentSource) return;
  const area=el('div','battle-scene-sources');
  const choices=el('ul','battle-scene-source-list');
  const spec=el('div','battle-scene-source-stat');
  const drawSpec=()=>{
   spec.replaceChildren();if (!fromCompendium) return;
   const c=current.catalog?.find(c=>c.id===compendiumProfileId);
   if(c) renderParticipantDetails(spec,{nameI18n:c.name,...(current.classic?{classicTemplateId:c.id,descriptionI18n:c.description}: {profileId:c.id})},true);
  };
  const candidate = (type,id,name,token) => {
   const item = {type,id};
   const row = el('li');
   const b = button('',()=>choose(item),fromCompendium&&!visible());
   b.className = 'secondary battle-scene-source';
   if(fromCompendium||fieldPicker){b.dataset.battleCatalogPick=id;if(visible())b.title=x.catalogPlace;}
   b.setAttribute('aria-pressed',String(chosen?.type===type&&chosen?.id===id));
   const ico=el('span','battle-scene-chip'); portrait(ico,name,options.tokenUrl?.(token,type==='catalog'?id:undefined));
   b.append(ico,el('span','',name)); if (!fromCompendium||visible()) beginDrag(b,item);row.append(b);
   if (!fromCompendium||visible()) {
    const add = button(fromCompendium||fieldPicker?x.reserve:'+',()=>void refToPlacement(item,undefined),blocked());
    add.title=fromCompendium||fieldPicker?x.reserveHint:x.addToList;
    add.setAttribute('aria-label',add.title+': '+name);row.append(add);
   }
   if(fromCompendium && type==='catalog') {
    const info=button('i',()=>{
      compendiumProfileId=compendiumProfileId===id?null:id;
      drawSpec();
      for(const btn of choices.querySelectorAll('[data-battle-stat-disclosure]')) btn.setAttribute('aria-expanded',String(btn.dataset.battleStatDisclosure===compendiumProfileId));
    });
    info.setAttribute('aria-label',x.stats+': '+name);info.dataset.battleStatDisclosure=id;info.setAttribute('aria-expanded',String(compendiumProfileId===id));row.append(info);
   }
   choices.append(row);
  };
  if (currentSource==='heroes') {
   const candidates=(current.heroes || []).filter(h=>!list().some(p=>p.heroId===h.id));
   for (const h of candidates) candidate('hero',h.id,h.name,h.token);
   if (!candidates.length) choices.append(el('li','',x.noHeroes));
  } else if (currentSource==='opponents') {
   const searchField = el('input');searchField.type='search';searchField.value=search; searchField.placeholder=x.search;
   const types = el('select');
   for (const value of ['all','monster','animal','human']) types.add(new Option(x[value],value));
   types.value=filter;
   if((fromCompendium||fieldPicker)&&visible()){
    const hint=el('small','battle-scene-hint',chosen?.type==='catalog'?x.place:x.catalogPlace);
    hint.dataset.battleCatalogHint='';hint.setAttribute('role','status');area.append(hint);
   }
   area.append(inputLabel(x.search,searchField),inputLabel(x.opponents,types));
   const update = () => {
    choices.replaceChildren();
    const term=norm(search);
    for (const p of current.catalog || []) {
     if ((filter==='all'||p.category===filter) && (!term || [p.name?.en,p.name?.ru,p.id].some(n=>norm(n ?? '').includes(term)))) {
      candidate('catalog',p.id,local(p.name),p.token);
     }
    }
    if (!choices.children.length) choices.append(el('li','',x.noMatches));
   };
   searchField.addEventListener('input',()=>{search=searchField.value;update();});
   types.addEventListener('change',()=>{filter=types.value;update();});update();
  } else {
   const form=el('form','battle-scene-form'), name=el('input');name.required=true;name.maxLength=80;
   const submit=button(x.addToList,()=>{},blocked(),false);submit.type='submit';
   form.append(inputLabel(x.name,name));
   const template=npcTemplateSelect('commoner');
   if(template)form.append(inputLabel(current.language==='ru'?'Боевой профиль':'Combat profile',template.wrap));
   form.append(submit);
   form.addEventListener('submit',e=>{
    e.preventDefault();
    if (name.value.trim()) void go('battle-add-opponent',{name:name.value.trim(),...(template&&{templateId:template.select.value})}).then(ok=>{if(ok){source='';fieldSource='';draw();}});
   });
   area.append(form);
  }
  if (choices.children.length || currentSource!=='blank') area.append(choices);
  if(fromCompendium) {area.append(spec);drawSpec();}
  section.append(area);
 }
 function editableNumberOrName(p,key,value,limits,maxDisplay,label) {
  const x=labels(), names=current.language==='ru'
    ? {edit:'Редактировать',done:'Готово',cancel:'Отмена',conflict:'Значение уже изменилось. Откройте редактирование заново.'}
    : {edit:'Edit',done:'Done',cancel:'Cancel',conflict:'The value already changed. Reopen the editor.'};
  const wrap=el('span','battle-scene-edit-value');
  const currentLabel=String(value??'—');
  const limiter=()=> {if(maxDisplay!==undefined&&maxDisplay!==null)wrap.append(el('small','battle-scene-max',' / '+maxDisplay));};
  function restoreFocus() {
   focusEditor(key);
  }
  if(editingField?.id!==p.id || editingField?.key!==key) {
   const b=button(currentLabel,()=>{
    if(selected()?.id!==p.id){chosen={type:'participant',id:p.id};hoveredId=null;}
    editingField={id:p.id,key,base:value,draft:value==null?'':String(value)};
    draw();restoreFocus();
   },blocked());
   b.className='crow-edit-value';b.dataset.battleEditValue=key;
   b.setAttribute('aria-label',names.edit+': '+label+' '+currentLabel);
   wrap.append(b);limiter();return wrap;
  }
  const editing=editingField;
  const form=el('form','battle-scene-inline-form');
  const input=limits?numberInput(editing.draft,limits[0],limits[1]):el('input');
  if(key.startsWith('classic-field:')){input.step='any';input.removeAttribute('min');input.removeAttribute('max');}
  if(!limits){input.type='text';input.required=true;input.maxLength=80;input.value=editing.draft;}
  input.dataset.battleEditValue=key;input.setAttribute('aria-label',label);
  input.addEventListener('input',()=>{editing.draft=input.value;});
  wrap.append(input);limiter();form.append(wrap);
  const close=()=>{editingField=null;draw();restoreFocus();};
  const saveButton=button('✓',()=>{},blocked());saveButton.type='submit';saveButton.setAttribute('aria-label',names.done);
  const cancel=button('×',close,blocked());cancel.setAttribute('aria-label',names.cancel);
  form.append(saveButton,cancel);
  form.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();}});
  form.addEventListener('submit',async e=>{
   e.preventDefault();if(blocked()||!input.value.trim())return;
   if(value!==editing.base){error=true;status=names.conflict;updateStatus();return;}
   const next=limits?Number(input.value):input.value.trim();
   if(next===value){close();return;}
   const changes=key.startsWith('classic-field:')?{classicFields:p.classicFields.map(f=>f.id===key.slice(14)?{...f,current:next}:f)}:key==='size'||key==='name'?{[key]:next}:{stats:{...(p.stats??{}),[key]:next}};
   if(await go(p.pet&&key==='stamina'?'battle-pet-stamina':'battle-update-opponent',p.pet&&key==='stamina'?{id:p.id,stamina:next}:{id:p.id,changes}))close();
   else if(editingField===editing)restoreFocus();
  });
  return form;
 }
 function npcTemplateSelect(value){
  if(current.classic)return;
  const humans=(current.catalog??[]).filter(p=>p.category==='human');
  if(!humans.length)return;
  const select=el('select');select.disabled=blocked();
  select.setAttribute('aria-label',current.language==='ru'?'Боевой профиль':'Combat profile');
  if(!value)select.add(new Option(current.language==='ru'?'Выбрать профиль':'Choose profile',''));
  for(const p of humans)select.add(new Option(local(p.name),p.id));
  select.value=value??'';
  const wrap=el('span','battle-scene-strip');
  const img=el('img','hx-hero-avatar');img.alt='';img.draggable=false;
  const preview=()=>{const p=humans.find(p=>p.id===select.value);img.hidden=!p;if(p)img.src=options.tokenUrl?.(p.token,p.id)??'';};
  select.addEventListener('change',preview);preview();
  wrap.append(img,select);
  return {select,wrap};
 }
 function renderParticipantDetails(section,p,reference=false,advanced=false) {
  const x=labels(), c=profile(p);
  const localKeys = current.language==='ru' ? {
   stamina:'Выносливость',ad:'Защита',speed:'Скорость',power:'Мощь',variantPower:'Вариант мощности',slots:'Ячейки',
   sizeClass:'Размер',strength:'Сила',agility:'Ловкость',mind:'Разум',walk:'пешком',fly:'полёт',swim:'плавание',
   climb:'лазание',burrow:'рытьё',modifier:'Модификатор',reaction:'Реакция',passive:'Пассивное',
   melee:'ближний',ranged:'дальний',sight:'в пределах видимости',range:'Дальность',crit:'Критический эффект',
   effect:'Эффект', traits:'Особенности',resist:'Сопротивление',fixed:'Действие',spellbook:'Заклинание',other:'Действие',
   name:'Имя',size:'Занимает клеток',reactionCount:'Реакций',unrestrictedClimb:'без ограничений',climbUnrestricted:'без ограничений',
amount:'',piercing:'пробивает броню',secondaryFormula:'доп. бросок',actionTiming:'Когда',timing:'Когда',
rank:'Ранг',ammoPerUse:'Боеприпасы за действие',usesInitial:'Изначально использований',
   'holy-shit':'колоссальный',spell:'Заклинание',attack:'Атака', tiny:'крошечный',small:'маленький',medium:'средний',large:'большой',huge:'огромный',gargantuan:'громадный'
  } : {
   stamina:'Stamina',ad:'Defense',speed:'Speed',power:'Power',variantPower:'Variant power',slots:'Slots',
   sizeClass:'Size',strength:'Strength',agility:'Agility',mind:'Mind',walk:'walk',fly:'fly',swim:'swim',
   climb:'climb',burrow:'burrow',modifier:'Modifier',reaction:'Reaction',passive:'Passive',
   melee:'melee',ranged:'ranged',sight:'line of sight',range:'Range',crit:'Critical effect',
   name:'Name',size:'Cells occupied',reactionCount:'Reactions',unrestrictedClimb:'unrestricted climb',climbUnrestricted:'unrestricted climb',
amount:'',piercing:'piercing',secondaryFormula:'additional roll',actionTiming:'Timing',timing:'Timing',
rank:'Rank',ammoPerUse:'Ammo per use',usesInitial:'Initial uses',
   'holy-shit':'colossal',spell:'Spell',effect:'Effect',traits:'Traits',resist:'Resistance',fixed:'Action',spellbook:'Spell',other:'Action',attack:'Attack'
  };
  if(current.classic||!current.catalog?.length) localKeys.stamina=current.language==='ru'?'Здоровье':'Health';
  const display = (value, depth=0) => {
   if (typeof value==='number') return Number.isFinite(value)?String(value):'';
   if (typeof value==='string') {
    if(current.language==='ru')value=value.replace(/\bmelee (?=\d)/gi,'ближний ').replace(/\branged (?=\d)/gi,'дальний ')
      .replace(/\b2 targets\b/gi,'2 цели');
    return localKeys[value]??value;
   }
   if (value==null||depth>3) return '';
   if (Array.isArray(value)) return value.map(v=>display(v,depth+1)).filter(Boolean).join(' · ');
   if (typeof value==='boolean') return value?(current.language==='ru'?'да':'yes'):'';
   if (typeof value!=='object') return '';
   const translated=local(value);
   if (typeof translated==='string'&&translated) return translated;
   return Object.entries(value).flatMap(([k,v])=>{
    const rendered=display(v,depth+1);
    const caption=k==='text'?'':localKeys[k]??k; return rendered?[(caption?caption+' ':'')+rendered]:[];
   }).join(' · ');
  };
  const gmStats=p.stats??{};
  const fieldSource=c??{};
  const canEdit=master()&&!reference;
  const fields={
   stamina:gmStats.stamina??p.stamina??fieldSource.stamina,ad:gmStats.ad??p.ad??fieldSource.ad,
   speed:gmStats.speed??p.speed??fieldSource.speed,power:gmStats.power??p.power??fieldSource.power,
   variantPower:gmStats.variantPower??fieldSource.variantPower,slots:gmStats.slots??p.slots??fieldSource.slots,
   sizeClass:gmStats.sizeClass??fieldSource.sizeClass,
   reactionCount:typeof (p.reactions??c?.reactions)==='number'?p.reactions??c?.reactions:undefined,
   ...Object.fromEntries(['strength','agility','mind'].map(k=>[k,gmStats[k]??fieldSource.stats?.[k]]))
  };
  const detail=el('section','battle-scene-member-details');
  detail.setAttribute('aria-label',cardName(p)+' · '+x.stats);
  const description=p.description??local(p.descriptionI18n??(c&&creatureAppearance(c)))??'';
  if(current.classic&&canEdit&&p.kind==='opponent'){
   const note=el('textarea');note.value=description;note.maxLength=4000;note.rows=3;note.setAttribute('aria-label',current.language==='ru'?'Описание существа':'Creature description');
   const form=el('form','battle-scene-form');form.append(note);
   const save=button(current.language==='ru'?'Сохранить описание':'Save description',()=>{},blocked());save.type='submit';form.append(save);
   form.onsubmit=e=>{e.preventDefault();void go('battle-update-opponent',{id:p.id,changes:{description:note.value}});};detail.append(form);
   const play=el('div'),setup=el('div');
   const parameters=createClassicParameters(play,setup,async(_card,_key,fields)=>go('battle-update-opponent',{id:p.id,changes:{classicFields:fields}}));
   parameters.update(p,current.language==='ru',blocked());
   detail.append(play,setup);
  }else if(description)detail.append(el('p','battle-creature-description',description));
  const dl=el('dl','battle-scene-stats');
  const addPair=(key,node)=>{
   dl.append(el('dt','',localKeys[key]??key),el('dd'));
   dl.lastElementChild.append(node);
  };
  if(canEdit) {
   if(p.kind==='opponent'&&!p.profileId&&!p.classicPetId){
    const avatarHost=el('div','battle-npc-avatar');
    avatarHost.dataset.battleNpcAvatar='';
    const picker=mountHeroAvatarPicker(avatarHost,(_card,_key,avatarId)=>go('battle-update-opponent',{id:p.id,changes:{avatarId:avatarId==='profile'?null:avatarId}}),p.templateId||p.classicTemplateId?options.tokenUrl?.(p.token,p.templateId??p.classicTemplateId):undefined);
    picker.update(p,current.language==='ru',blocked());
    detail.append(avatarHost);
    const template=npcTemplateSelect(p.templateId);
    if(template){
     template.select.addEventListener('change',()=>{if(template.select.value)void go('battle-update-opponent',{id:p.id,changes:{templateId:template.select.value}});});
     detail.append(inputLabel(current.language==='ru'?'Боевой профиль':'Combat profile',template.wrap));
    }
   }
   if(!p.classicPetId){addPair('name',editableNumberOrName(p,'name',cardName(p),null,undefined,localKeys.name));
   addPair('size',editableNumberOrName(p,'size',p.size,[1,8],undefined,localKeys.size));}
  }
  for(const [k,value] of Object.entries(current.classic&&p.classicTemplateId?{}:fields)) {
   if(advanced&&(k==='stamina'||k==='ad'))continue;
   if(canEdit && ((['stamina','ad'].includes(k)&&(typeof value==='number'||!c)) ||
       (k==='speed'&&!c&&(value===undefined||typeof value==='number')))) {
    const maximum=typeof c?.[k]==='number'?c[k]:undefined;
    addPair(k,editableNumberOrName(p,k,value,[k==='stamina'?-1e7:0,maximum??1e7],maximum,localKeys[k]));
   } else {
    const v=display(value);
    if(v) addPair(k,document.createTextNode(v));
   }
  }
  if(dl.childElementCount) detail.append(dl);
  const entries = (actions,kind,canRun=false) => {
   if(!Array.isArray(actions)||!actions.length)return;
   const box=el('div','battle-scene-action-details');
   box.append(el('strong','',kind));
   for(const a of actions) {
    const row=el('article','battle-scene-action-detail');
    const name=local(a.name??a.title)||'';const heading=el('div','battle-scene-strip');
   if(canRun) heading.append(button(name||localKeys[a.kind]||kind,()=>{
    const request=options.activate?.(p,a,current.scene)??(p.pet||p.classicAnimal?{kind:'battle-opponent-action',details:{participantId:p.id,actionId:a.id,requestId:crypto.randomUUID()}}:undefined);
    if(request) void go(request.kind,request.details,x.actionSent);
   },blocked()));
    if(!heading.children.length&&name) heading.append(el('b','',name));
    if(canEdit&&!c&&kind===x.actions) {
     const del=button('×',()=>void go('battle-update-opponent',{id:p.id,changes:{actions:(p.actions??[]).filter(other=>other.id!==a.id)}}),blocked());
     del.setAttribute('aria-label',(current.language==='ru'?'Удалить действие: ':'Remove action: ')+name);heading.append(del);
    }
    row.append(heading);
    const range=display(a.range), effect=display(a.effect??a.text??a.description), critical=display(a.crit??a.critical);
    const m=display(a.modifier), tier2=display(a.tier2??a.tiers?.II??a.tiers?.['2']), tier3=display(a.tier3??a.tiers?.III??a.tiers?.['3']);
    const flags=[range&&localKeys.range+': '+range,m&&localKeys.modifier+': '+m,tier2&&'II: '+tier2,tier3&&'III: '+tier3].filter(Boolean).join(' · ');
    if(flags) row.append(el('small','',flags));
    if(effect) row.append(el('p','',effect));
    if(critical) row.append(el('small','',localKeys.crit+': '+critical));
    if(row.textContent) box.append(row);
   }
   if(box.childElementCount>1)detail.append(box);
  };
  entries(p.actions?.length?p.actions:c?.actions,x.actions,!advanced&&!reference&&p.position&&active()&&Boolean(options.activate));
  if(canEdit&&!c) {
   const form=el('form','battle-scene-strip battle-scene-manual-action');
   const input=el('input');input.type='text';input.required=true;input.maxLength=80;
   input.placeholder=current.language==='ru'?'Новое действие':'New action';input.setAttribute('aria-label',input.placeholder);
   const submit=button('+',()=>{},blocked());submit.type='submit';submit.setAttribute('aria-label',current.language==='ru'?'Добавить действие':'Add action');
   const effect=el('input');effect.maxLength=600;effect.placeholder=current.language==='ru'?'Описание действия (необязательно)':'Action description (optional)';effect.setAttribute('aria-label',effect.placeholder);
   form.append(input);if(current.classic)form.append(effect);form.append(submit);
   form.addEventListener('submit',e=>{e.preventDefault();if(!input.value.trim())return;
     void go('battle-update-opponent',{id:p.id,changes:{actions:[...(p.actions??[]),{id:crypto.randomUUID(),kind:'fixed',name:input.value.trim(),...(current.classic&&effect.value.trim()&&{effect:effect.value.trim()})}]}});
   });detail.append(form);
  }
  entries(p.traits??c?.traits??c?.passives,localKeys.traits);
  entries(p.reactions??c?.reactions,localKeys.reaction);
  if(detail.childElementCount)section.append(detail);
 }
 function renderParticipants() {
  const x=labels(), items=el('ul','battle-scene-portraits');
  items.setAttribute('aria-label',x.participants);
  const create=(item,name,url,extra)=>{
   const li=el('li'), control=button('',()=>{const p=item.type==='participant'?list().find(p=>p.id===item.id):undefined;if(p)selectToken(p);else choose(item);},blocked());
   control.className='secondary battle-scene-portrait';
   control.title=name;
   control.setAttribute('aria-label',name);
   control.setAttribute('aria-pressed',String(chosen?.type===item.type&&chosen?.id===item.id));
   portrait(control,name,url);li.append(control);
   if(extra)extra(li,control);
   return li;
  };
  if(master()){
   const available=(current.heroes??[]).filter(hero=>!list().some(p=>p.heroId===hero.id));
   for(const hero of available) {
    const item={type:'hero',id:hero.id};
    items.append(create(item,hero.name,options.tokenUrl?.(hero.token),(li,control)=>{
     li.dataset.battleHeroSource=hero.id;li.dataset.reserve='';
     beginDrag(control,item);
    }));
   }
  }
  for(const pet of current.scene?.petSources??[]){
   const item={type:'pet',id:pet.id};
   items.append(create(item,local(pet.nameI18n??pet.name),options.tokenUrl?.(pet.token,pet.profileId),(li,control)=>{
    li.dataset.battlePetSource=pet.id;li.dataset.reserve='';beginDrag(control,item);
   }));
  }
  for(const p of list()) {
   const item={type:'participant',id:p.id};
   items.append(create(item,cardName(p),options.tokenUrl?.(p.token,p.profileId,p.avatarId),(li,control)=>{
    li.dataset.battleParticipant=p.id;li.dataset.side=p.kind;
    if(!p.position)li.dataset.reserve='';
    if(voluntaryMove(p))beginDrag(control,item);
   }));
  }
  boardActors.hidden=!visible();
  const oldScroll=boardActors.querySelector('.battle-scene-portraits')?.scrollLeft??0;
  boardActors.replaceChildren(items);items.scrollLeft=oldScroll;
 }
 function opponentAbilityDetails(a) {
  const ru=current.language==='ru',tr=(r,e)=>ru?r:e;
  const formatted=crowOpponentRange(a.range);
  const reach=formatted?.[ru?'ru':'en']??'';
  const tiers=[['II',a.tier2],['III',a.tier3]].filter(([,tier])=>tier);
  const damage=tiers.filter(([,tier])=>Number.isFinite(tier.amount));
  const effect=local(a.effect??a.text??a.description);
  const spell=a.spellId&&crowPT3ItemNotes[a.spellId]?.[ru?'ru':'en']?.effect;
  const tierEffect=({text,piercing,secondaryFormula})=>[
    local(text),piercing&&tr('Пробивает броню','Ignores armor defense'),
    secondaryFormula&&!text&&tr('Доп. эффект: ','Secondary effect: ')+secondaryFormula
  ].filter(Boolean).join(' · ');
  const tierLines=tiers.map(([n,tier])=>n+': '+[
    Number.isFinite(tier.amount)&&tr('Урон ','Damage ')+tier.amount,tierEffect(tier)
  ].filter(Boolean).join(' · ')).filter(line=>line.length>4);
  const special=[effect,spell&&spell!==effect&&spell,...tiers.map(([n,tier])=>tierEffect(tier)&&n+': '+tierEffect(tier))].filter(Boolean).join(' · ');
  const conditional=a.conditionalDamage;
  const crit=a.crit;
  const detail=[
    reach&&tr('Дальность: ','Range: ')+reach,
    Number.isFinite(a.modifier)&&tr('Бросок: ','Roll: ')+'2d10'+(a.modifier>=0?'+':'')+a.modifier,
    ...tierLines,effect,spell&&spell!==effect&&spell,
    conditional&&Number.isFinite(conditional.staminaAtMost)&&Number.isFinite(conditional.bonus)&&
      tr('При выносливости ≤ ','At Stamina ≤ ')+conditional.staminaAtMost+tr(' · доп. урон ',' · additional damage ')+conditional.bonus,
    crit&&[tr('Крит','Critical'),Number.isFinite(crit.minimumRaw)&&tr('от ','from ')+crit.minimumRaw,
      Number.isFinite(crit.amount)&&tr('урон ','damage ')+crit.amount,local(crit.text)].filter(Boolean).join(' · '),
    Number.isFinite(a.usesInitial)&&tr('Использований изначально: ','Initial uses: ')+a.usesInitial,
    Number.isFinite(a.ammoInitial)&&tr('Боеприпасы изначально: ','Initial ammo: ')+a.ammoInitial,
    Number.isFinite(a.ammoPerUse)&&tr('Боеприпасы за действие: ','Ammo per use: ')+a.ammoPerUse,
    Number.isFinite(a.rank)&&tr('Ранг: ','Rank: ')+a.rank,
    a.timing&&({maneuver:tr('Манёвр','Maneuver'),action:tr('Действие','Action'),reaction:tr('Реакция','Reaction'),trigger:tr('Триггер','Trigger'),unspecified:tr('Без указанного времени','Unspecified')}[a.timing]??a.timing),
    a.resources&&Object.entries(a.resources).map(([key,v])=>
      ({perDay:tr('В день','Per day'),perRound:tr('В раунд','Per round'),perTurn:tr('В ход','Per turn'),perRest:tr('За отдых','Per rest')}[key]??key)+': '+v).join(' · ')
  ].filter(Boolean);
  return {reach,damage:damage.length?tr('Урон ','Damage ')+damage.map(([n,tier])=>n+' '+tier.amount).join(' / '):'',special,detail};
 }
 function showAbility(p,a,description){
  if(!master()||!visible())return;
  const ru=current.language==='ru';
  const title=el('h3','',''+cardName(p)+' · '+(local(a.name??a.title)||labels().actions));title.id='battle-ability-title';
  const close=button('×',()=>abilityDialog.close());close.setAttribute('aria-label',ru?'Закрыть':'Close');close.title=close.getAttribute('aria-label');
  const header=el('header','battle-ability-detail-head');header.append(title,close);
  abilityBody.replaceChildren(header);
  for(const line of description.detail)abilityBody.append(el('p','',line));
  if(!abilityDialog.open)abilityDialog.showModal();
 }
 function opponentAbilityCard(p,a,b,description){
  const ru=current.language==='ru',name=local(a.name??a.title)||labels().actions;
  const card=el('div','battle-ability-card');card.dataset.battleAbility=a.id;
  b.classList.add('battle-ability-run');b.setAttribute('aria-label',name);
  b.replaceChildren(el('strong','battle-ability-name',name));
  for(const [cls,value] of [['battle-ability-range',description.reach],['battle-ability-damage',description.damage],['battle-ability-summary',description.special]]){
    if(value)b.append(el('small',cls,value));
  }
  b.setAttribute('aria-description',[description.reach,description.damage,description.special].filter(Boolean).join(' · '));
  card.append(b);
  if(description.detail.length){
   const info=button('ⓘ',()=>showAbility(p,a,description),false);info.classList.add('battle-ability-info');
   info.title=(ru?'Подробнее: ':'Details: ')+name;info.setAttribute('aria-label',info.title);
   card.append(info);
  }
  return card;
 }
 function drawSelected(section,compact=false,p=selected(),resourcesOnly=false) {
  const x=labels();
  if(!p){
   if(chosen)section.append(el('small','battle-scene-hint',x.place));
   return;
  }
  const quick=el('div','battle-selected');
  quick.dataset.battleSelected=p.id;
  const heading=el('div','battle-scene-strip battle-selected-head');
  heading.append(el('strong','',cardName(p)));
  quick.append(heading);
  const health=current.language==='ru'?'Здоровье':'Health';
  const defense=current.language==='ru'?'Защита':'Defense';
  const stamina=current.language==='ru'?'Выносливость':'Stamina';
  const resources=el('div','battle-scene-strip battle-selected-resources');
  const actions=el('div','battle-scene-strip battle-selected-actions');
  const ru=current.language==='ru';
  const direct=(label,content,vital)=>{
   const row=el('span','battle-selected-field');
   if(vital){
    if(resources.childElementCount)resources.append(crowVitalArrow());
    row.dataset.battleVital=vital;
    row.append(crowVitalIcon(vital,ru),content);
    row.title=label;
   } else row.append(el('span','',label),content);
   resources.append(row);
  };
  const displayPair=(n,max)=>el('span','battle-vital-value',String(n)+' / '+max);
  const showScope=label=>{
   if(compact){heading.title=label;heading.setAttribute('aria-description',label);}
   else heading.append(el('small','battle-action-scope',label));
  };
  if(p.kind==='hero'){
   const hero=(master()||p.canMove)?options.heroQuick?.(p,current.scene):undefined;
   if(hero?.wounds){
    resources.classList.add('battle-vital-chain');
    const armor=(hero.defense??[]).filter(item=>item.max>0);
    if(armor.length===1)direct(defense,heroResource(p,'hero-defense-'+armor[0].id,armor[0].label,armor[0]),'armor');
    else if(armor.length>1){
     const total=key=>armor.reduce((sum,item)=>sum+item[key],0);
     const value=el('span','battle-scene-edit-value');
     const aggregate=button(String(total('current')),()=>{
      expandedDefenseId=expandedDefenseId===p.id?null:p.id;
      if(expandedDefenseId!==p.id)editingField=null;
      drawQuick();
     },blocked());
     aggregate.className='crow-edit-value';aggregate.setAttribute('aria-label',defense);
     aggregate.setAttribute('aria-expanded',String(expandedDefenseId===p.id));aggregate.title=defense;
     value.append(aggregate,el('small','battle-scene-max',' / '+total('max')));
     direct(defense,value,'armor');
    }
    if(hero.stamina)direct(stamina,heroResource(p,'hero-stamina',stamina,hero.stamina),'stamina');
    else direct(stamina,displayPair('—','—'),'stamina');
    direct(ru?'Раны':'Wounds',displayPair(hero.wounds.current,hero.wounds.max),'wounds');
    if(armor.length>1&&expandedDefenseId===p.id){
     const pieces=el('div','battle-defense-pieces');
     for(const item of armor){
      const piece=el('span','battle-selected-field');
      piece.append(el('span','',item.label),heroResource(p,'hero-defense-'+item.id,item.label,item));pieces.append(piece);
     }
     resources.append(pieces);
    }
   }else{
    if(hero?.stamina)direct(stamina,heroResource(p,'hero-stamina',stamina,hero.stamina));
    for(const [i,item] of (hero?.defense??[]).filter(item=>item.max>0).entries())direct(defense,heroResource(p,'hero-defense-'+(item.id??i),item.label,item));
   }
   for(const [i,item] of (hero?.vitals??[]).entries())direct(item.label,heroResource(p,'hero-vital-'+(item.id??i),item.label,item));
   const unconscious=p.conditions?.includes('Unconscious');
   const classic=Boolean(current.classic||current.scene?.classic);
   // A prohibited Crows action is absent, rather than a disabled tile that
   // occupies the live battle dock. Transient network locking still disables
   // the legitimately available controls without shifting layout.
   const availableActions=(hero?.actions??[]).filter(item=>classic||(!unconscious||item.allowUnconscious)&&!item.block);
   const castChoices=p.position&&availableActions.some(item=>item.castDecision)?el('div','battle-cast-decisions'):undefined;
   if(castChoices){castChoices.dataset.battleCastChoices='';actions.append(castChoices);}
   const baseActions=availableActions.filter(item=>item.group&&item.group!=='quick');
   if(!classic&&unconscious&&chosen?.type==='participant'&&chosen.id===p.id&&abilityDialog.open)abilityDialog.close();
   let classicActionsMenu;
   if(p.position&&baseActions.length){
    const show=button(ru?'Действия':'Actions',()=>{
     const title=el('h3','',cardName(p)+' · '+(ru?'Действия':'Actions'));title.id='battle-ability-title';
     const close=button('×',()=>abilityDialog.close());close.setAttribute('aria-label',ru?'Закрыть':'Close');
     const header=el('header','battle-ability-detail-head');header.append(title,close);abilityBody.replaceChildren(header);
     for(const [group,caption] of [['maneuver',ru?'Манёвры':'Maneuvers'],['action',ru?'Действия':'Actions'],['reaction',ru?'Реакции':'Reactions']]){
      const items=baseActions.filter(item=>item.group===group);if(!items.length)continue;
      abilityBody.append(el('h4','',caption));
      for(const item of items){
       const b=button(item.label,()=>{abilityDialog.close();void runQuick(item.run,active()?x.actionSent:x.privateResult);},Boolean(item.block)||unconscious);
       const card=el('div','battle-basic-option');card.append(b,el('small','',item.detail??''));abilityBody.append(card);
      }
     }
     if(!abilityDialog.open)abilityDialog.showModal();
    },blocked()||(!active()&&!master())||unconscious,false);
    if(classic)classicActionsMenu=show;else actions.append(show);
   }
   const quickActions=availableActions.filter(item=>!item.group||item.group==='quick');
   if(p.position)for(const item of quickActions){
    const b=button(item.label,()=>{if(active()||master())void runQuick(item.run,item.castingChoice?(ru?'Проверка заклинания выполнена.':'Casting test rolled.'):(active()?x.actionSent:x.privateResult));},blocked()||(!active()&&!master())||Boolean(item.block)||unconscious&&!item.allowUnconscious,false);
    if(item.detail)b.title=item.detail;
    if(item.block)b.title=(current.language==='ru'?{ammo:'Нет боеприпасов',depleted:'Нет использований',unconfigured:'Не настроено'}:{ammo:'Out of ammo',depleted:'No uses left',unconfigured:'Not configured'})[item.block]??item.block;
    if(!active()&&!item.block)b.title=master()?x.privateRoll:x.shareBattle;
    if(unconscious&&!item.allowUnconscious)b.title=crowConditionName('Unconscious',ru);
    if(item.castDecision&&castChoices)castChoices.append(b);else actions.append(b);
   }
   if(classicActionsMenu)actions.append(classicActionsMenu);
   if(p.position&&movable(p)&&!unconscious){
    if(p.mountedOn){
     const mount=list().find(m=>m.id===p.mountedOn);
     const b=button(ru?'Спешиться':'Dismount',()=>void go('battle-dismount',{id:p.id}),blocked());b.dataset.battleDismount='';actions.append(b);
     if(mount?.petSpeed!==undefined)b.title=(ru?'Скорость скакуна: ':'Mount speed: ')+mount.petSpeed;
    }else if(!p.mountSeats&&!p.conditions?.includes('Grabbed')){
     for(const mount of list().filter(m=>(m.pet||m.mountSeats)&&m.canMount&&(master()||m.mountSeats||m.ownerHeroId===p.heroId||list().some(r=>r.mountedOn===m.id))&&m.position&&m.size>p.size&&p.position.col<=m.position.col+m.size&&m.position.col<=p.position.col+p.size&&p.position.row<=m.position.row+m.size&&m.position.row<=p.position.row+p.size)){
      const b=button((ru?'Оседлать: ':'Mount: ')+cardName(mount),()=>void go('battle-mount',{id:p.id,mountId:mount.id}),blocked());b.dataset.battleMount=mount.id;actions.append(b);
     }
    }
   }
   if(!active()&&actions.childElementCount)showScope(master()?x.privateRoll:x.shareBattle);
  } else if(master()||(p.pet||p.classicAnimal)&&p.canMove){
   const c=profile(p), cap=c?.stamina, armor=c?.ad, value=p.stats?.stamina??cap, remaining=p.stats?.ad??armor;
   if(c)resources.classList.add('battle-vital-chain');
   if((armor??0)>0||(remaining??0)>0)direct(defense,editableNumberOrName(p,'ad',remaining,[0,armor??1e7],armor,defense),c?'armor':undefined);
   if(!p.classicTemplateId&&!p.classicAnimal&&(value!==undefined||!c))direct(c?stamina:health,editableNumberOrName(p,'stamina',value,[-1e7,cap??1e7],cap,c?stamina:health),c?'stamina':undefined);
   if(current.classic||current.scene?.classic)for(const field of p.classicFields??[])if(field.kind==='maximum'){
    direct(field.name,master()?editableNumberOrName(p,'classic-field:'+field.id,field.current,[-1e7,1e7],field.maximum,field.name):displayPair(field.current,field.maximum));
   }
   const crowsActionsAvailable=Boolean(current.classic||current.scene?.classic)||!p.conditions?.includes('Unconscious')&&(!p.pet||value!==0&&(master()||p.canCommand));
   if(p.position&&crowsActionsAvailable&&(options.activate||p.pet||p.classicAnimal))for(const a of p.actions?.length?p.actions:c?.actions??[]){
    const b=button(local(a.name??a.title)||x.actions,()=>{
     const request=options.activate?.(p,a,current.scene)??(p.pet||p.classicAnimal?{kind:'battle-opponent-action',details:{participantId:p.id,actionId:a.id,requestId:crypto.randomUUID()}}:undefined);
     if(request)void go(request.kind,request.details,active()?x.actionSent:x.privateResult);
    },blocked()||p.conditions?.includes('Unconscious')||p.pet&&(value===0||!master()&&!p.canCommand),false);
    if(p.conditions?.includes('Unconscious'))b.title=crowConditionName('Unconscious',ru);
    const description=opponentAbilityDetails(a);
    if(c&&description.detail.length){
      actions.classList.add('battle-ability-grid');
      actions.append(opponentAbilityCard(p,a,b,description));
    }else actions.append(b);
   }
   // Existing authored attacks remain first in the narrow portrait dock.
   // Universal maneuvers complement them, rather than hiding them off-screen.
   if(p.position&&(current.classic||current.scene?.classic)){
    const run=a=>void go('battle-opponent-action',{participantId:p.id,actionId:'classic-basic:'+a.id,requestId:crypto.randomUUID()},active()?x.actionSent:x.privateResult);
    const unarmed=classicBasicActions.find(a=>a.id==='unarmed');
    actions.append(button(local(unarmed.name),()=>run(unarmed),blocked()||(!active()&&!master()),false));
    const show=button(ru?'Действия':'Actions',()=>{
     const title=el('h3','',cardName(p)+' · '+(ru?'Действия':'Actions'));title.id='battle-ability-title';
     const close=button('×',()=>abilityDialog.close());close.setAttribute('aria-label',ru?'Закрыть':'Close');
     const header=el('header','battle-ability-detail-head');header.append(title,close);abilityBody.replaceChildren(header);
     for(const [group,caption] of [['maneuver',ru?'Манёвры':'Maneuvers'],['action',ru?'Действия':'Actions']]){
      abilityBody.append(el('h4','',caption));
      for(const a of classicBasicActions.filter(a=>a.group===group)){
       const card=el('div','battle-basic-option');card.append(button(local(a.name),()=>{abilityDialog.close();run(a);},blocked()));abilityBody.append(card);
      }
     }
     if(!abilityDialog.open)abilityDialog.showModal();
    },blocked()||(!active()&&!master()),false);
    actions.append(show);
   }
   if(p.pet&&p.position&&movable(p)&&value!==0&&p.canCommand){
    for(const [id,label,detail] of [['pet-command',ru?'Команда':'Command',ru?'Манёвр владельца: один манёвр и действие питомца или два манёвра.':'Owner maneuver: one pet maneuver and action, or two maneuvers.'],['pet-command-test',ru?'Опасная команда':'Dangerous command',ru?'Проверка Разума владельца, по решению мастера.':'Owner Mind test, at GM discretion.']]){
     const b=button(label,()=>void go('battle-opponent-action',{participantId:p.id,actionId:id,requestId:crypto.randomUUID()},active()?x.actionSent:x.privateResult),blocked()||value===0||!p.canCommand);b.title=detail;actions.prepend(b);
    }
   }
   if(p.pet&&p.petSpeed!==undefined)direct(ru?'Скорость':'Speed',el('span','battle-vital-value',String(p.petSpeed)));
   if(!active()&&actions.childElementCount)showScope(x.privateRoll);
  }
  if(resourcesOnly)heading.hidden=true;
  if(!resourcesOnly&&actions.childElementCount)quick.append(actions);
  if(resources.childElementCount)quick.append(resources);
  if(resourcesOnly&&!resources.childElementCount)return;
  if(!compact&&master()&&p.kind==='opponent')drawAdvanced(quick,p);
  if(!p.position&&movable(p))quick.append(el('small','battle-scene-hint',x.place));
  section.append(quick);
 }
 function drawAdvanced(host,p){
  const details=el('details','battle-scene-settings');
  details.dataset.battleAdvancedParticipant=p.id;details.open=actorMore;
  details.addEventListener('toggle',()=>{if(details.isConnected)actorMore=details.open;});
  details.append(el('summary','',labels().more));renderParticipantDetails(details,p,false,true);host.append(details);
 }
 function heroResource(p,key,label,item){
  const currentValue=item.current, wrap=el('span','battle-scene-edit-value');
  const max=el('small','battle-scene-max',' / '+item.max);
  if(editingField?.id!==p.id||editingField?.key!==key){
   const b=button(String(currentValue),()=>{
    if(selected()?.id!==p.id){chosen={type:'participant',id:p.id};hoveredId=null;}
    editingField={id:p.id,key,base:currentValue,draft:String(currentValue)};
    draw();focusEditor(key);
   },blocked());b.className='crow-edit-value';b.dataset.battleEditValue=key;b.setAttribute('aria-label',label);
   wrap.append(b,max);return wrap;
  }
  const form=el('form','battle-scene-inline-form');
  const input=numberInput(editingField.draft,0,item.max);
  if(key.startsWith('hero-vital-')){input.step='any';input.removeAttribute('min');input.removeAttribute('max');}
  input.dataset.battleEditValue=key;input.setAttribute('aria-label',label);
  input.addEventListener('input',()=>{editingField.draft=input.value;});
  const save=button('✓',()=>{},blocked());save.type='submit';save.setAttribute('aria-label',labels().save);
  const cancel=button('×',()=>{editingField=null;draw();},blocked());cancel.setAttribute('aria-label',labels().cancelEdit);
  form.append(input,max,save,cancel);
  form.addEventListener('submit',async e=>{
   e.preventDefault();if(blocked()||editingField?.base!==item.current)return;
   const next=Number(input.value);
   if(next===item.current||await runQuick(()=>item.save(next))){editingField=null;draw();}
  });
  form.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();editingField=null;draw();}});
  return form;
 }
 async function runQuick(run,okStatus=''){
  if(blocked())return false;
  busy=true;status='';error=false;updateStatus();
  try{
   if(await run()!==true)throw new Error('request');
   status=okStatus;return true;
  }catch{error=true;status=labels().failed;return false;}
  finally{busy=false;if(!disposed)draw();}
 }
 function drawCompendium() {
  if (!compendium) return;
  const visibleHere=master()&&current.enabled&&Boolean(current.catalog?.length);
  compendium.hidden=!visibleHere;
  const key=visibleHere?JSON.stringify([current.language,visible(),current.scope]):'';
  if(key===lastCompendiumKey) {
   const pending=chosen?.type==='catalog'?chosen.id:undefined;
   for(const node of compendium.querySelectorAll('[data-battle-catalog-pick]'))node.setAttribute('aria-pressed',String(node.dataset.battleCatalogPick===pending));
   const hint=compendium.querySelector('[data-battle-catalog-hint]');
   if(hint)hint.textContent=pending?labels().place:labels().catalogPlace;
   return;
  }
  lastCompendiumKey=key;
  const open=compendium.querySelector('details')?.open??false;
  compendium.replaceChildren();
  if(!visibleHere) return;
  const details=el('details','vtt-reference-panel'); details.open=open;
  details.append(el('summary','',labels().bestiary));
  renderSources(details,true);compendium.append(details);
 }
 function useScene(entry) {
  if(blocked())return;
  requestedScene=entry.id;
  if(current.scene?.id===entry.id){setPage('battle');options.openBattle?.();return;}
  void go('battle-load',{id:entry.id,hex:entry.hex}).then(ok=>{
   if(!ok){requestedScene=null;return;}
   if(current.scene?.id===entry.id)setPage('battle');
   options.openBattle?.();
  });
 }
 function drawSceneIndex(section,inWorld=false) {
  const x=labels(), here=current.inspector?.hex;
  if(!here)return;
  const listForHex=(current.inspector.index??[]).filter(entry=>sameHex(entry.hex,here));
  const rows=el('ul','battle-scene-participants battle-scene-saved-list');
  rows.setAttribute('aria-label',x.savedScenes);
  const renameForm=entry=>{
   const form=el('form','battle-scene-inline-form');
   const name=el('input');name.required=true;name.maxLength=80;
   name.value=renameScene?.draft??entry.name;name.setAttribute('aria-label',x.sceneName);
   name.addEventListener('input',()=>{renameScene.draft=name.value;});
   const save=button(x.save,()=>{},blocked());save.type='submit';
   form.append(name,save,button(x.cancelEdit,()=>{renameScene=null;draw();}));
   form.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();renameScene=null;draw();}});
   form.addEventListener('submit',async e=>{
    e.preventDefault();const value=name.value.trim();if(!value||blocked())return;
    if(await go('battle-rename',{sceneId:entry.id,revision:entry.revision,name:value})) {renameScene=null;draw();}
   });
   return form;
  };
  for(const entry of listForHex) {
   const row=el('li','battle-scene-member');row.dataset.savedBattleId=entry.id;
   if(renameScene?.id===entry.id)row.append(renameForm(entry));
   else {
    const play=button(entry.name||x.battle,()=>useScene(entry),blocked(),false);
    play.classList.add('battle-scene-source');play.dataset.battleOpenScene='';
    if(entry.status==='active')play.append(el('small','',x.sharedBattle));
    const rename=button('✎',()=>{renameScene={id:entry.id,draft:entry.name};draw();(inWorld?options.indexHost:panel)?.querySelector('[data-saved-battle-id] input')?.focus();},blocked());
    const remove=button('×',()=>{if(window.confirm(x.deleteSceneConfirm+' '+(entry.name||x.battle)+'?'))
      void go('battle-delete',{sceneId:entry.id,revision:entry.revision});},blocked());
    rename.title=x.rename;rename.setAttribute('aria-label',x.rename);remove.title=x.deleteScene;remove.setAttribute('aria-label',x.deleteScene);
    row.append(play,rename,remove);
   }
   rows.append(row);
  }
  section.append(el('strong','',x.savedScenes));
  if(listForHex.length)section.append(rows);
  else section.append(el('p','battle-scene-hint',x.noSavedScenes));
  const add=button(x.newScene,()=>{
   startNewAt(here);
  },blocked(),false);
  add.dataset.battleNewScene='';section.append(add);
 }
 function startNewAt(hex){
  if(!master()||blocked()||!hex)return;
  const x=labels(),entries=(current.inspector?.index??[]).filter(entry=>entry.hex?.q===hex.q&&entry.hex?.r===hex.r);
  let n=1;while(entries.some(entry=>norm(entry.name)===norm(x.battle+' '+n)))n++;
  newSceneName=x.battle+' '+n;creationHex={...hex};setPage('setup');options.openBattle?.();
 }
 function drawWorldIndex(){
  if(!options.indexHost)return;
  options.indexHost.replaceChildren();
  if(!current?.enabled||!isScoped()||!current.inspector.hex)return;
  const section=el('section','battle-scene-section');
  drawSceneIndex(section,true);options.indexHost.append(section);
 }
 function hexLink(hex){
  if(!hex||!options.openWorld)return;
  const ru=current.language==='ru';
  const link=button((ru?'Гекс ':'Hex ')+hex.q+'/'+hex.r,()=>options.openWorld(hex),false);
  link.className='battle-hex-link';link.dataset.battleHexLink=hex.q+','+hex.r;
  link.title=ru?'Открыть гекс на карте мира':'Open hex on the world map';
  return link;
 }
 function deferHoverClose(){
  clearTimeout(hoverTimer);
  hoverTimer=setTimeout(()=>{if(!selected()){hoveredId=null;drawQuick();}},220);
 }
 fieldQuick.addEventListener('pointerenter',()=>clearTimeout(hoverTimer));
 fieldQuick.addEventListener('pointerleave',()=>{if(hoveredId)deferHoverClose();});
 fieldQuick.addEventListener('focusin',()=>clearTimeout(hoverTimer));
 function positionQuick(){
  fieldQuick.querySelector('[data-battle-vitals-collapsed]')?.remove();
  if(fieldQuick.hidden||!fieldQuick.hasAttribute('data-token-local'))return;
  const target=fieldQuick.querySelector('[data-battle-selected]'),id=target?.dataset.battleSelected;
  const token=Array.from(tokens.children).find(node=>node.dataset.battleToken===id);
  if(!token){fieldQuick.style.visibility='hidden';return;}
  const b=board.getBoundingClientRect(),c=canvas.getBoundingClientRect(),t=token.getBoundingClientRect();
  const shown=t.right>c.left&&t.left<c.right&&t.bottom>c.top&&t.top<c.bottom;
  const notice=board.querySelector('[data-battle-chat-toast]');
  const noticeRect=notice?.getBoundingClientRect();
  const top=noticeRect?.height?Math.max(c.top,Math.min(c.bottom-44,noticeRect.bottom+4)):c.top;
  const head=target.querySelector('.battle-selected-head'),resources=target.querySelector('.battle-selected-resources'),actions=target.querySelector('.battle-selected-actions');
  const gap=3,x=(t.left+t.right)/2;
  const rail=boardActors.getBoundingClientRect();
  let dockTop=c.bottom;
  if(actions){
   // Share the actual portrait row; keep the left-hand avatars scrollable.
   // Selection never reduces the available map or obscures any map cells.
   const maxDock=Math.min(560,Math.max(0,actions.querySelector('[data-battle-cast-choices]')?rail.width-54:rail.width*.61));
   actions.style.maxWidth=maxDock+'px';actions.style.setProperty('--battle-dock-width',maxDock+'px');
   actions.style.width='max-content';
   actions.style.maxHeight='44px';
   const w=Math.min(maxDock,actions.offsetWidth),h=actions.offsetHeight;
   boardActors.style.paddingRight=(w+6)+'px';
   actions.style.left=rail.right-w-b.left+'px';
   actions.style.top=rail.top+(rail.height-h)/2-b.top+'px';
   const selectedPortrait=boardActors.querySelector('.battle-scene-portrait[aria-pressed=true]');
   const portraitList=boardActors.querySelector('.battle-scene-portraits');
   if(selectedPortrait&&portraitList){const r=selectedPortrait.getBoundingClientRect(),l=portraitList.getBoundingClientRect();if(r.right>l.right)portraitList.scrollLeft+=r.right-l.right;else if(r.left<l.left)portraitList.scrollLeft-=l.left-r.left;}
  }else boardActors.style.paddingRight='';
  // Keep the selected name and private-action scope in the accessible DOM;
  // a highlighted portrait identifies the actor, so no duplicate floating label.
  if(head&&!head.hidden){head.classList.toggle('battle-sr-only',!head.querySelector('[data-battle-status]'));if(!head.classList.contains('battle-sr-only')){head.style.left=c.left+4-b.left+'px';head.style.top=Math.max(top,dockTop-head.offsetHeight-gap)-b.top+'px';dockTop-=head.offsetHeight+gap;}}
  if(!resources)return;
  resources.style.visibility=shown?'':'hidden';if(!shown)return;
  if(crowdedExpandedId!==id)crowdedExpandedId=null;
  // Normal resources scale with the token footprint. An explicitly opened
  // editor stays at a readable/tappable size, including per-piece armor.
  const editing=resources.querySelector('input,.battle-defense-pieces');
  resources.style.maxWidth=Math.max(0,c.width-8)+'px';
  const baseScale=editing?1:Math.max(.60,Math.min(1.75,t.width/48));
  const scale=Math.min(baseScale,(c.width-8)/Math.max(1,resources.offsetWidth));
  resources.style.transform='scale('+scale+')';
  resources.dataset.battleHudScale=String(scale);
  const w=resources.offsetWidth*scale,h=resources.offsetHeight*scale;
  const maxY=Math.max(top,Math.min(c.bottom,dockTop-gap)-h);
  const above=t.top-h-gap,below=t.bottom+gap;
  const clampLeft=v=>Math.max(c.left+4,Math.min(v,c.right-w-4));
  const clampTop=v=>Math.max(top,Math.min(v,maxY));
  const neighbors=Array.from(tokens.children).filter(node=>node!==token).map(node=>node.getBoundingClientRect());
  const overlaps=(left,y,r)=>left<r.right&&left+w>r.left&&y<r.bottom&&y+h>r.top;
  const placements=[[clampLeft(x-w/2),above],[clampLeft(x-w/2),below],[t.right+gap,clampTop(t.top+(t.height-h)/2)],[t.left-w-gap,clampTop(t.top+(t.height-h)/2)]];
  const free=placements.find(([left,y])=>left>=c.left&&left+w<=c.right&&y>=top&&y<=maxY&&!neighbors.some(r=>overlaps(left,y,r))&&!overlaps(left,y,t));
  // On a crowded field keep the editable plate available; placement uses
  // free above/below/side positions before falling back to the original.
  const [left,y]=free??[clampLeft(x-w/2),clampTop(above)];
  if(!free){
   const ru=current.language==='ru',label=ru?'Показатели здоровья':'Vitals';
   const mini=button('',e=>{e.stopPropagation();crowdedExpandedId=crowdedExpandedId===id?null:id;positionQuick();});
   mini.dataset.battleVitalsCollapsed='';mini.title=label;mini.setAttribute('aria-label',label);
   mini.setAttribute('aria-expanded',String(crowdedExpandedId===id));
   mini.append(crowVitalIcon('stamina',ru));
   mini.style.left=(t.right-b.left-Math.min(24,t.width*.45))+'px';mini.style.top=(t.top-b.top)+'px';
   mini.style.width=mini.style.height=Math.min(24,t.width*.45)+'px';
   fieldQuick.append(mini);
   if(!editing&&crowdedExpandedId!==id){resources.style.visibility='hidden';return;}
  }
  resources.style.left=left-b.left+'px';
  resources.style.top=y-b.top+'px';
 }
 board.addEventListener('battle-toast-layout',positionQuick);
 function drawQuick(){
  const previousActions=fieldQuick.querySelector('.battle-selected-actions');
  const previousCast=!!previousActions?.querySelector('[data-battle-cast-choices]');
  if(previousActions){abilityScrollId=previousActions.closest('[data-battle-selected]')?.dataset.battleSelected;abilityScrollTop=previousActions.scrollLeft;}
  fieldQuick.replaceChildren();fieldQuick.hidden=true;fieldQuick.style.visibility='';boardActors.style.paddingRight='';
  if(!visible()||tool!=='select')return;
  const p=selected()??(!chosen?list().find(p=>p.id===hoveredId):undefined);
  const local=Boolean(p?.position);
  fieldQuick.toggleAttribute('data-token-local',local);
  if(local){drawSelected(fieldQuick,true,p,!selected());}
  else if(fieldOnly()){drawSelected(fieldQuick,true);}
  if(error&&status&&fieldOnly()&&!local){const n=el('p','battle-scene-status',status);n.dataset.battleStatus='';n.dataset.error='';n.setAttribute('role','status');fieldQuick.append(n);}
  if(error&&status&&local){const head=fieldQuick.querySelector('.battle-selected-head');if(head&&!head.hidden){const msg=el('small','battle-scene-status',status);msg.dataset.battleStatus='';msg.dataset.error='';msg.setAttribute('role','status');head.append(msg);}}
  fieldQuick.hidden=!fieldQuick.childElementCount;
  positionQuick();
  const nextActions=fieldQuick.querySelector('.battle-selected-actions');
  if(nextActions&&p?.id===abilityScrollId)nextActions.scrollLeft=nextActions.querySelector('[data-battle-cast-choices]')&&!previousCast?0:abilityScrollTop;
 }
 function drawConditionPicker(){
  const p=tool==='select'?selected():undefined,ru=current.language==='ru';
  if(!p?.position||!Array.isArray(p.conditions??p.classicConditions)||!movable(p)||!visible()){
   if(conditionDialog.open)conditionDialog.close();return;
  }
  conditionBody.replaceChildren();
  const top=el('header','battle-condition-heading');
  top.append(el('strong','',cardName(p)+' · '+(ru?'Состояния':'Conditions')));
  const close=button('×',()=>conditionDialog.close());close.setAttribute('aria-label',ru?'Закрыть':'Close');top.append(close);conditionBody.append(top);
  if(Array.isArray(p.classicConditions)){
   for(const [id] of crowConditions){
    const c=p.classicConditions.find(c=>c.preset&&c.icon===id);
    const label=crowConditionName(id,ru);
    const item=button('',()=>void go('battle-classic-condition',{id:p.id,conditionId:c?.id??crypto.randomUUID(),enabled:!c,...(!c&&{preset:true,icon:id,label})}),blocked());
    item.dataset.battleToggleCondition=id;item.setAttribute('aria-pressed',String(!!c));item.append(crowConditionIcon(id,ru),el('span','',label));conditionBody.append(item);
   }
   for(const c of p.classicConditions.filter(c=>!c.preset)){
    const remove=button('',()=>void go('battle-classic-condition',{id:p.id,conditionId:c.id,enabled:false}),blocked());
    remove.dataset.battleToggleCondition=c.id;remove.setAttribute('aria-pressed','true');remove.append(crowConditionIcon(c.icon,ru),el('span','',c.label+' ×'));conditionBody.append(remove);
   }
  }else for(const [id] of crowConditions){
   const enabled=p.conditions.includes(id);
   const item=button('',()=>void go('battle-condition',{id:p.id,condition:id,enabled:!enabled,requestId:crypto.randomUUID()}),blocked());
   item.dataset.battleToggleCondition=id;item.setAttribute('aria-pressed',String(enabled));
   item.append(crowConditionIcon(id,ru),el('span','',crowConditionName(id,ru)));conditionBody.append(item);
  }
  conditionDialog.setAttribute('aria-label',ru?'Состояния':'Conditions');
 }
 function drawFieldControls() {
  fieldTools.replaceChildren();fieldQuick.hidden=true;
  if(!visible()){if(conditionDialog.open)conditionDialog.close();return;}
  const x=labels(),only=fieldOnly();
  prevFieldOnly=only;
  const top=el('div','battle-field-toolbar');
  // The world widget is hidden with the world map, but the same chat dice
  // tray remains available from the tactical field. vttChat owns the roll,
  // audience, and dialog; this button only opens that tray.
  const dice=el('button','vtt-dice-widget battle-field-dice');dice.type='button';
  dice.dataset.battleDiceWidget='';dice.setAttribute('aria-controls','vtt-dice-widget-panel');
  dice.setAttribute('aria-expanded',String(root?.querySelector('[data-vtt-dice-popover]')?.hidden===false));
  dice.setAttribute('aria-label',current.language==='ru'?'Открыть кубики':'Open dice');
  const dieIcon=el('img');dieIcon.src='/workspace/dice.svg';dieIcon.alt='';dice.append(dieIcon);
  const diceCaption=el('small');diceCaption.dataset.diceWidgetCaption='';diceCaption.textContent=current.language==='ru'?'Кубики':'Dice';dice.append(diceCaption);
  top.append(dice);
  // Annotation tools remain independent from the side panel, including for a private GM scene.
  drawAnnotationControls(top);
  if(master()&&isScoped()){
   const shareLabel=active()?x.hideBattle:x.shareBattle;
   const share=button('',()=>void go(active()?'battle-pause':'battle-open'),blocked());
   const icon=svgEl('svg'),eye=svgEl('path'),pupil=svgEl('circle');
   icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('width','24');icon.setAttribute('height','24');
   icon.setAttribute('aria-hidden','true');icon.setAttribute('focusable','false');
   for(const node of [eye,pupil]){
    node.setAttribute('stroke','currentColor');node.setAttribute('stroke-width','2');node.setAttribute('fill','none');
    node.setAttribute('stroke-linecap','round');node.setAttribute('stroke-linejoin','round');
   }
   eye.setAttribute('d','M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z');
   pupil.setAttribute('cx','12');pupil.setAttribute('cy','12');pupil.setAttribute('r','3');
   icon.append(eye,pupil);
   if(!active()){
    const slash=svgEl('path');slash.setAttribute('d','M3 3l18 18');slash.setAttribute('stroke','currentColor');slash.setAttribute('stroke-width','2.5');slash.setAttribute('stroke-linecap','round');icon.append(slash);
   }
   share.append(icon,el('span','',active()?x.sharedBattle:x.shareBattle));
   share.title=shareLabel;share.setAttribute('aria-label',shareLabel);share.setAttribute('aria-pressed',String(active()));
   share.dataset.battleShare='';top.append(share);
  }
  if(current.scene?.conditionsEnabled){
   const p=tool==='select'?selected():undefined,enabled=p?.position&&Array.isArray(p.conditions??p.classicConditions)&&movable(p);
   const b=button('',()=>{drawConditionPicker();if(!conditionDialog.open)conditionDialog.showModal();},blocked()||!enabled);
   b.dataset.battleConditionPicker='';b.title=current.language==='ru'?'Состояния':'Conditions';b.setAttribute('aria-label',b.title);
   const icon=svgEl('svg'),path=svgEl('path');
   icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('width','24');icon.setAttribute('height','24');icon.setAttribute('aria-hidden','true');
   for(const [key,value] of Object.entries({d:'M3 5h18v14H3zM7 12h3M8.5 10.5v3M14 12h3',fill:'none',stroke:'currentColor','stroke-width':'2','stroke-linecap':'round','stroke-linejoin':'round'}))path.setAttribute(key,value);
   icon.append(path);b.append(icon);top.append(b);
  }
  if(master()){
   const p=tool==='select'?selected():undefined;
   const remove=button('',async()=>{if(p&&await go('battle-remove',{id:p.id})){chosen=null;draw();}},blocked()||!p);
   remove.classList.add('crow-roster-icon-trash','battle-field-remove');
   remove.dataset.battleRemoveSelected='';remove.title=p?x.remove+': '+cardName(p):x.remove;
   remove.setAttribute('aria-label',remove.title);
   // Reserve one tool slot so selecting a token cannot reflow the board.
   remove.toggleAttribute('data-empty',!p);top.append(remove);
  }
  if(only&&master()){
   if(current.catalog?.length){
    const b=button(x.bestiaryShort,()=>{fieldSource=fieldSource==='opponents'?'':'opponents';tool='select';chosen=null;editingField=null;clearDraft();draw();},blocked());
    b.setAttribute('aria-label',x.bestiary);b.setAttribute('aria-expanded',String(fieldSource==='opponents'));b.dataset.battleFieldCatalog='';top.append(b);
   }
   const b=button(x.customShort,()=>{fieldSource=fieldSource==='blank'?'':'blank';tool='select';chosen=null;editingField=null;clearDraft();draw();},blocked());
   b.setAttribute('aria-label',x.blank);b.setAttribute('aria-expanded',String(fieldSource==='blank'));b.dataset.battleFieldNPC='';top.append(b);
  }
  fieldTools.append(top);
  if(only&&master()&&fieldSource){
   const picker=el('div','battle-field-picker');
   renderSources(picker,false,[],true,true);fieldTools.append(picker);
  }
  drawQuick();if(conditionDialog.open)drawConditionPicker();
 }
 function draw() {
  if(paintingBlocked()){deferredPaint=true;return;}
  drawCompendium();drawWorldIndex();
  if (!allowedMarks()) {tool='select';clearDraft();}
  else if(chosenMark&&!selectedMark())chosenMark=null;
  drawTextEditor();
  if (!current?.enabled) {panel.hidden=true;boardActors.hidden=true;worldHidden(false);return;}
  renderParticipants();
  panel.hidden = false;
  const focused=document.activeElement;
  const focusHost=[panel,fieldTools,fieldQuick].find(host=>host.contains(focused));
  // Creation/replace drafts retain their values above. Preserve the active
  // field as well: a room revision (e.g. player registration) can redraw the
  // setup form between selecting text and typing the requested battle name.
  const focusSelector=focusHost&&focused.hasAttribute('data-battle-edit-value')?'[data-battle-edit-value="'+focused.dataset.battleEditValue+'"]':
   focusHost&&focused.hasAttribute('data-battle-setup-field')?'[data-battle-setup-field="'+focused.dataset.battleSetupField+'"]':null;
  const selection=focusSelector&&typeof focused.selectionStart==='number'?[focused.selectionStart,focused.selectionEnd]:null;
  const setupFocus=focusSelector&&focused.hasAttribute('data-battle-setup-field');
  const setupIdentity=setupFocus?setupFormIdentity.get(focused.form):undefined;
  const restoreFocus=()=>{
   if(!focusSelector)return;
   const next=focusHost.querySelector(focusSelector);
   if(!next||(setupFocus&&(setupIdentity===undefined||setupFormIdentity.get(next.form)!==setupIdentity||!next.getClientRects().length)))return;
   next.focus({preventScroll:true});
   if(selection)try{next.setSelectionRange(...selection);}catch{}
  };
  drawFieldControls();
  if (panel.hidden) {restoreFocus();return;}
  const x=labels();
  if(!master()&&!active()){panel.replaceChildren(el('p','battle-scene-hint',current.language==='ru'?'Нет открытого боя.':'No shared battle.'));return;}
  stage.setAttribute('aria-label',x.board+' · '+x.keyboard);
  const content=el('section','vtt-panel-section battle-scene-section');
  const header=el('div','battle-scene-strip battle-scene-heading');
  if (isScoped()&&page==='regional') {
   const currentScene=current.scene;
   if(currentScene){
    const resume=button((current.language==='ru'?'К текущему бою: ':'Current battle: ')+(currentScene.name||x.battle),()=>setPage('battle'),blocked(),false);
    resume.dataset.battleCurrentScene='';content.append(resume);
   }
   const link=hexLink(current.inspector?.hex);if(link)content.append(link);
   if(current.inspector?.hex)drawSceneIndex(content);
   else content.append(el('p','battle-scene-hint',current.language==='ru'?'Выберите гекс на карте мира.':'Select a hex on the world map.'));

  } else if (isScoped()&&page==='setup') {
   header.append(button(x.sceneList,()=>{creationHex=undefined;setPage('regional');},blocked()));
   const link=hexLink(creationHex??current.inspector?.hex);if(link)header.append(link);
  } else if (page==='regional') {
   const launch=button(current.scene ? (active()?x.battle:x.resume):x.battle,async()=>{
    if (master() && current.scene && !active()) {
     if (await go('battle-open')) setPage('battle');
    } else setPage(current.scene?'battle':'setup');
   },blocked(),false);
   launch.dataset.battleEntry='';
   header.append(launch);
  } else {
   const title=el('strong','',current.scene?.name||x.battle);title.title=title.textContent;
   const back=button('‹',async()=>{
    if (master() && active()) {
     if (!await go('battle-pause')) return;
    }
    setPage('regional');
   },blocked());
   back.classList.add('battle-icon');back.title=isScoped()?x.sceneList:x.regional;back.setAttribute('aria-label',back.title);
   header.append(title,back);
   const link=hexLink(current.scene?.hex);if(link)header.append(link);
   if(visible()&&master()&&current.catalog?.length&&options.openCompendium){
    const b=button(x.bestiaryShort,()=>{const details=compendium?.querySelector('details.vtt-reference-panel');if(details)details.open=true;options.openCompendium();});
    b.title=x.bestiary;b.setAttribute('aria-label',x.bestiary);b.classList.add('battle-labeled-action');header.append(b);
   }
   if(visible()&&master()){
    const add=button(x.customShort,()=>{source=source==='blank'?'':'blank';draw();},blocked());
    add.title=x.blank;add.setAttribute('aria-label',x.blank);add.setAttribute('aria-expanded',String(source==='blank'));
    add.classList.add('battle-labeled-action');header.append(add);
   }
  }
  if(header.childElementCount)content.append(header);
  if (page==='setup' && master()) upload(content,false);
  if (visible()) {
   if(master()&&source==='blank')renderSources(content,false,['blank'],true);
   if(!fieldOnly()){
    if(!selected()?.position)drawSelected(content);
    else if(master()&&selected()?.kind==='opponent'&&!selected()?.pet)drawAdvanced(content,selected());
   }
   const settings=el('details','battle-scene-settings battle-scene-advanced');
   settings.open=settingsOpen;settings.addEventListener('toggle',()=>{if(settings.isConnected)settingsOpen=settings.open;});
   settings.append(el('summary','',x.moreTools));
   if (master()) {
    gridAdjust(settings);
    const replace=el('section','battle-scene-setting-group');replace.dataset.battleMapReplace='';
    replace.append(el('strong','',x.replace));upload(replace,true);settings.append(replace);
   }
   if(settings.childElementCount>1)content.append(settings);
  }
  const statusNode=el('p','battle-scene-status',status);statusNode.setAttribute('role','status');
  statusNode.dataset.battleStatus='';statusNode.toggleAttribute('data-error',error);content.append(statusNode);
  panel.replaceChildren(content);
  restoreFocus();
  drawTokens();drawMarks();positionQuick();
 }
 return {
  // An explicit GM link can open a paused scene without sharing it. This
  // differs from simply entering the battle tab, which may show its index.
  openCurrent(){if(master()&&current?.scene)setPage('battle');},
  startNewAt,
  update(input) {
   const prev=current;
   current=input;
   const scopeChanged=prev?.scope!==current.scope;
   const enteredWorkspace=current.workspaceOpen===true&&prev?.workspaceOpen!==true;
   // Inspecting a different world hex only updates the index. It must not
   // switch the active fight, discard its camera, edit, or token selection.
   if (prev?.scene?.id!==current.scene?.id || scopeChanged) {
    if(abilityDialog.open)abilityDialog.close();if(conditionDialog.open)conditionDialog.close();
    const enter=!isScoped()?active():Boolean(current.scene)&&
      (current.scene?.id===requestedScene||sceneUpload||current.workspaceOpen===true);
    if(enter){sceneUpload=false;requestedScene=null;creationHex=undefined;}
    dragInProgress=false;nativeDrag=null;clearDragGhost();pinch=null;pan=null;touchDrag=null;cursor=null;deferredPaint=false;delete canvas.dataset.panning;delete stage.dataset.battleTouchDrag;delete board.dataset.battleDragging;
    hoveredId=null;clearTimeout(hoverTimer);editingField=null;actorMore=false;settingsOpen=false;zoom=1;renameScene=null;page=enter?'battle':'regional';chosen=null;source='';fieldSource='';status='';error=false;tool='select';clearDraft();
   } else if (!master() && prev?.scene?.status!==current.scene?.status) page=active()?'battle':'regional';
   else if(enteredWorkspace&&page==='regional'&&current.scene&&active())page='battle';
   if (!current.scene && page==='battle') page='regional';
   const nextView = JSON.stringify([current.enabled,current.master,current.language,current.scope,current.heroRevision,current.canCreateBlank,current.workspaceOpen,current.inspector,current.scene,current.heroes,current.catalog?.length]);
   if (nextView===lastView) return;
   lastView=nextView; syncBoard(); draw();
  },
  dispose() {
   disposed=true;loadedImages.clear();loadedImageBytes=0;if(abilityDialog.open)abilityDialog.close();clearTimeout(hoverTimer);window.visualViewport?.removeEventListener('resize',positionTextEditor);observer.disconnect();toolbarObserver.disconnect();panelObserver.disconnect();board.removeEventListener('battle-toast-layout',positionQuick);imageRequest?.abort();
   if (assetUrl) URL.revokeObjectURL(assetUrl);
   clearDragGhost();trails.replaceChildren();worldHidden(false);board.replaceChildren();panel.replaceChildren();compendium?.replaceChildren();options.indexHost?.replaceChildren();
  }
 };
}

/** Accept only known same-origin app portraits, never use arbitrary instance URLs. */
export function battleTokenUrl(token, profileId, avatarId) {
 const hero = /^hero-(?:0[1-9]|[1-3]\d|40)$/;
 if (typeof avatarId==='string' && hero.test(avatarId)) return '/tokens/heroes/'+avatarId+'.webp';
 const relative=typeof token==='string'?token.replace(/^\.?\//,''):'';
 if (/^tokens\/heroes\/hero-(?:0[1-9]|[1-3]\d|40)\.webp$/.test(relative)) return '/'+relative;
 const candidate=relative || (typeof profileId==='string'&&/^[a-z0-9][a-z0-9-]*$/.test(profileId)
  ? 'crows/opponents/'+profileId+'.webp' : '');
 return /^crows\/opponents\/[a-z0-9][a-z0-9-]*\.(?:webp|svg|png)$/.test(candidate)?'/'+candidate:undefined;
}
