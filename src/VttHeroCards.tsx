import {classicCreatureCatalog} from '../scripts/vtt-preview/creature-catalog.mjs';
import {hirelingProfiles,hirelingWage} from '../scripts/vtt-preview/crow-hirelings.mjs';
import {mountClassicInventory,type ClassicExpeditionAction,type ClassicInventoryAction,type ClassicInventoryHolder} from '../scripts/vtt-preview/classic-inventory-ui.mjs';
import {createCompendiumItems} from './vttCompendium';
import {createPortal} from 'react-dom';
import {createHeroIdentity,revealHeroTab,heroAvatarSource,mountHeroAvatarPicker} from '../scripts/vtt-preview/hero-identity.mjs';
import {bindCrowCreateMenuLayout, bindCrowEditActions, bindCrowMobileEdit, syncCrowEditActions} from '../scripts/vtt-preview/crow-mobile-edit.mjs';
import {openParty} from './Party';
import {bindCrowInline,crowInlineValue,crowInlinePersonalizable,crowInlineChange, crowSaveIntent, crowSheetChanges, type CrowSaveIntent} from '../scripts/vtt-preview/crow-sheet-edit.mjs';
import {useEffect, useLayoutEffect, useRef, useState, type ChangeEvent, type ReactNode} from 'react';
import {createInventoryPanel, type InventoryAction, type InventoryModel} from '../scripts/vtt-preview/inventory-ui.mjs';
import {createCrowSheet,readCrowHeroFile, type CrowVillage,type CrowPetSheetAction} from '../scripts/vtt-preview/crow-sheet.mjs';
import {heroCardBundle, heroCardDescriptionLength, heroCardFileBytes, heroCardNameLength, readHeroCardBundle, readHeroCardFields,
  type HeroCard, type HeroCardAction, type HeroCardFields} from './vttHeroCards';

import {linkWithVttHeroAccess, newHeroAccess, type HeroAccessManagement, type HeroAssignments, type HeroPlayer} from './vttHeroAccess';

type SharedProps = {
  cards: HeroCard[];
  language: 'ru' | 'en';
  disabled: boolean;
  action: (kind: HeroCardAction['kind'], options: Omit<HeroCardAction, 'kind'>) => Promise<boolean | undefined>;
};

type ManagementProps = {
  players: HeroPlayer[];
  assignments: HeroAssignments;
  accessRevision?: number;
  playerUrl?: string;
  sharedControl?: boolean;
  action: (kind: HeroAccessManagement['kind'], options: Omit<HeroAccessManagement, 'kind'>) => Promise<boolean | undefined>;
};

type InventoryProps = {
  journey?:import('./expedition').Journey;
  referenceAction?:(id:string,referenceId:string)=>Promise<boolean|undefined>;
  progressionAction?:(id:string,cardRevision:number,change:import('./crowsAdvancement').CrowProgressionAction)=>Promise<boolean|undefined>;
  stashAction?:(action:import('./expedition').StashAction|ClassicExpeditionAction)=>Promise<boolean|undefined>;
  inventory?: Pick<InventoryModel, 'rows' | 'revision' | 'links'>;
  classicInventory?: ClassicInventoryHolder[];
  inventoryAction: (action: InventoryAction | CrowPetSheetAction | ClassicInventoryAction) => Promise<boolean | undefined>;
};

type CrowLifecycle = (kind:'archive-crow-hero'|'restore-crow-hero'|'delete-crow-hero',id:string)=>Promise<true|string>;
function lifecycleNotice(code:string,ru:boolean){
  return ({
    'crow-lifecycle-stale':ru?'Игра изменилась. Попробуйте ещё раз.':'The room changed. Try again.',
    'crow-lifecycle-driver-has-passengers':ru?'Сначала пересадите пассажиров.':'Move the passengers first.',
    'crow-lifecycle-pet-harnessed':ru?'Сначала распрягите питомца.':'Unharness the pet first.',
    'crow-lifecycle-cargo-dependent':ru?'Сначала снимите чужой или общий груз.':'Unload shared or other players’ cargo first.',
    'crow-lifecycle-delete-dependencies':ru?'Сначала перенесите вещи, питомцев и транспорт из схронов, освободите место в транспорте.':'Move items, pets and parked vehicles out of storage, and free the vehicle seat first.',
    'crow-lifecycle-recover-home':ru?'Сначала восстановите существующий дом.':'Recover the existing Home first.'
  } as Record<string,string>)[code]??(ru?'Действие сейчас недоступно.':'The action is unavailable.');
}
export function VttHeroCardPanel({cards, language, disabled, action, players, assignments, playerUrl, accessRevision,
  sharedControl, inventory, classicInventory, inventoryAction, stashAction, partyMemberAction, progressionAction, referenceAction, crows, classicShell=false, journey, villages, openVillage, backToMap, portable, lifecycle, archivedCards=[], roster, actionRecords, openChat, tradeRecipients}:
  Omit<SharedProps, 'action'> & Omit<ManagementProps, 'action'> & InventoryProps &
  {action: SharedProps['action'] & ManagementProps['action']; crows: boolean; classicShell?:boolean;
    villages?: CrowVillage[]; openVillage?: (village: CrowVillage) => void; backToMap?: () => void;
    tradeRecipients?:import('../scripts/vtt-preview/crow-trade-ui.mjs').CrowTradeRecipient[];
    partyMemberAction?:(id:string,away:boolean)=>Promise<boolean|undefined>;
    actionRecords?:import('./vttChat').CrowItemActivationRecord[];openChat?:()=>void;
    roster?: import('./vttRosterPanel.mjs').RosterView; lifecycle?:CrowLifecycle;
    archivedCards?:{id:string;name:string}[]; portable?: {import:(requestId:string,bundle:unknown)=>Promise<{id:string}|false|undefined>; export:(id:string)=>Promise<boolean>}}) {
  const ru = language === 'ru';
  const heroShell=crows||classicShell;
  const [draft, setDraft] = useState<Omit<HeroCard, 'revision'> & {revision?: number}>();
  const [inventoryHero, selectInventoryHero] = useState<string>();
  const [failed, setFailed] = useState(false);
  const [generationFailed, setGenerationFailed] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [generatedId, setGeneratedId] = useState<string>();
  const [heroQuery, setHeroQuery] = useState('');
  const [editingName,setEditingName]=useState(false);
  const [archiveConfirm,setArchiveConfirm]=useState<string>();
  const [archiveError,setArchiveError]=useState<string>();
  const previousHeroOrder=useRef<string[]>([]);
  useEffect(()=>{
    const earlier=previousHeroOrder.current;
    previousHeroOrder.current=cards.map(card=>card.id);
    if(!heroShell||draft?.revision===undefined||cards.some(card=>card.id===draft.id))return;
    const at=earlier.indexOf(draft.id);
    const nearby=cards.find(card=>card.id===earlier[at+1])??cards.find(card=>card.id===earlier[at-1])??cards[0];
    setArchiveConfirm(undefined);
    if(nearby)openHero(nearby);
    else {setDraft(undefined);selectInventoryHero(undefined);}
  },[cards,heroShell]);
  const [portableMessage,setPortableMessage]=useState<'invalid'|'failed'|'imported'|'unconfirmed'|'unavailable'>();
  const [portableTarget,setPortableTarget]=useState<string>();
  const portableFile=useRef<HTMLInputElement>(null);
  const classicPortablePending=useRef<{id:string;card:HeroCardFields}>();
  const sendClassicPortable=async()=>{
    const pending=classicPortablePending.current;if(!pending)return;
    const outcome=await action('create-hero',pending);
    if(classicPortablePending.current!==pending)return;
    if(outcome===undefined){setPortableMessage('unconfirmed');return;}
    classicPortablePending.current=undefined;
    if(outcome){setGeneratedId(pending.id);setPortableMessage('imported');}
    else setPortableMessage('failed');
  };
  const portablePending=useRef<{requestId:string;bundle:unknown}>();
  const sendPortable=async(pending=portablePending.current)=>{
    if(!portable||disabled||!pending)return;
    setPortableMessage(undefined);
    const result=await portable.import(pending.requestId,pending.bundle);
    if(portablePending.current!==pending)return;
    if(result){
      portablePending.current=undefined;
      setPortableTarget(result.id);setPortableMessage('imported');
    }else if(result===false){
      portablePending.current=undefined;setPortableMessage('failed');
    }else setPortableMessage('unconfirmed');
  };
  const panelRoot=useRef<HTMLDetailsElement>(null);
  const editNameButton=useRef<HTMLButtonElement>(null);
  const searchable = heroShell && cards.length > 4;
  const visibleCards = searchable
    ? cards.filter(card => card.id===draft?.id||card.name.toLocaleLowerCase().includes(heroQuery.trim().toLocaleLowerCase()))
    : cards;
  const pendingCrow = useRef<string>();
  const heroNameInput = useRef<HTMLInputElement>(null);
  const focusOnOpen = useRef<{id:string; trigger:HTMLButtonElement}>();
  const heroForm = useRef<HTMLFormElement>(null);
  const crowHost = useRef<HTMLDivElement>(null);
  const [nameTarget,setNameTarget]=useState<HTMLElement>();
  const crowSheet = useRef<ReturnType<typeof createCrowSheet>>();
  const draftEdited = useRef(false);
  const baseline = useRef<HeroCard>();
  const pendingEdit = useRef<CrowSaveIntent>();
  const pendingStore = useRef<{id:string;storeId:string}>();
  const parkedDrafts = useRef(new Map<string, {draft:NonNullable<typeof draft>; baseline?:HeroCard}>());
  const paperDraft = useRef<typeof draft>();
  const currentModel=useRef<Parameters<typeof bindCrowInline>[1]>(()=>undefined);
  const inline=useRef<ReturnType<typeof bindCrowInline>>();
  currentModel.current=()=>{
    if(!crows||draft?.revision===undefined)return;
    const card=cards.find(value=>value.id===draft.id);
    if(!card)return;
    return {id:card.id,revision:card.revision,ru,
      value:path=>crowInlineValue(card,path,ru),personalizable:path=>crowInlinePersonalizable(card,path),change:(path,value)=>crowSheet.current?.inlineChange(card,path,value)??crowInlineChange(card,card.crow,path,value),
      allowed:id=>cards.some(value=>value.id===id),
      cancel:(path,value)=>{
        if(path==='name'||path==='description')setDraft(current=>current?{...current,[path]:typeof value==='string'?value:''}:current);
        if(path==='name'){setEditingName(false);requestAnimationFrame(()=>editNameButton.current?.focus({preventScroll:true}));}
      },
      send:async(id,intent,changes)=>{
        const ok=await action('edit-hero',{id,cardRevision:intent.revision,requestId:intent.id,crowChange:changes});
        if(ok&&!heroForm.current?.contains(document.activeElement)&&document.activeElement!==heroNameInput.current)draftEdited.current=false;
        if(ok&&currentModel.current()?.id===id&&heroNameInput.current?.value.trim()===changes.values.name)setEditingName(false);
        return ok;
      }};
  };
  useEffect(()=>{
    if(!crows||!panelRoot.current)return;
    const binding=bindCrowInline(panelRoot.current,()=>currentModel.current());
    inline.current=binding;
    return ()=>{binding.dispose();inline.current=undefined;};
  },[crows]);
  useLayoutEffect(()=>inline.current?.refresh());
  const draftId = draft?.id;
  const crow = draft?.crow;
  const newHero = draft?.revision === undefined;
  useLayoutEffect(()=>{if(classicShell&&draftId&&newHero)heroNameInput.current?.focus();},[classicShell,draftId,newHero]);
  const heroTabList=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    if(classicShell&&draftId&&!newHero)revealHeroTab(heroTabList.current,
      heroTabList.current?.querySelector<HTMLButtonElement>('button[aria-pressed=true]'));
  },[classicShell,draftId,newHero]);
  const classicSection = useRef<'play'|'about'|'stashes'|'pets'>('play');
  const classicPanel = useRef<ReturnType<typeof mountClassicInventory>>();
  const classicIdentityHost=useRef<HTMLDivElement>(null);
  const classicIdentity=useRef<ReturnType<typeof createHeroIdentity>>();
  const classicSave=useRef(action);
  classicSave.current=action;
  useLayoutEffect(()=>{
    if(!classicShell||!classicIdentityHost.current)return;
    const host=classicIdentityHost.current;
    classicIdentity.current=createHeroIdentity(host,(card,key,value)=>classicSave.current('edit-hero',{
      id:card.id,cardRevision:card.revision,card:{name:card.name,description:card.description,[key]:value}
    }),section=>{classicSection.current=section;classicPanel.current?.setSection(section);});
    return ()=>{classicIdentity.current=undefined;host.replaceChildren();};
  },[classicShell]);
  useLayoutEffect(()=>classicIdentity.current?.update(newHero?undefined:cards.find(card=>card.id===draftId),ru,disabled));
  useLayoutEffect(() => {
    const form = heroForm.current;
    if (!form || (crows&&!newHero)) return;
    if (!crows) {syncCrowEditActions(form,true); return;}
    return bindCrowEditActions(form, () => newHero || draftEdited.current);
  }, [crows,draftId,newHero]);
  useLayoutEffect(() => {
    if (crows && newHero && heroForm.current) syncCrowEditActions(heroForm.current,newHero || draftEdited.current);
  });
  useEffect(() => {
    if (crows && draftId && heroForm.current) return bindCrowMobileEdit(heroForm.current,newHero);
  }, [crows,draftId,newHero]);
  useLayoutEffect(() => {
    const pending=focusOnOpen.current,input=heroNameInput.current;
    if(!pending||pending.id!==draftId||disabled||!input)return;
    const active=document.activeElement;
    if(!editingName){
      if(active!==document.body&&active!==pending.trigger&&!creationMenu.current?.contains(active)) {
        focusOnOpen.current=undefined;
        return;
      }
      crowSheet.current?.setSection('about');
      setEditingName(true);
      return;
    }
    focusOnOpen.current=undefined;
    input.focus({preventScroll:true});
  },[draftId,disabled,editingName,nameTarget]);
  const inventoryRows = useRef(inventory?.rows);
  inventoryRows.current = inventory?.rows;
  const parkDraft = () => {
    if (!crows || !draft || !draftEdited.current) return;
    const saved = {...draft, crow:crowSheet.current?.read()};
    if (draft.revision === undefined) paperDraft.current = saved;
    else parkedDrafts.current.set(draft.id,{draft:saved,baseline:baseline.current});
  };
  const crowAvatarHost=useRef<HTMLSpanElement>(null);
  const crowAvatar=useRef<ReturnType<typeof mountHeroAvatarPicker>>();
  useLayoutEffect(()=>{
    const host=crowAvatarHost.current;
    if(!host)return;
    crowAvatar.current=mountHeroAvatarPicker(host,(card,_key,value)=>classicSave.current('edit-hero',{
      id:card.id,cardRevision:card.revision,requestId:crypto.randomUUID(),crowChange:{values:{avatarId:value},positions:{}}
    }));
    return ()=>{crowAvatar.current=undefined;host.replaceChildren();};
  },[nameTarget,newHero]);
  useLayoutEffect(()=>crowAvatar.current?.update(newHero?undefined:cards.find(card=>card.id===draftId),ru,disabled));
  useEffect(() => {
    if (!crows || !draftId || !crowHost.current) {setNameTarget(undefined);return;}
    const section=crowHost.current.dataset.folioSection;
    crowSheet.current = createCrowSheet(crowHost.current, ru);
    crowSheet.current.folio(!newHero);
    setNameTarget(crowSheet.current.identitySlot);
    if(section&&!newHero)crowSheet.current.setSection(section);
    return () => {crowSheet.current = undefined;};
  }, [crows, draftId, ru,newHero]);
  useEffect(() => {
    if (!draftId) return;
    crowSheet.current?.load(crow,inventoryRows.current?.filter(row => row.holder === draftId) ?? [],undefined,true,draft?.description);
  }, [crows, draftId, crow, ru,draft?.description]);
  useEffect(() => {
    crowSheet.current?.setDisabled(disabled,!newHero);
    crowSheet.current?.setReferenceAction(referenceAction&&draftId&&!newHero?referenceId=>referenceAction(draftId,referenceId):undefined);
    if(crowSheet.current&&draftId&&!newHero)crowSheet.current.setProgression(progressionAction?change=>{
      const active=cards.find(card=>card.id===draftId);
      return active?progressionAction(draftId,active.revision,change):Promise.resolve(undefined);
    }:undefined);
  }, [disabled, crows, draftId, crow, ru,newHero,progressionAction,referenceAction,cards]);
  useEffect(() => {
    crowSheet.current?.setStock(inventory?.rows.filter(row => row.holder === draftId) ?? []);
  }, [inventory, crows, draftId, crow, ru]);
  useEffect(() => {
    crowSheet.current?.setNpcContact(cards.find(card=>card.id===draftId)?.villageNpcContact);
  }, [cards,crows,draftId,ru]);
  useEffect(() => {
    crowSheet.current?.setVillages(villages ?? [],openVillage);
  }, [villages, openVillage, crows, draftId, crow, ru]);
  useEffect(() => {
    if (!crows || draft?.revision === undefined) return;
    const updated = cards.find(card => card.id === draft.id);
    if (updated && updated.revision > draft.revision) {
      if (draftEdited.current) crowSheet.current?.setConfirmed(updated.crow,updated.description);
      else {baseline.current = updated; setDraft(updated);}
    }
  }, [cards, crows, draft]);
  const inventoryHost = useRef<HTMLDivElement>(null);
  const inventoryPanel = useRef<ReturnType<typeof createInventoryPanel>>();
  const submitInventory = useRef(inventoryAction);
  submitInventory.current = inventoryAction;
  useEffect(() => {
    if (!inventoryHost.current) return;
    if(classicShell&&classicInventory){
      classicPanel.current??=mountClassicInventory(inventoryHost.current,
        (locale,onPick)=>createCompendiumItems('classic',locale,{onPick}));
      classicPanel.current.setSection(classicSection.current);
      classicPanel.current.update(inventoryHero&&inventory ? {hero:inventoryHero,master:true,holders:classicInventory,revision:inventory.revision,expedition:stashAction,openChat,
        language,disabled,recipients:cards,links:inventory.links,
        submit:change=>submitInventory.current(change)} : undefined);
      return;
    }
    inventoryPanel.current ??= createInventoryPanel(inventoryHost.current, change => submitInventory.current(change));
    inventoryPanel.current.update({
      enabled: Boolean(inventory), disabled, language, revision:inventory?.revision ?? 0,
      hero:cards.find(card => card.id === inventoryHero),
      recipients:cards.map(({id, name}) => ({id, name})),
      rows:inventory?.rows ?? [], links:inventory?.links
    });
  }, [cards, disabled, inventory, inventoryHero, language, classicShell, classicInventory]);
  useEffect(() => {
    if (!generatedId) return;
    const generated = cards.find(card => card.id === generatedId);
    if (generated) {
      selectInventoryHero(generated.id);
      draftEdited.current = false;
      baseline.current = generated;
      setDraft(generated);
      setFailed(false);
      setGeneratedId(undefined);
    }
  }, [cards, generatedId]);
  const generate = async (trigger: HTMLButtonElement, keyboard: boolean) => {
    if (disabled || generating) return;
    parkDraft();
    const id = pendingCrow.current ?? crypto.randomUUID();
    pendingCrow.current = id;
    focusOnOpen.current = keyboard ? {id,trigger} : undefined;
    setGenerating(true);
    setGenerationFailed(false);
    try {
      if (await action('create-hero', {id, generateCrow:true, ru})) {
        pendingCrow.current = undefined;
        setGeneratedId(id);
      } else {
        if (focusOnOpen.current?.id === id) focusOnOpen.current = undefined;
        setGenerationFailed(true);
      }
    } catch {
      if (focusOnOpen.current?.id === id) focusOnOpen.current = undefined;
      setGenerationFailed(true);
    } finally {
      setGenerating(false);
    }
  };
  const openHero = (card:HeroCard) => {
    if (heroShell && draft?.id === card.id) return;
    setEditingName(false);
    if (crows) parkDraft();
    const parked = crows ? parkedDrafts.current.get(card.id) : undefined;
    parkedDrafts.current.delete(card.id);
    draftEdited.current = Boolean(parked);
    baseline.current = parked?.baseline ?? card;
    selectInventoryHero(card.id);
    setDraft(parked?.draft ?? card);
    setFailed(false);
  };
  useEffect(()=>{
    if(!portableTarget)return;
    const card=cards.find(value=>value.id===portableTarget);
    if(card){openHero(card);setPortableTarget(undefined);}
  },[cards,portableTarget]);
  useEffect(() => {
    if (!crows) return;
    const select = (event:Event) => {
      const detail=(event as CustomEvent<string|{id:string;storeId:string}>).detail;
      const card=cards.find(card=>card.id===(typeof detail==='string'?detail:detail.id));
      if(!card||disabled)return;
      if(typeof detail!=='string') {
        pendingStore.current=detail;
        if(draft?.id===card.id&&crowSheet.current?.openStore(detail.storeId))pendingStore.current=undefined;
      }
      openHero(card);
    };
    window.addEventListener('crows-open-hero',select);
    return () => window.removeEventListener('crows-open-hero',select);
  });
  const saveCrows = (id:string, revision:number, changes:import('./vttHeroCards').CrowSheetChange) => {
    const intent = crowSaveIntent(pendingEdit.current,id,revision,changes);
    pendingEdit.current = intent;
    const requestId = intent.id;
    return action('edit-hero',{id,cardRevision:intent.revision,requestId,crowChange:changes}).then(ok => {
      if (ok && pendingEdit.current?.id === requestId) pendingEdit.current = undefined;
      return ok;
    });
  };
  useEffect(() => {
    if (!crows || draft?.revision === undefined || !crowSheet.current || !inventory) return;
    crowSheet.current.setInventory({id:draft.id,rows:inventory.rows,stores:journey?.stores??[],assets:journey?.assets??[],
      heroes:cards,roster,tradeRecipients,links:inventory.links,revision:inventory.revision,act:change=>submitInventory.current(change),petAct:change=>submitInventory.current(change),stashAct:stashAction,master:true,dungeonInside:journey?.dungeonInside});
    crowSheet.current.setActionResult(actionRecords?.find(record=>record.heroId===draft.id),openChat);
    const pending=pendingStore.current;
    if(pending?.id===draft.id&&crowSheet.current.openStore(pending.storeId))pendingStore.current=undefined;
  },[cards,crows,draft?.id,draft?.revision,inventory,journey?.stores,journey?.assets,journey?.dungeonInside,roster,ru,actionRecords,openChat,tradeRecipients]);
  const identityFields = draft && <>
      <label>{ru ? 'Имя' : 'Name'}
        <input ref={heroNameInput} required maxLength={heroCardNameLength} value={draft.name} disabled={disabled}
          onChange={event => setDraft({...draft, name:event.currentTarget.value})}/>
      </label>
      {!crows&&<label>{ru ? 'Описание' : 'Description'}
        <textarea rows={3} maxLength={heroCardDescriptionLength} value={draft.description} disabled={disabled}
          onChange={event => setDraft({...draft, description:event.currentTarget.value})}/>
      </label>}
  </>;
  const assignmentPanel = <HeroAssignmentsPanel cards={cards} language={language} disabled={disabled}
      players={players} assignments={assignments} playerUrl={playerUrl} sharedControl={sharedControl}
      action={(kind, options) => action(kind, {...options, accessRevision})}/>;
  const creationMenu=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>creationMenu.current?bindCrowCreateMenuLayout(creationMenu.current):undefined,[heroShell]);
  const createToggle=useRef<HTMLButtonElement>(null);
  const [rosterMenu,setRosterMenu]=useState<'closed'|'add'|'archive'>('closed');
  const [hirelingOpen,setHirelingOpen]=useState(false);
  const [classicRole,setClassicRole]=useState<'hireling'|'mount'|'pet'>('hireling');
  const [classicSeats,setClassicSeats]=useState(1);
  const [classicSpecialty,setClassicSpecialty]=useState('');
  const classicChoices=classicCreatureCatalog.filter(p=>p.category===(classicRole==='hireling'?'human':'animal')&&(classicRole!=='mount'||p.size>=2));
  const [hirelingCap,setHirelingCap]=useState(10);
  const [hirelingChoice,setHirelingChoice]=useState('random');
  const [hirelingName,setHirelingName]=useState('');
  const [hirelingPlayer,setHirelingPlayer]=useState('');
  const [hirelingBusy,setHirelingBusy]=useState(false);
  const [hirelingError,setHirelingError]=useState(false);
  const hirelingRequest=useRef<string>();
  const eligibleHirelings=hirelingProfiles.filter(p=>p.power<=hirelingCap);
  const familyHirelings=eligibleHirelings.filter((p,i,all)=>all.findIndex(row=>row.family===p.family)===i);
  const openHireling=()=>{
    setRosterMenu('closed');setHirelingOpen(true);setHirelingChoice(classicShell?'commoner':'random');setClassicRole('hireling');setClassicSeats(1);setClassicSpecialty('');setHirelingName('');
    setHirelingPlayer(classicShell?(players[0]?.id??''):(players.length===1?players[0].id:''));setHirelingError(false);hirelingRequest.current=undefined;
  };
  const submitHireling=async()=>{
    if(disabled||hirelingBusy)return;
    const id=hirelingRequest.current??=crypto.randomUUID();
    setHirelingBusy(true);setHirelingError(false);
    try{
      const family=hirelingChoice.startsWith('family:')?hirelingChoice.slice(7):undefined;
      const result=classicShell?await action('create-hero',{id,ru,classicCompanion:{role:classicRole,templateId:hirelingChoice,seats:classicRole==='mount'?classicSeats:0},companionName:hirelingName.trim()||undefined,companionSpecialty:classicSpecialty.trim()||undefined,companionPlayerId:hirelingPlayer||undefined}):await action('create-hero',{id,ru,hirelingProfile:family?'random':hirelingChoice,
        hirelingFamily:family,hirelingName:hirelingName.trim()||undefined,
        hirelingMaxPower:hirelingCap,hirelingPlayerId:hirelingPlayer||undefined});
      if(result){
        hirelingRequest.current=undefined;
        if(crows){parkDraft();if(crowHost.current)crowHost.current.dataset.folioSection='sheet';}
        setHirelingOpen(false);setGeneratedId(id);
      }
      else setHirelingError(true);
    }catch{setHirelingError(true);}finally{setHirelingBusy(false);}
  };
  const changeHireling=()=>{hirelingRequest.current=undefined;setHirelingError(false);};

  const [hirelingContextBusy,setHirelingContextBusy]=useState(false);
  const [hirelingContextError,setHirelingContextError]=useState(false);
  const selectedHireling=crows&&draft?.revision!==undefined?cards.find(card=>card.id===draft.id&&card.crow?.hirelingProfile&&card.crow.miasmaPermanent!==1):undefined;
  const hirelingAssignment=selectedHireling&&assignments[selectedHireling.id];
  const hirelingOwners=typeof hirelingAssignment==='string'?[hirelingAssignment]:hirelingAssignment??[];
  const hirelingMember=selectedHireling&&journey?.heroes.find(hero=>hero.id===selectedHireling.id&&hero.editable);
  const restPhase=journey?.procedure?.rest?.phase??journey?.procedureRest?.phase;
  const actualRest=restPhase&&restPhase!=='draft';
  useEffect(()=>setHirelingContextError(false),[selectedHireling?.id]);
  const hirelingContextRun=async(run:()=>Promise<boolean|undefined>)=>{
    if(disabled||hirelingContextBusy)return;
    setHirelingContextBusy(true);setHirelingContextError(false);
    try{if(!await run())setHirelingContextError(true);}catch{setHirelingContextError(true);}finally{setHirelingContextBusy(false);}
  };
  const [deleteConfirm,setDeleteConfirm]=useState(false);
  const [archiveNotice,setArchiveNotice]=useState('');
  const closeMenu=()=>{setRosterMenu('closed');createToggle.current?.focus();};
  const restore=async(id:string)=>{
    const result=await lifecycle?.('restore-crow-hero',id);
    if(result===true){closeMenu();setArchiveNotice('');setPortableTarget(id);}
    else setArchiveNotice(lifecycleNotice(result??'unavailable',ru));
  };
  const openAdd=(keyboard:boolean)=>{
    if(rosterMenu!=='closed'){closeMenu();return;}
    setArchiveConfirm(undefined);setRosterMenu('add');
    if(keyboard)requestAnimationFrame(()=>creationMenu.current?.querySelector<HTMLButtonElement>('.crow-add-options button:not([disabled])')?.focus());
  };
  const admitPaper=()=>{
    setRosterMenu('closed');
    if (draft?.revision === undefined && draft) return;
    parkDraft();
    baseline.current=undefined;
    const parked=paperDraft.current;
    paperDraft.current=undefined;
    draftEdited.current=Boolean(parked);
    setDraft(parked??{id:crypto.randomUUID(),name:'',description:''});
    setFailed(false);
  };
  return <details ref={panelRoot} className="vtt-panel-section" data-vtt-section="heroes" open={sharedControl || undefined}>
    <summary>{ru ? 'Герои' : 'Heroes'}</summary>
    {searchable && <input type="search" aria-label={ru ? 'Найти героя' : 'Find hero'}
      placeholder={ru ? 'Найти героя' : 'Find hero'} value={heroQuery}
      onChange={event => setHeroQuery(event.currentTarget.value)}/>}
    <div className={classicShell?'crow-hero-strip classic-hero-strip':heroShell?'crow-hero-strip':'controls'}>
      <div ref={heroTabList} className={heroShell?'crow-hero-tabs':'controls'} role={heroShell?'group':undefined} aria-label={heroShell?(ru?'Персонажи':'Characters'):undefined}>
      {visibleCards.map(card => {
        const active=heroShell&&draft?.id===card.id&&draft.revision!==undefined;
        return <span key={card.id} className={active?'crow-active-hero':undefined}>
          <button type="button" className="secondary" disabled={disabled} data-crow-hero-tab={heroShell?card.id:undefined}
            aria-pressed={draft?.id === card.id || (Boolean(inventory) && inventoryHero === card.id)}
            onClick={()=>openHero(card)}>{heroShell&&<img className="hx-hero-avatar" src={heroAvatarSource(card)} alt="" draggable={false}/>}{card.name}</button>
        </span>;
      })}
      </div>
      {heroShell&&<div className="crow-create-menu" ref={creationMenu} onKeyDown={event=>{
        if(event.key==='Escape'&&rosterMenu!=='closed'){event.stopPropagation();closeMenu();}
      }}>
        <button ref={createToggle} type="button" className="crow-create-toggle" aria-label={ru?'Добавить персонажа':'Add character'}
          aria-expanded={rosterMenu!=='closed'} disabled={disabled} onClick={event=>openAdd(event.detail===0)}>
          {cards.length?'+':ru?'Добавить персонажа':'Add character'}
        </button>
        {rosterMenu!=='closed'&&<div className="controls crow-add-options">
          {rosterMenu==='add'?<>
            {crows&&<button type="button" disabled={disabled||generating} onClick={event=>{setRosterMenu('closed');void generate(event.currentTarget,event.detail===0);}}>
              {generationFailed?(ru?'Повторить генерацию':'Retry generation'):(ru?'Сгенерировать':'Generate')}
            </button>}
            {(crows||classicShell)&&<button type="button" disabled={disabled} onClick={openHireling}>{crows?(ru?'Нанять спутника':'Hire a companion'):(ru?'Добавить спутника':'Add companion')}</button>}
            {((crows&&portable)||classicShell)&&<button type="button" disabled={disabled} onClick={()=>{closeMenu();portableFile.current?.click();}}>{ru?'Загрузить':'Load'}</button>}
            <button type="button" disabled={disabled} onClick={admitPaper}>{crows?(ru?'Добавить вручную':'Add manually'):(ru?'Новый персонаж':'New character')}</button>
            {lifecycle&&<button type="button" disabled={disabled} onClick={()=>{setArchiveNotice('');setRosterMenu('archive');}}>
              {ru?'Вернуть из архива':'Restore from archive'}
            </button>}
          </>:<>
            {archivedCards.length?archivedCards.map(card=><button type="button" key={card.id} disabled={disabled}
              onClick={()=>void restore(card.id)}>{card.name}</button>):<small>{ru?'Архив пуст.':'The archive is empty.'}</small>}
            <button type="button" onClick={()=>setRosterMenu('add')}>{ru?'Назад':'Back'}</button>
            {archiveNotice&&<small role="status">{archiveNotice}</small>}
          </>}
        </div>}
      </div>}
      {heroShell&&draft?.revision!==undefined&&((crows&&portable)||classicShell||lifecycle)&&<div className="crow-roster-actions">
        {!draft.crow?.hirelingProfile&&!cards.find(c=>c.id===draft.id)?.classicCompanion&&((crows&&portable)||classicShell)&&<button type="button" disabled={disabled} aria-label={ru?'Выгрузить героя':'Export character'} className="crow-roster-icon-export"
          title={ru?'Выгрузить персонажа':'Export character'} onClick={async()=>{
            if(classicShell){
              const card=cards.find(row=>row.id===draft.id);if(!card)return;
              const url=URL.createObjectURL(new Blob([JSON.stringify(heroCardBundle([card]))],{type:'application/json'}));
              const link=document.createElement('a');link.href=url;link.download='hexcrawl-character-card.json';link.click();
              setTimeout(()=>URL.revokeObjectURL(url),1000);return;
            }
            if(!await portable?.export(draft.id))setPortableMessage('unavailable');
          }}/>}
        {lifecycle&&!cards.find(c=>c.id===draft.id)?.villageNpcPortrait&&<button type="button" disabled={disabled} aria-label={crows?(ru?'Управление удалением персонажа':'Manage character removal'):(ru?'Архивировать персонажа':'Archive character')} className="crow-roster-icon-trash"
          title={crows?(ru?'Архивировать или удалить':'Archive or delete'):(ru?'Архивировать персонажа':'Archive character')} aria-expanded={archiveConfirm===draft.id}
          onClick={()=>{setRosterMenu('closed');setArchiveConfirm(archiveConfirm===draft.id?undefined:draft.id);setDeleteConfirm(false);setArchiveError(undefined);}}>
        </button>}
      </div>}
      {!heroShell&&<button type="button" disabled={disabled} onClick={()=>setDraft({id:crypto.randomUUID(),name:'',description:''})}>{ru?'Добавить героя':'Add hero'}</button>}
    </div>
      {(crows||classicShell)&&hirelingOpen&&<section className="crow-about-group" data-hireling-form>
        <strong>{classicShell?(ru?'Спутник':'Companion'):(ru?'Наёмник':'Hireling')}</strong>
        {classicShell?<><label>{ru?'Тип':'Type'}<select aria-label={ru?'Тип':'Type'} value={classicRole} disabled={hirelingBusy} onChange={e=>{changeHireling();const role=e.target.value as 'hireling'|'mount'|'pet';setClassicRole(role);setHirelingChoice(role==='mount'?'horse-riding':role==='pet'?'dog':'commoner');}}><option value="hireling">{ru?'Наёмник':'Hireling'}</option><option value="mount">{ru?'Верховое животное':'Mount'}</option><option value="pet">{ru?'Питомец':'Pet'}</option></select></label>
        <label>{ru?'Портрет':'Portrait'}<select aria-label={ru?'Портрет':'Portrait'} value={hirelingChoice} disabled={hirelingBusy} onChange={e=>{changeHireling();setHirelingChoice(e.target.value)}}>{classicChoices.map(p=><option value={p.id} key={p.id}>{p.name[language]}</option>)}</select></label>
        <img className="hx-hero-avatar" alt="" src={classicChoices.find(p=>p.id===hirelingChoice)?.token}/>
        <label>{ru?'Специальность (необязательно)':'Specialty (optional)'}<input value={classicSpecialty} maxLength={400} onChange={e=>{changeHireling();setClassicSpecialty(e.target.value)}} disabled={hirelingBusy}/></label>
        {classicRole==='mount'&&<label>{ru?'Мест для всадников':'Rider places'}<input type="number" value={classicSeats} min={1} max={16} onChange={e=>{changeHireling();setClassicSeats(Number(e.target.value))}} disabled={hirelingBusy}/></label>}
        </>:<><label>{ru?'Предельная мощь (казармы)':'Maximum Power (barracks)'}
          <select value={hirelingCap} onChange={e=>{changeHireling();setHirelingCap(Number(e.target.value));setHirelingChoice('random');}} disabled={hirelingBusy}>
            {[2,4,6,8,10].map((n,i)=><option value={n} key={n}>{ru?'Уровень ':'Level '}{i+1} · Power ≤ {n}</option>)}
          </select>
        </label>
        <label>{ru?'Специальность':'Specialty'}
          <select value={hirelingChoice} disabled={hirelingBusy} onChange={e=>{changeHireling();setHirelingChoice(e.target.value)}}>
            <option value="random">{ru?'Любая (случайно)':'Any (random)'}</option>
            <optgroup label={ru?'По специальности':'By specialty'}>{familyHirelings.map(p=><option key={p.family} value={'family:'+p.family}>{p.name[language].replace(/\s*\([^)]*\)$/,'')}</option>)}</optgroup>
            <optgroup label={ru?'Конкретный профиль':'Specific profile'}>{eligibleHirelings.map(p=><option value={p.id} key={p.id}>{p.name[language]} · Power {p.power} · {hirelingWage(p.id)} gc/{ru?'день':'day'}</option>)}</optgroup>
          </select>
        </label></>}
        <label>{ru?'Имя (необязательно)':'Name (optional)'}<input value={hirelingName} maxLength={80}
          disabled={hirelingBusy} onChange={e=>{changeHireling();setHirelingName(e.target.value);}} placeholder={ru?'Случайное':'Random'}/></label>
        <label>{ru?'Игрок':'Player'}<select aria-label={ru?'Игрок':'Player'} value={hirelingPlayer} disabled={hirelingBusy} onChange={e=>{changeHireling();setHirelingPlayer(e.target.value);}}>
          <option value="">{ru?'Пока мастер':'GM for now'}</option>{players.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
        </select></label>
        <div className="controls"><button type="button" disabled={hirelingBusy||disabled} onClick={()=>void submitHireling()}>{classicShell?(ru?'Добавить':'Add'):(ru?'Нанять':'Hire')}</button>
          <button type="button" className="secondary" disabled={hirelingBusy} onClick={()=>setHirelingOpen(false)}>{ru?'Отмена':'Cancel'}</button></div>
        {hirelingError&&<small role="alert">{classicShell?(ru?'Не удалось добавить. Повторите.':'Could not add. Retry.'):(ru?'Не удалось нанять. Повторите.':'Could not hire. Retry.')}</small>}
      </section>}
    {selectedHireling&&!hirelingOpen&&(players.length>0||hirelingMember&&partyMemberAction&&!actualRest)&&<div className="crow-hireling-context" data-hireling-context>
      {players.length>0&&!selectedHireling.villageNpcPortrait&&<div className="crow-hireling-owners" role="group" aria-label={ru?'Назначение наёмника':'Hireling assignment'}>
        <small>{ru?'Игроки':'Players'}</small>
        {players.map(player=>{const assigned=hirelingOwners.includes(player.id);return <button key={player.id} type="button" className="secondary" aria-pressed={assigned} disabled={disabled||hirelingContextBusy}
          onClick={()=>void hirelingContextRun(()=>action('assign-hero',{id:selectedHireling.id,accessRevision,
            ...(sharedControl?{playerIds:assigned?hirelingOwners.filter(id=>id!==player.id):[...hirelingOwners,player.id]}:{playerId:assigned?null:player.id})}))}>{player.name}</button>})}
      </div>}
      {hirelingMember&&partyMemberAction&&!actualRest&&<button type="button" className="secondary" data-hireling-party disabled={disabled||hirelingContextBusy}
        onClick={()=>void hirelingContextRun(()=>partyMemberAction(selectedHireling.id,!hirelingMember.away))}>{hirelingMember.away?(ru?'В отряд':'Add to party'):(ru?'На базу':'Send to base')}</button>}
      {hirelingContextError&&<small role="alert">{ru?'Изменение не сохранено. Сверьте доступ и подключение.':'Unable to save. Check access and connection.'}</small>}
    </div>}
    {((crows&&portable)||classicShell)&&<div className="controls crow-portable-controls">
      <input ref={portableFile} type="file" accept="application/json,.json" hidden aria-label={ru?'Файл персонажа':'Character file'}
        onChange={async event=>{
          const input=event.currentTarget,file=input.files?.[0];input.value='';
          if(!file)return;
          if(classicShell){
            let card;
            try{
              const list=file.size<=heroCardFileBytes&&readHeroCardBundle(JSON.parse(await file.text()))?.cards;
              if(list&&list.length===1)card=list[0];
            }catch{}
            if(!card){setPortableMessage('invalid');return;}
            if(classicPortablePending.current&&JSON.stringify(classicPortablePending.current.card)!==JSON.stringify(card)){
              setPortableMessage('unconfirmed');return;
            }
            classicPortablePending.current??={id:crypto.randomUUID(),card};
            await sendClassicPortable();
            return;
          }
          const bundle=await readCrowHeroFile(file);
          if(bundle===undefined){setPortableMessage('invalid');return;}
          const pending={requestId:crypto.randomUUID(),bundle};
          portablePending.current=pending;await sendPortable(pending);
        }}/>
      {portableMessage==='unconfirmed'&&<button type="button" disabled={disabled} onClick={()=>void (classicShell?sendClassicPortable():sendPortable())}>
        {ru?'Повторить загрузку':'Retry import'}</button>}
      {portableMessage&&<p role="status">{{
        invalid:classicShell?(ru?'Выберите JSON карточки персонажа.':'Choose a character card JSON.'):(ru?'Выберите файл персонажа Crows PT3, не JSON доступа.':'Choose a Crows PT3 character file, not an access JSON.'),
        failed:ru?'Не удалось загрузить персонажа. Проверьте файл и доступ.':'Could not import the character. Check the file and access.',
        imported:ru?'Персонаж загружен.':'Character imported.',
        unconfirmed:ru?'Загрузка не подтверждена.':'Import not confirmed.',
        unavailable:ru?'Персонаж недоступен для выгрузки.':'Character is unavailable for export.'
      }[portableMessage]}</p>}
    </div>}
    {heroShell&&lifecycle&&draft?.revision!==undefined&&archiveConfirm===draft.id&&<div className="crow-archive-actions">
      <p>{deleteConfirm
        ?(ru?'Удалить безвозвратно? Восстановить персонажа из архива будет нельзя.':'Delete permanently? The character cannot be restored.')
        :(ru?'Архив скроет персонажа из вкладок и сохранит его данные.':'Archiving hides the character tab and preserves their data.')}</p>
      {!deleteConfirm&&<button type="button" disabled={disabled} onClick={async()=>{
        const result=await lifecycle('archive-crow-hero',draft.id);
        if(result===true){setArchiveConfirm(undefined);createToggle.current?.focus();}
        else setArchiveError(lifecycleNotice(result,ru));
      }}>{ru?'Убрать в архив':'Move to archive'}</button>}
      {crows&&<button type="button" disabled={disabled} onClick={async()=>{
        if(!deleteConfirm){setDeleteConfirm(true);return;}
        const result=await lifecycle('delete-crow-hero',draft.id);
        if(result===true){setArchiveConfirm(undefined);createToggle.current?.focus();}
        else setArchiveError(lifecycleNotice(result,ru));
      }}>{deleteConfirm?(ru?'Да, удалить навсегда':'Yes, delete permanently'):(ru?'Удалить навсегда':'Delete permanently')}</button>}
      <button type="button" onClick={()=>{setArchiveConfirm(undefined);setArchiveError(undefined);}}>{ru?'Отменить':'Cancel'}</button>
      {archiveError&&<small role="status">{archiveError}</small>}
    </div>}
    {crows && generationFailed && <small role="alert">
      {ru ? 'Сохранение героя не подтверждено. Повторите попытку.' : 'Hero creation is unconfirmed. Try again.'}
    </small>}
    {classicShell&&<div className="crow-play-sheet classic-hero-identity" ref={classicIdentityHost} hidden/>}
    {draft && (!classicShell||newHero) && <form ref={heroForm} className="vtt-hero-card" onInput={event => {
      if (event.target instanceof Element && event.target.closest('.crow-position-pack')) return;
      draftEdited.current = true;
      if (crows&&newHero) syncCrowEditActions(event.currentTarget,true);
    }} onSubmit={async event => {
      event.preventDefault();
      if (crows&&!newHero)return;
      if (crows && !syncCrowEditActions(event.currentTarget,newHero || draftEdited.current)) return;
      const card = readHeroCardFields(draft);
      if (!card || disabled) return;
      const profile = crows ? crowSheet.current?.read() : undefined;
      const changed = crows && baseline.current?.id === draft.id && draft.revision !== undefined;
      const saved = changed
        ? await saveCrows(draft.id,cards.find(card => card.id === draft.id)?.revision ?? baseline.current!.revision,crowSheetChanges(baseline.current!,{...card,crow:profile}))
        : await action(draft.revision === undefined ? 'create-hero' : 'edit-hero',
          {id:draft.id, card:{...card, ...(profile && {crow:profile})}, cardRevision:draft.revision});
      setFailed(!saved);
      if (saved) {
        parkedDrafts.current.delete(draft.id);
        selectInventoryHero(draft.id);
        draftEdited.current = false;
        // Reconcile the saved revision even if the cards update arrived before the acknowledgement.
        if(classicShell)setPortableTarget(draft.id);
        setDraft(crows && draft.revision !== undefined ? {...draft} : undefined);
      }
    }}>
      {crows&&!newHero&&nameTarget&&createPortal(<>
        <button ref={editNameButton} type="button" hidden={editingName} className="crow-edit-value" disabled={disabled}
          aria-label={ru?'Переименовать':'Rename'} onClick={()=>{setEditingName(true);requestAnimationFrame(()=>heroNameInput.current?.focus());}}>
          {cards.find(card=>card.id===draft.id)?.name??draft.name}
        </button>
        <label className="crow-inline-name" hidden={!editingName}>
          <input ref={heroNameInput} data-crow-field="name" aria-label={ru?'Изменить имя':'Edit name'}
            required maxLength={heroCardNameLength} value={draft.name}
            onChange={event=>{draftEdited.current=true;setDraft({...draft,name:event.currentTarget.value});}}
            onBlur={event=>{if(event.currentTarget.value.trim()===cards.find(card=>card.id===draft.id)?.name)setEditingName(false);}}/>
        </label>
      </>,nameTarget)}
      {(!crows||newHero)&&identityFields}
      {crows && <div ref={crowHost} className={draft.revision === undefined ? 'crow-new-sheet' : 'crow-play-sheet'}/>}
      <div className="controls" hidden={crows&&!newHero}>
        <button type="submit" disabled={disabled || !draft.name.trim()}>{ru ? 'Сохранить героя' : 'Save hero'}</button>
        <button type="button" className="secondary" disabled={disabled}
          onClick={() => {
            parkedDrafts.current.delete(draft.id);
            setDraft(undefined);
            setFailed(false);
          }}>{ru ? 'Отмена' : 'Cancel'}</button>
      </div>
      {failed && <small role="alert">{ru ? 'Не удалось сохранить героя. Сверьте карточку и подключение.'
        : 'Unable to save the hero. Check the card and connection.'}</small>}
    </form>}
    {!heroShell && sharedControl && inventoryHero && journey && <button className="secondary" type="button" onClick={()=>openParty(inventoryHero)}>{ru?'Вылазка · транспорт и питомцы':'Expedition · transport and pets'}{journey.assets.filter(a=>a.holder===inventoryHero&&a.kind!=='pack').map(a=><span key={a.id}> · {a.name}</span>)}</button>}
    {crows && assignmentPanel}
    {crows&&!newHero&&nameTarget&&createPortal(<span ref={crowAvatarHost} className="hx-crow-avatar-identity"/>,nameTarget)}
    {!crows && <div ref={inventoryHost} className={classicShell?'classic-play-inventory':undefined}/>}
    {classicShell?document.getElementById('vtt-settings-player-assignment')&&createPortal(assignmentPanel,document.getElementById('vtt-settings-player-assignment')!):!crows&&assignmentPanel}
  </details>;
}

function HeroAssignmentsPanel({cards, language, disabled, action, players, assignments, playerUrl, sharedControl}:
  Omit<SharedProps, 'action'> & Omit<ManagementProps, 'accessRevision'>) {
  const ru = language === 'ru';
  const [name, setName] = useState('');
  const [selected, setSelected] = useState('');
  const panel=useRef<HTMLDetailsElement>(null);
  useEffect(()=>{
    const select=(e:Event)=>{
      const id=(e as CustomEvent<string>).detail;
      if(!players.some(p=>p.id===id))return;
      setSelected(id);
      if(panel.current){panel.current.open=true;requestAnimationFrame(()=>{panel.current?.scrollIntoView({block:'nearest'});panel.current?.querySelector('select')?.focus({preventScroll:true})})}
    };
    window.addEventListener('journey-assign-player',select);
    return ()=>window.removeEventListener('journey-assign-player',select);
  },[players]);
  const [pendingAssignment, setPendingAssignment] = useState<{id: string; playerIds: string[]}>();
  const [issued, setIssued] = useState<{id: string; base: string; url: string}>();
  const [working, setWorking] = useState(false);
  const [failed, setFailed] = useState(false);
  const player = players.find(item => item.id === selected);
  const blocked = disabled || working;
  const run = async (operation: () => Promise<boolean | undefined>) => {
    setWorking(true);
    setFailed(false);
    try {
      const applied = await operation();
      setFailed(!applied);
      return applied;
    } catch {
      setFailed(true);
    } finally {
      setWorking(false);
    }
  };
  return <details ref={panel} className="vtt-hero-card">
    <summary>{ru ? 'Назначения игрокам' : 'Player assignments'}</summary>
    <form className="controls" onSubmit={event => {
      event.preventDefault();
      if (blocked || !name.trim()) return;
      const id = crypto.randomUUID();
      void run(async () => {
        const saved = await action('add-hero-player', {id, name});
        if (saved) {
          setSelected(id);
          setName('');
        }
        return saved;
      });
    }}>
      <label>{ru ? 'Имя игрока' : 'Player name'}
        <input required maxLength={60} value={name} disabled={blocked}
          onChange={event => setName(event.currentTarget.value)}/>
      </label>
      <button type="submit" disabled={blocked || !name.trim()}>{ru ? 'Добавить игрока' : 'Add player'}</button>
    </form>
    {players.length > 0 && <>
      <label>{ru ? 'Игрок' : 'Player'}
        <select value={selected} disabled={blocked} onChange={event => setSelected(event.currentTarget.value)}>
          <option value="">{ru ? 'Выбрать игрока' : 'Select player'}</option>
          {players.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
      {player && <fieldset className="vtt-hero-card">
        <legend>{ru ? 'Карточки игрока' : 'Player’s cards'}</legend>
        {cards.map(card => {
          const assignment = assignments[card.id];
          const savedPlayerIds = typeof assignment === 'string' ? [assignment] : assignment ?? [];
          const playerIds = pendingAssignment?.id === card.id ? pendingAssignment.playerIds : savedPlayerIds;
          const others = playerIds.filter(id => id !== player.id);
          const otherNames = players.filter(item => others.includes(item.id)).map(item => item.name).join(', ');
          return <label className="vtt-hero-card__selection" key={card.id}>
            <input type="checkbox" checked={playerIds.includes(player.id)} disabled={blocked||card.crow?.miasmaPermanent===1||!!card.villageNpcPortrait}
              onChange={event => {
                const playerId = event.currentTarget.checked ? player.id : null;
                const nextPlayerIds = [...(sharedControl ? others : []), ...(playerId ? [playerId] : [])];
                setPendingAssignment({id:card.id, playerIds:nextPlayerIds});
                const change = sharedControl ? {playerIds:nextPlayerIds} : {playerId};
                void run(() => action('assign-hero', {id:card.id, ...change})).finally(() => setPendingAssignment(undefined));
              }}/>
            {card.name}{card.crow?.miasmaPermanent===1?' · '+(ru?'NPC мастера':'GM NPC'):''}{otherNames && ' · ' + otherNames}
          </label>;
        })}
        <div className="controls">
          <button type="button" disabled={blocked || !playerUrl}
            onClick={() => {
              if (!playerUrl) return;
              setIssued(undefined);
              void run(async () => {
                const {token, digest} = await newHeroAccess();
                const saved = await action('set-hero-access', {id:player.id, digest});
                if (saved) setIssued({id:player.id, base:playerUrl, url:linkWithVttHeroAccess(playerUrl, token)});
                return saved;
              });
            }}>{player.hasAccess ? (ru ? 'Заменить личную ссылку' : 'Replace personal link')
              : (ru ? 'Выдать личную ссылку' : 'Issue personal link')}</button>
          {player.hasAccess && <button type="button" className="secondary" disabled={blocked}
            onClick={() => {
              setIssued(undefined);
              void run(() => action('set-hero-access', {id:player.id, digest:null}));
            }}>{ru ? 'Отозвать доступ' : 'Revoke access'}</button>}
        </div>
        {issued?.id === player.id && issued.base === playerUrl && player.hasAccess && <label>
          {ru ? 'Личная ссылка игрока' : 'Personal player link'}
          <input type="text" readOnly value={issued.url} onFocus={event => event.currentTarget.select()}/>
        </label>}
      </fieldset>}
    </>}
    {failed && <small role="alert">{ru ? 'Изменение не сохранено. Сверьте назначения и подключение.'
      : 'Unable to save the change. Check assignments and connection.'}</small>}
  </details>;
}

export function VttHeroCardFiles({cards, language, disabled, action, download, children}: SharedProps & {
  download: (blob: Blob, filename: string) => void;
  children: ReactNode;
}) {
  const ru = language === 'ru';
  const fileInput=useRef<HTMLInputElement>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const chosen = cards.filter(card => selected.includes(card.id));
  const [error, setError] = useState<'invalid' | 'failed'>();
  const pending = useRef<{id: string; bundle: ReturnType<typeof heroCardBundle>}>();
  const importCards = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file || disabled) return;
    let bundle;
    try {
      bundle = file.size <= heroCardFileBytes && readHeroCardBundle(JSON.parse(await file.text()));
    } catch {
      bundle = null;
    }
    if (!bundle) {
      setError('invalid');
      return;
    }
    const previous = pending.current;
    const id = previous && JSON.stringify(previous.bundle) === JSON.stringify(bundle) ? previous.id : crypto.randomUUID();
    pending.current = {id, bundle};
    if (await action('import-heroes', {id, bundle})) {
      pending.current = undefined;
      setError(undefined);
    } else setError('failed');
  };
  return <section className="vtt-panel-section settings-file-list" data-vtt-section="files" aria-label={ru ? 'Файлы карты' : 'Map files'}>
    {children}
    <fieldset className="vtt-hero-card">
      <legend>{ru ? 'Карточки героев' : 'Hero cards'}</legend>
      {cards.map(card => <label className="vtt-hero-card__selection" key={card.id}>
        <input type="checkbox" checked={selected.includes(card.id)} onChange={event => {
          const checked = event.currentTarget.checked;
          setSelected(current => checked ? [...current, card.id] : current.filter(id => id !== card.id));
        }}/>{card.name}
      </label>)}
      <div className="controls">
        {cards.length>0&&<button type="button" className="secondary" disabled={!chosen.length || disabled} onClick={() =>
          download(new Blob([JSON.stringify(heroCardBundle(chosen))], {type:'application/json'}), 'hexcrawl-heroes.json')}>
          {ru ? 'Выгрузить карточки' : 'Export hero cards'}
        </button>}
        <button type="button" className="secondary" disabled={disabled} onClick={()=>fileInput.current?.click()}>{ru?'Загрузить карточки':'Import hero cards'}</button>
        <input ref={fileInput} hidden aria-label={ru?'Файл карточек':'Hero cards file'} type="file" disabled={disabled} accept="application/json,.json" onChange={event => void importCards(event)}/>
      </div>
      {error && <small role="alert">{error === 'invalid'
        ? (ru ? 'Файл карточек повреждён, слишком большой или имеет неподдерживаемую версию.'
          : 'The hero cards file is invalid, too large, or uses an unsupported version.')
        : (ru ? 'Не удалось применить файл. Сверьте карточки и подключение.'
          : 'Unable to apply the file. Check the hero cards and connection.')}</small>}
    </fieldset>
  </section>;
}
