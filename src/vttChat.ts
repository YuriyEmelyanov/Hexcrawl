import {crowManualResult,type CrowManualCheck,type CrowManualResult} from '../scripts/vtt-preview/crow-manual-check.mjs';
import {battleOpponentActionText,type BattleOpponentActionRecord} from '../scripts/vtt-preview/battle-opponent-action-text.mjs';
import {crowItemActivationText,type ItemActivation} from '../scripts/vtt-preview/crow-item-activation-text.mjs';
export type {CrowItemActivationRecord} from '../scripts/vtt-preview/crow-item-activation-text.mjs';
import {privateHistory, type PrivateRollEntry} from './vttPrivateHistory.ts';
import {hasInvalidInlineChatDice, parseChatDice, parseInlineChatDice, rollChatDice,
  type DiceRoll, type DiceRollGroup, type DiceSides} from './vttDice.ts';
import {createVttDiceTray, type DiceSelection} from './vttDiceTray.ts';
import {guestChatCapacity, guestChatEventId, guestChatRetentionMs} from './vttChatEvent.ts';
type ChatProfile = {role:string; number?:number; name?:string; color?:string};
type Point = {q:number; r:number};
type Step = {from:Point; to:Point; direction:number; road?:string; river?:boolean; crossing?:string};
type RestEvent = {kind: "start"|"finish"|"interrupt"|"roll"|"encounter"; text:{ru:string;en:string}};
type HistoryEvent = {id:string; kind:'movement'|'roll'; date?:string; actor?:ChatProfile;
  places:{q:number; r:number; names:string[]}[]} & ({steps:Step[]}
    | {rolls:DiceRoll[]; visibility:string; activation?:ItemActivation; opponentAction?:BattleOpponentActionRecord; restEvent?:RestEvent}
    | {reference:{formula:string; faces:number[]; text?:string; fallback?:'missing-row'|'card-unavailable'}; visibility:string});
type InlineRoll = DiceRoll & {start:number; end:number};
type ChatEvent = {sequence:number; role:string; kind:string; at:number; author?:ChatProfile; text?:string;
  crowTest?:CrowManualResult;formula?:string; groups?:DiceRollGroup[]; visibility?:string; total?:number; eventId?:string;
  count?:number; sides?:DiceSides; faces?:number[]; modifier?:number; steps?:Step[]; rolls?:InlineRoll[];
  activation?:ItemActivation; opponentAction?:BattleOpponentActionRecord; restEvent?:RestEvent; itemRolls?:DiceRoll[];
  referenceLabel?:'no-row'|'card-unavailable'};
type CachedChatEvent = ChatEvent & {stream?:string; receivedAt?:number; localId?:string;
  delivery?:'queued'|'accepted'|'unknown'};
type ChatCache = {cursor?:string; events:CachedChatEvent[]; streams?:string[]};
type ClientIdentity = {key:string; client:string};
type RoomRequest = (url:URL, init?:RequestInit) => Promise<Response>;
type ChatAction = {kind:'message'|'gm-message'; text:string} | {kind:'roll'|'gm-roll'; formula:string;crowTest?:CrowManualCheck};
type QueuedChat = {action:ChatAction; requestId:string; at:number; startedAt:number; uncertainStream?:string;
  delivered?:(response:Response)=>void|Promise<void>};
const colors = ['#9fcbff','#ffd080','#9be1bd','#f2a9ce','#d3c0ff','#ffae96'];

function chatStream(cursor: string) {
  return cursor.slice(0, cursor.lastIndexOf(':'));
}

function rollsDice(action: ChatAction) {
  return 'formula' in action || parseInlineChatDice(action.text).length > 0;
}

type ChatContinuity = 'complete' | 'unverified' | 'missing';

export function chatContinuity(after: string | undefined, latest: string, relayGap: boolean, events: CachedChatEvent[]): ChatContinuity {
  const unknown = relayGap ? 'unverified' : 'complete';
  if (!after || after === latest) return unknown;
  const stream = chatStream(after);
  // A new stream cannot prove where the previous stream ended. A replay of
  // every durable rest event does not establish that no unrelated chat was lost.
  if (!stream || chatStream(latest) !== stream) return unknown;
  const previousSequence = after.slice(stream.length + 1);
  const latestSequence = latest.slice(stream.length + 1);
  if (!/^\d+$/.test(previousSequence) || !/^\d+$/.test(latestSequence)) return unknown;
  const seen = Number(previousSequence);
  const end = Number(latestSequence);
  if (!Number.isSafeInteger(seen) || !Number.isSafeInteger(end) || end <= seen) return unknown;
  const unseen = end - seen;
  if (unseen > events.length) return 'missing';
  const available = new Set(events.filter(event => event.stream === stream && Number.isSafeInteger(event.sequence) &&
    event.sequence > seen && event.sequence <= end).map(event => event.sequence));
  return available.size !== unseen ? 'missing' : 'complete';
}

export function mergeChatContinuity(previous: ChatContinuity, current: ChatContinuity): ChatContinuity {
  // A later successful poll cannot erase a previously observed loss.
  // A confirmed missing interval takes precedence over an uncertain restart.
  return current === 'missing' || previous === 'complete' ? current : previous;
}

function observedStreams(cache: ChatCache) {
  return [...new Set([...(cache.streams ?? []), ...cache.events.flatMap(event => event.stream ? [event.stream] : []),
    ...(cache.cursor ? [chatStream(cache.cursor)] : [])])];
}

function mergeStreamOrder(stored: string[], observed: string[]) {
  const order = [...stored];
  for (const [index, stream] of observed.entries()) {
    if (order.includes(stream)) continue;
    const successor = observed.slice(index + 1).find(candidate => order.includes(candidate));
    if (successor) order.splice(order.indexOf(successor), 0, stream);
    else order.push(stream);
  }
  return order.slice(-150);
}

// History rows carry the same authoritative ID as a confirmed shared roll.
 // A late live receipt can leave that roll newer in the rendered feed while
 // its original timestamp qualifies for an older archive page. Never dedup
 // by formula or rendered text: distinct identical rolls must both survive.
export function excludeVisibleArchiveRows<T extends {id:string}>(rows:readonly T[], visibleIds:Iterable<string>): T[] {
  const seen = new Set(visibleIds);
  return rows.filter(row => {
    if (seen.has(row.id)) return false;
    seen.add(row.id);
    return true;
  });
}

function mergeChatHistory(events: CachedChatEvent[], order: string[]) {
  const local = new Map<string, CachedChatEvent>();
  const legacy = new Map<string, CachedChatEvent>();
  const streams = new Map<string, Map<number, CachedChatEvent>>();
  const confirmedKeys = new Set<string>();
  const confirmedIds = new Set<string>();
  for (const event of events) {
    if (event.localId) {
      local.set(event.localId, event);
      continue;
    }
    if (event.eventId) confirmedIds.add(event.eventId);
    const legacyKey = `${event.at}:${event.sequence}`;
    if (!event.stream) {
      if (!confirmedKeys.has(legacyKey)) legacy.set(legacyKey, event);
      continue;
    }
    confirmedKeys.add(legacyKey);
    legacy.delete(legacyKey);
    let stream = streams.get(event.stream);
    if (!stream) {
      stream = new Map();
      streams.set(event.stream, stream);
    }
    stream.set(event.sequence, event);
  }
  // Sequence is authoritative within a relay stream. Keep the order of
  // earlier streams and legacy history when a room's relay restarts.
  const streamIds = new Set([...order, ...streams.keys()]);
  const roomEvents = [...legacy.values(), ...Array.from(streamIds).flatMap(id =>
    Array.from(streams.get(id)?.values() ?? []).sort((a, b) => a.sequence - b.sequence))];
  const localRolls = [...local.values()].filter(event => !event.eventId || !confirmedIds.has(event.eventId))
    .sort((a, b) => a.at - b.at);
  const history: CachedChatEvent[] = [];
  let nextLocal = 0;
  for (const event of roomEvents) {
    while (nextLocal < localRolls.length && localRolls[nextLocal].at < (event.receivedAt ?? event.at)) {
      history.push(localRolls[nextLocal++]);
    }
    history.push(event);
  }
  return [...history, ...localRolls.slice(nextLocal)].slice(-150);
}

async function chatCacheKey(scope: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(scope));
  return 'hexcrawl-chat:' + Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2,'0')).join('');
}

export async function chatClientIdentity(scope: string, previousRoomScope?: string): Promise<ClientIdentity> {
  const key = await chatCacheKey(scope);
  let client: string = crypto.randomUUID();
  try {
    const stored = localStorage.getItem(key + ':client');
    if (stored && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(stored)) client = stored;
    localStorage.setItem(key + ':client', client);
  } catch { /* The current tab can still use its identity. */ }
  if (previousRoomScope) {
    try {
      if (!localStorage.getItem(key)) {
        const previous = JSON.parse(localStorage.getItem(await chatCacheKey(previousRoomScope)) ?? 'null') as ChatCache | null;
        const events = previous?.events.filter(event => (event.kind === 'message' || event.kind === 'roll') &&
          event.sequence > 0 && (event.visibility === undefined || event.visibility === 'public'));
        if (events?.length && !localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify({events}));
      }
    } catch { /* An unavailable old cache does not prevent connecting. */ }
  }
  return {key, client};
}

export type ChatDiceView = {audience: string; selection?: DiceSelection};
export type LiveChatNotice = {text:string; color?:string};

// A fresh, continuous relay response is the only source of battlefield notices.
// A restored cache, a reconnect/gap, offline replay, or a duplicate receipt
// must not look like a new event. The relay has already projected the audience.
export function freshChatEvents(after: string|undefined, cursor: string, events: ChatEvent[],
  previous: CachedChatEvent[], live: boolean, gap: boolean, authorityNow: number, master: boolean) {
  if (!live || !after || after === cursor || gap || chatStream(after) !== chatStream(cursor)) return [];
  const stream=chatStream(cursor);
  const start=Number(after.slice(stream.length+1)),end=Number(cursor.slice(stream.length+1));
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||end<=start)return [];
  const seen=new Set(previous.filter(event=>!event.localId).map(event=>event.eventId ?? `${event.stream ?? ''}:${event.sequence}`));
  return events.filter(event=>{
    if(!Number.isSafeInteger(event.sequence)||event.sequence<=start||event.sequence>end)return false;
    const id=event.eventId ?? `${stream}:${event.sequence}`;
    if (seen.has(id)) return false;
    seen.add(id);
    // Never present a GM-only private result to a guest, even if a future
    // relay mistakenly includes that entry. Player/GM messages are projected.
    if (!master && event.visibility==='gm' && event.role==='master') return false;
    return Number.isFinite(event.at) && event.at<=authorityNow+1000 && authorityNow-event.at<=10000;
  });
}
export function mountVttChat(host: HTMLElement, origin: string, headers: Record<string,string>,
  identity: Promise<ClientIdentity>, language: 'ru'|'en', master: boolean, roomRequest: RoomRequest,
  transportReady?: () => boolean, initialDice?: ChatDiceView, onLiveNotices?: (events:LiveChatNotice[])=>void, profileHost?: HTMLElement) {
  let ru = language === 'ru';
  const label = (r:string,e:string) => ru?r:e;
  const panel = document.createElement('details');
  panel.className = 'vtt-chat';
  panel.open = host.closest('[role=tabpanel]') !== null;
  panel.innerHTML = '<summary></summary><ol aria-live="polite"></ol><p role="status"></p><p data-chat-proposal-author hidden></p>' +
    '<form data-message><input name="message" maxlength="1000" required><select name="visibility"></select><button type="submit"></button></form>';
  host.append(panel);
  const get = <T extends HTMLElement>(selector:string) => panel.querySelector<T>(selector)!;
  get('summary').textContent = label('Чат', 'Chat');
  const log = get<HTMLOListElement>('ol');
  const status = get('p[role=status]');
  const proposal = get('[data-chat-proposal-author]');
  const message = get<HTMLFormElement>('[data-message]');
  // The profile is a personal settings surface, not part of the chat log or
  // composer. The master has a fixed sender identity and cannot edit it.
  const profile = document.createElement('form');
  profile.dataset.profile = '';
  profile.className = 'vtt-chat-profile';
  profile.hidden = true;
  profile.innerHTML = '<label><span data-profile-name-label></span><input name="name" maxlength="32"></label>' +
    '<label><span data-profile-color-label></span><select name="color"></select></label>' +
    '<button type="submit" class="secondary"></button><output role="status" data-profile-status></output>';
  if (!master) profileHost?.append(profile);
  const profileStatus = profile.querySelector<HTMLOutputElement>('[data-profile-status]')!;
  const input = get<HTMLInputElement>('[name=message]');
  const visibility = get<HTMLSelectElement>('[name=visibility]');
  const sendButton = get<HTMLButtonElement>('[data-message] button');
  const profileButton = profile.querySelector<HTMLButtonElement>('button')!;
  const name = profile.querySelector<HTMLInputElement>('[name=name]')!;
  const color = profile.querySelector<HTMLSelectElement>('[name=color]')!;
  input.setAttribute('aria-label', label('Сообщение','Message'));
  input.placeholder = label('Сообщение или бросок', 'Message or roll');
  function setupVisibility(select: HTMLSelectElement) {
    const audienceLabel = select === visibility ? label('Кто видит сообщение или бросок','Who sees the message or roll') : label('Кто видит бросок','Who sees the roll');
    select.setAttribute('aria-label', audienceLabel);
    select.title=audienceLabel;
    select.add(new Option(label('Всем','Everyone'), 'public'));
    if (!master) select.add(new Option(label('Только мне','Only me'), 'self'));
    select.add(new Option(master ? label('Только мне','Only me') : label('Мастеру и мне','GM and me'), 'gm'));
  }
  setupVisibility(visibility);
  name.setAttribute('aria-label',label('Имя игрока','Player name'));
  color.setAttribute('aria-label',label('Цвет игрока','Player color'));
  const colorNames = [['Голубой','Blue'],['Золотой','Gold'],['Зелёный','Green'],['Розовый','Pink'],['Сиреневый','Purple'],['Коралловый','Coral']];
  colors.forEach((value,i) => color.add(new Option(label(colorNames[i][0],colorNames[i][1]),value)));
  function labelProfile() {
    profile.setAttribute('aria-label',label('Профиль игрока','Player profile'));
    profile.querySelector('[data-profile-name-label]')!.textContent=label('Имя','Name');
    profile.querySelector('[data-profile-color-label]')!.textContent=label('Цвет','Color');
    profileButton.textContent = label('Сохранить','Save');
    profileButton.setAttribute('aria-label',label('Сохранить имя и цвет','Save name and color'));
  }
  labelProfile();
  const abort = new AbortController();
  let active = true;
  let connected = false;
  let lastLivePollAt = -Infinity;
  let canQueue = false;
  let canReplay = false;
  let busy = false;
  let profileBusy = false;
  let profileResult: ''|'saved'|'failed' = '';
  let profileEpoch = 0;
  let replaying = false;
  let storageFailed = false;
  let notice = '';
  let continuity: ChatContinuity = 'complete';
  let timer: ReturnType<typeof setTimeout>;
  let expiryTimer: ReturnType<typeof setTimeout> | undefined;
  // Only this open guest tab can send the queue. Persist the author's readable
  // history below, never the requests that would replay after a page reload.
  const outbox = new Map<string, QueuedChat>();
  let cache: ChatCache = {events:[]};
  let draftRecord: string | null = null;
  let key = '';
  let client = '';
  let signedProfile: ChatProfile | undefined;
  // One tray and one roll pipeline. The same DOM controls move into the
  // map popover while it is open and return to Chat when it closes.
  const diceHost = document.createElement('div');
  diceHost.id = 'vtt-dice-panel';
  diceHost.dataset.vttDiceHost = '';
  message.after(diceHost);
  if (initialDice) visibility.value = initialDice.audience;
  const diceResult = document.createElement('output');
  diceResult.dataset.vttDiceResult = '';
  const root=host.closest<HTMLElement>('.map-card,.vtt-room-card');
  const quickPanel=document.createElement('section');
  quickPanel.id='vtt-dice-widget-panel';quickPanel.className='vtt-dice-popover';
  quickPanel.dataset.vttDicePopover='';quickPanel.hidden=true;
  quickPanel.setAttribute('role','dialog');quickPanel.setAttribute('aria-modal','false');
  const quickBar=document.createElement('div');quickBar.className='vtt-dice-popover__bar';
  const quickVisibility=document.createElement('select');quickVisibility.name='visibility';quickVisibility.dataset.vttDiceAudience='';
  setupVisibility(quickVisibility);quickVisibility.value=visibility.value;
  const quickClose=document.createElement('button');quickClose.type='button';quickClose.className='secondary';quickClose.textContent='×';quickClose.dataset.vttDiceClose='';
  quickBar.append(quickVisibility,quickClose);quickPanel.append(quickBar);
  root?.append(quickPanel);
  const diceTray = createVttDiceTray({language, selection: initialDice?.selection,
    onRoll: (value,crowTest) => submitDice(value,undefined,true,crowTest,!quickPanel.hidden)});
  diceHost.append(diceTray,diceResult);
  let quickTimer:ReturnType<typeof setTimeout>|undefined;
  const quickToast=document.createElement('div');quickToast.className='vtt-dice-popup';quickToast.setAttribute('role','status');
  root?.append(quickToast);
  function widgetButton(){
    if(root?.hasAttribute('data-battle-open')) {
      const field=root.querySelector<HTMLButtonElement>('[data-battle-dice-widget]');
      if(field?.getClientRects().length)return field;
    }
    return root?.querySelector<HTMLButtonElement>('[data-vtt-dice-widget]');
  }
  function layoutQuick(){
    if(quickPanel.hidden||!root)return;
    const widget=widgetButton();
    if(!widget||widget.hidden||!widget.getClientRects().length){closeQuick(false);return;}
    const r=root.getBoundingClientRect(),w=widget.getBoundingClientRect(),rail=root.querySelector('.vtt-panel-header')?.getBoundingClientRect();
    const narrow=matchMedia('(max-width:900px)').matches;
    const viewport=root.querySelector(root.hasAttribute('data-battle-open')?'.battle-scene-board':'.map-viewport:not([hidden])')?.getBoundingClientRect();
    // The map and rail reserve space: never extend the dialog onto the tab
    // buttons, and keep it scrollable on a short phone.
    const bottom=Math.min(r.bottom,innerHeight,narrow&&rail?rail.top:r.bottom);
    const topLimit=Math.max(r.top,0);
    const mapLeft=!narrow&&viewport&&viewport.width>0?Math.max(r.left,viewport.left):r.left;
    const mapRight=!narrow&&viewport&&viewport.width>0?Math.min(r.right,viewport.right):r.right;
    const width=Math.min(352,Math.max(180,mapRight-mapLeft-12));
    let left=w.left-width-6,top=w.top;
    if(left<mapLeft+6){
      if(w.right+6+width<=mapRight-6)left=w.right+6;
      else {left=Math.max(mapLeft+6,Math.min(w.right-width,mapRight-width-6));top=w.bottom+4;}
    }
    // A very small visible map may have less room under the widget than
    // the popover requires. Anchor above it instead of covering the tab rail.
    if(top+80>bottom)top=topLimit+4;
    quickPanel.style.width=width+'px';
    quickPanel.style.left=Math.max(0,left-r.left)+'px';
    quickPanel.style.top=Math.max(0,top-r.top)+'px';
    quickPanel.style.maxHeight=Math.max(44,bottom-top-4)+'px';
  }
  function syncQuick(){
    const widget=widgetButton();
    quickPanel.dataset.vttChatCrows=host.dataset.vttChatCrows??'false';
    quickVisibility.value=visibility.value;
    quickPanel.setAttribute('aria-label',label('Кубики','Dice'));
    quickClose.setAttribute('aria-label',label('Закрыть кубики','Close dice'));
    quickClose.title=label('Закрыть кубики','Close dice');
    if(!widget){if(!quickPanel.hidden)closeQuick(false);return;}
    const caption=widget.querySelector('[data-dice-widget-caption]');
    const text=diceTray.formula()??label('Кубики','Dice');
    if(caption&&caption.textContent!==text)caption.textContent=text;
    widget.title=quickPanel.hidden?label('Открыть кубики','Open dice'):label('Закрыть кубики','Close dice');
    widget.setAttribute('aria-label',widget.title);
    widget.setAttribute('aria-controls',quickPanel.id);
    widget.setAttribute('aria-expanded',String(!quickPanel.hidden));
    widget.disabled=false;
    layoutQuick();
  }
  function openQuick(){
    const widget=widgetButton();if(!widget)return;
    quickPanel.hidden=false;
    quickPanel.append(diceTray);
    syncQuick();
    quickVisibility.focus({preventScroll:true});
  }
  function closeQuick(focus=true){
    if(quickPanel.hidden)return;
    quickPanel.hidden=true;
    diceHost.insertBefore(diceTray,diceResult);
    syncQuick();
    if(focus)widgetButton()?.focus({preventScroll:true});
  }
  function popup(text:string){
    if(!text)return;
    clearTimeout(quickTimer);quickToast.textContent=text;
    quickTimer=setTimeout(()=>{quickToast.textContent='';},6000);
  }
  quickVisibility.addEventListener('change',()=>{visibility.value=quickVisibility.value;saveDraft();statusUpdate();},{signal:abort.signal});
  quickClose.addEventListener('click',()=>closeQuick(),{signal:abort.signal});
  root?.addEventListener('click',event=>{
    const target=event.target as Element;
    if(target.closest('[data-vtt-dice-widget],[data-battle-dice-widget]')){
      if(quickPanel.hidden)openQuick();else closeQuick();
    }else if(target.closest('[data-vtt-tab]'))closeQuick(false);
  },{signal:abort.signal});
  root?.addEventListener('keydown',event=>{
    if(event.key!=='Escape'||quickPanel.hidden)return;
    event.preventDefault();event.stopPropagation();closeQuick();
  },{capture:true,signal:abort.signal});
  panel.addEventListener('click',()=>queueMicrotask(syncQuick),{signal:abort.signal});
  quickPanel.addEventListener('click',()=>queueMicrotask(syncQuick),{signal:abort.signal});
  const quickFit=new ResizeObserver(layoutQuick);
  if(root){quickFit.observe(root);const map=root.querySelector('.map-viewport');if(map)quickFit.observe(map);const battle=root.querySelector('.battle-scene-board');if(battle)quickFit.observe(battle);}
  window.addEventListener('resize',layoutQuick,{signal:abort.signal});
  const chatTab=host.closest<HTMLElement>('[role=tabpanel]');
  const quickTabObserver=new MutationObserver(()=>{if(chatTab&&!chatTab.hidden&&!quickPanel.hidden)closeQuick(false);});
  if(chatTab)quickTabObserver.observe(chatTab,{attributes:true,attributeFilter:['hidden']});


  const url = new URL('/state?view=chat', origin);
  const request = (target: URL, payload?: object, requestId: string | undefined = payload ? crypto.randomUUID() : undefined) => roomRequest(target, {
    headers:{...headers, 'x-vtt-chat-client':client, ...(payload && {'content-type':'application/json'})},
    ...(payload && {method:'POST', body:JSON.stringify({...payload, requestId})}),
    signal:abort.signal, cache:'no-store'
  });
  const actor = (who: ChatProfile | undefined, role?: string) =>
    who?.name || (role === 'system' ? label('Отряд','Party') : (who?.role ?? role) === 'master'
      ? label('Ведущий','GM') : label('Игрок','Player') + (who?.number ? ' ' + who.number : ''));
  const draftKey = () => key + ':draft';
  const canSend = () => connected && (transportReady?.() ?? true);

  function save() {
    // Delivery coverage includes events that the rolling history can evict.
    let availableEvents = cache.events;
    cache.events = cache.events.slice(-150);
    try {
      const raw = localStorage.getItem(key);
      const stored = raw ? JSON.parse(raw) as ChatCache : null;
      let resumeCursor = cache.cursor;
      if (stored && Array.isArray(stored.events)) {
        const order = mergeStreamOrder(observedStreams(stored), observedStreams(cache));
        availableEvents = [...stored.events, ...availableEvents];
        cache.events = mergeChatHistory(availableEvents, order);
        cache.streams = order;
        if (typeof stored.cursor === 'string') {
          const [instance, generation, sequence] = stored.cursor.split(':');
          const [currentInstance, currentGeneration, currentSequence] = cache.cursor?.split(':') ?? [];
          const storedStream = chatStream(stored.cursor);
          const currentStream = cache.cursor ? chatStream(cache.cursor) : '';
          if (!resumeCursor || order.indexOf(storedStream) > order.indexOf(currentStream) ||
            (instance === currentInstance && generation === currentGeneration &&
              Number(sequence) > Number(currentSequence))) resumeCursor = stored.cursor;
        }
      }
      // The shared snapshot can resume a new mount. An active tab keeps its
      // own cursor so the relay can tell it which part of its feed was missed.
      localStorage.setItem(key,JSON.stringify({...cache, cursor:resumeCursor}));
    } catch { storageFailed = true; }
    return availableEvents;
  }
  function looksLikeDice(value: string) {
    return /^[+\-\d\s]*d(?:\d+|f)[\d\s+dkhlf-]*$/i.test(value.trim());
  }
  function statusUpdate() {
    const selfReady = visibility.value === 'self' && Boolean(key);
    const messageIsRoll = looksLikeDice(input.value);
    const ready = canSend();
    diceTray?.setRollAvailable(!busy && (ready || canQueue || selfReady));
    syncQuick();
    sendButton.disabled = busy || (!ready && !canQueue && !selfReady);
    const sendLabel=messageIsRoll ? label('Бросить','Roll') : label('Отправить','Send');
    sendButton.title=sendLabel;sendButton.setAttribute('aria-label',sendLabel);
    if(sendButton.dataset.icon!==(messageIsRoll?'roll':'send')){
      sendButton.dataset.icon=messageIsRoll?'roll':'send';
      sendButton.innerHTML=messageIsRoll?'<img src="/workspace/dice.svg" alt="" aria-hidden="true">':
        '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="currentColor"><path d="M2 3 23 12 2 21l3.8-8L18 12 5.8 11 2 3Z"/></svg>';
    }
    visibility.title=visibility.selectedOptions[0]?.textContent??'';
    profileButton.disabled = busy || !ready;
    name.disabled = color.disabled = profileBusy;
    profileStatus.textContent = profileBusy ? label('Сохранение…','Saving…') :
      profileResult==='saved' ? label('Сохранено','Saved') :
      profileResult==='failed' ? label('Имя и цвет не сохранены. Повторите.','Name and color not saved. Try again.') :
      !ready ? label('Нет связи с мастером','GM unavailable') : '';
    const offline = canQueue ? label('Мастер не в сети','GM is offline') : label('Чат недоступен','Chat unavailable');
    status.textContent = [busy ? label('Отправка…','Sending…') : notice || (!ready ? offline : ''),
      continuity === 'missing' ? label('Часть событий пропущена','Some events were missed') :
        continuity === 'unverified' ? (ready ? label('Чат восстановлен; возможны пропуски','Chat restored; messages may be missing') :
          label('В истории чата возможны пропуски','Some chat history may be missing')) : '',
      storageFailed ? label('История доступна только в этой вкладке','History is available only in this tab') : ''].filter(Boolean).join(' · ');
  }
  function stepText(step: Step) {
    const dirs = ru ? ['В','СВ','СЗ','З','ЮЗ','ЮВ'] : ['E','NE','NW','W','SW','SE'];
    const crossing: Record<string,string> = {bridge:label('мост','bridge'), ford:label('брод','ford'), ferry:label('переправа','ferry')};
    return `(${step.from.q}, ${step.from.r}) → (${step.to.q}, ${step.to.r}) ${dirs[step.direction]}` +
      [step.road === 'road' ? label('по дороге','by road') : step.road === 'trail' ? label('по тропе','by trail') : '',
        step.river ? label('через реку','across a river') : '',step.crossing ? crossing[step.crossing] : '']
        .filter(Boolean).map(part=>' · '+part).join('');
  }
  function faceText(value: number, sides?: DiceSides) {
    return sides === 'F' ? ['−','0','+'][value+1] : String(value);
  }
  function audienceText(event: ChatEvent) {
    if(event.restEvent&&event.visibility==='gm')return label('Только мастер','GM only');
    if (event.visibility === 'self' || event.visibility === 'gm' && master && event.role === 'master') {
      return label('Только мне','Only me');
    }
    if (event.visibility === 'gm') return master ? label('Игроку и мастеру','Player and GM') : label('Мастеру и мне','GM and me');
    return '';
  }
  const itemActivationText=(action:ItemActivation,rolls:DiceRoll[])=>crowItemActivationText(action,rolls,ru?'ru':'en',rollText);
  function crowCheckEdgeText(c:CrowManualResult) {
    return c.level===2?label('Двойное преимущество','Double edge'):c.level===1?label('Преимущество','Edge'):c.level===-2?label('Двойная помеха','Double bane'):c.level===-1?label('Помеха','Bane'):'';
  }
  function crowCheckTierText(c:CrowManualResult) {
    return label('Ступень','Tier')+' '+['','I','II','III'][c.tier]+(c.doom?' · '+label('Рок','Doom'):c.critical?' · '+label('Крит','Critical'):'');
  }
  function rollText(event: Pick<ChatEvent, 'formula'|'groups'|'faces'|'sides'|'count'|'modifier'|'total'|'crowTest'>) {
    if (!event.groups) {
      const faces = event.faces?.map(value => faceText(value, event.sides)).join(', ');
      const mod = event.modifier ? (event.modifier > 0 ? '+' : '') + event.modifier : '';
      return `${event.count}d${event.sides}${mod}: ${faces} = ${event.total}`;
    }
    const groups = event.groups.map(({sign, sides, faces, kept}, groupIndex) => {
      const values = faces.map((value, index) => {
        const face = faceText(value, sides);
        return kept && !kept.includes(index) ? `(${face})` : face;
      }).join(', ');
      return (sign < 0 ? (groupIndex ? ' − ' : '−') : groupIndex ? ' + ' : '') + values;
    }).join('');
    const c=event.crowTest;
    return `${event.formula}: ${groups} = ${event.total}`+(c?' · '+[crowCheckTierText(c),crowCheckEdgeText(c)].filter(Boolean).join(' · '):'');
  }
  function appendMessage(row: HTMLLIElement, event: ChatEvent) {
    const text = event.text ?? '';
    let start = 0;
    for (const roll of event.rolls ?? []) {
      if (!Number.isInteger(roll.start) || !Number.isInteger(roll.end) || roll.start < start || roll.end <= roll.start || roll.end > text.length) continue;
      const badge = document.createElement('span');
      badge.dataset.vttInlineRoll = '';
      badge.textContent = `${text.slice(roll.start, roll.end).trim()} = ${roll.total}`;
      badge.title = rollText(roll);
      row.append(text.slice(start, roll.start), badge);
      start = roll.end;
    }
    row.append(text.slice(start));
  }
  let archive:ReturnType<typeof privateHistory> | undefined;
  let oldest:PrivateRollEntry | undefined;
  let reading = false;
  let historyVersion: number | undefined;
  let historyCursor: string | null = null;
  let readGeneration = 0;
  let hasPrivateRolls = false;
  let liveScroll = 0;
  const historyButton = document.createElement('button');
  historyButton.type = 'button';
  historyButton.dataset.gameHistory = '';
  historyButton.hidden = true;
  const historyHeader = document.createElement('div');
  historyHeader.className = 'vtt-history-header';
  historyHeader.hidden = true;
  let lastScrollTop = 0;
  let hasEarlier = true;
  let livePrefix = 0;
  let liveUntil: number | undefined;
  let pendingFeed = false;
  let searchFocused = false;
  log.tabIndex = 0;
  const historyKind = document.createElement('select');
  historyKind.setAttribute('aria-label', label('Тип событий', 'Event type'));
  historyKind.hidden = true;
  historyKind.add(new Option(label('Все события', 'All events'), 'all'));
  historyKind.add(new Option(label('Перемещения', 'Movement'), 'movement'));
  historyKind.add(new Option(label('Броски в чате', 'Chat rolls'), 'roll'));
  const privateOption = new Option(label('Личные броски', 'Private rolls'), 'private');
  historyKind.add(privateOption);
  const query = document.createElement('input');
  query.type = 'search';
  query.maxLength = 120;
  query.placeholder = label('Поиск в чате','Search chat');
  query.setAttribute('aria-label',query.placeholder);
  query.autocomplete = 'off';
  query.enterKeyHint = 'search';
  const scope = document.createElement('label');
  scope.className = 'vtt-history-scope';
  scope.append(historyKind);
  const historyStatus = document.createElement('div');
  historyStatus.className = 'vtt-history-status';
  historyStatus.setAttribute('role','status');
  historyHeader.append(query,scope,historyButton);
  log.before(historyHeader,historyStatus);
  // Fit the list to the user's resized panel. Keep the composer in view
  // even when a reconnect notice or archive navigation occupies a row.
  const sidebar = host.closest<HTMLElement>('.side-panel');
  const workspace = sidebar?.closest<HTMLElement>('[data-workspace-panel]');
  const toolbar = host.closest<HTMLElement>('.map-toolbar');
  // A mobile keyboard may pan the visual viewport without resizing the page.
  // Reserve the covered area until the viewport recovers, including the
  // pointerdown-to-click interval when focus moves to Send.
  function fitViewport() {
    const view = window.visualViewport;
    if (!workspace || !view) return;
    const covered = workspace.getBoundingClientRect().bottom - view.offsetTop - view.height;
    workspace.toggleAttribute('data-chat-compact-map', view.scale === 1 && view.width >= 480 && view.height < 270 && view.width > view.height);
    if (view.scale === 1 && covered > 1 && panel.clientHeight) {
      workspace.style.setProperty('--chat-covered', Math.ceil(covered) + 'px');
      workspace.style.setProperty('--chat-visible', Math.floor(view.height) + 'px');
    } else {
      workspace.style.removeProperty('--chat-covered');
      workspace.style.removeProperty('--chat-visible');
    }
    revealComposer();
  }
  // Scroll only the panel, never the map or the page, when the keyboard
  // reduces the space available to the focused composer.
  function revealComposer() {
    if (!sidebar || document.activeElement !== input || !message.clientHeight) return;
    const bounds = sidebar.getBoundingClientRect();
    const viewport = window.visualViewport;
    const bottom = Math.min(bounds.bottom, viewport ? viewport.offsetTop + viewport.height : innerHeight);
    const rect = message.getBoundingClientRect();
    if (rect.bottom > bottom && rect.height <= bottom - bounds.top) {
      sidebar.scrollTop += Math.ceil(rect.bottom - bottom);
    }
  }
  input.addEventListener('focus', fitViewport);
  window.visualViewport?.addEventListener('resize', fitViewport);
  window.visualViewport?.addEventListener('scroll', fitViewport);
  const fit = new ResizeObserver(()=>{
    if (!sidebar || !panel.clientHeight) return;
    const atBottom = log.scrollHeight - log.clientHeight - log.scrollTop <= 2;
    const listBounds = log.getBoundingClientRect();
    // Reserve all actual content below the history (composer, status,
    // panel and toolbar padding). Use the user's *current* panel height, not
    // a viewport fraction: a large desktop or resized mobile panel should
    // show its whole available history while the composer stays accessible.
    const bottom = sidebar.getBoundingClientRect().top + sidebar.clientHeight;
    const trailing = (toolbar ?? panel).getBoundingClientRect().bottom - listBounds.bottom;
    const height = Math.max(36,Math.floor(bottom - listBounds.top - sidebar.scrollTop - trailing));
    log.style.maxHeight = 'none';
    log.style.height = height + 'px';
    if (!reading && atBottom) log.scrollTop = log.scrollHeight;
    revealComposer();
  });
  if (sidebar) {
    for (const element of [sidebar, panel, toolbar, diceHost, message, status, historyHeader, historyStatus]) {
      if (element) fit.observe(element);
    }
  }
  historyButton.title = label('В чат','Back to chat');
  historyButton.setAttribute('aria-label',historyButton.title);
  historyButton.textContent = '×';
  function failedArchive() {
    storageFailed = true;
    statusUpdate();
  }
  function updateHistoryControls() {
    historyHeader.hidden = !hasPrivateRolls && historyVersion === undefined;
    for (const option of historyKind.options) if (option !== privateOption) option.disabled = historyVersion === undefined;
    privateOption.hidden = privateOption.disabled = !hasPrivateRolls;
    const searching = reading || searchFocused;
    historyButton.hidden = !searching;
    historyKind.hidden = !searching || historyVersion === undefined;
    scope.hidden = historyKind.hidden;
    scope.title = historyKind.selectedOptions[0]?.text ?? '';
    scope.classList.toggle('is-filtered',historyKind.value !== 'all');
    scope.dataset.caption = historyKind.value === 'private' ? label('Личные','Private') :
      historyKind.value === 'movement' ? label('Путь','Route') : label('Броски','Rolls');
    panel.classList.toggle('is-reading',reading);

  }
  function showRows(rows: HTMLLIElement[], more: boolean, previousHeight: number) {
    historyStatus.replaceChildren();
    if (reading && !rows.length && !log.children.length) {
      historyStatus.textContent = activeQuery ? label('Совпадений нет','No matches') : label('История пуста','No history yet');
    } else log.prepend(...rows);
    log.scrollTop = !previousHeight && rows.length <= 2 ? 0 : log.scrollHeight - previousHeight;
    lastScrollTop = log.scrollTop;
    hasEarlier = more;
  }
  let activeQuery = '';
  let searchTimer: ReturnType<typeof setTimeout> | undefined;
  function startReading() {
    if (reading) return;
    liveScroll = log.scrollTop;
    if (livePrefix) {
      const firstLive = log.children[livePrefix];
      const firstRow = log.firstElementChild;
      liveScroll = firstLive && firstRow
        ? Math.max(0,liveScroll - (firstLive.getBoundingClientRect().top - firstRow.getBoundingClientRect().top))
        : 0;
    }
    livePrefix = 0;
    reading = true;
    historyKind.value = historyVersion === undefined ? 'private' : 'all';
    updateHistoryControls();
  }
  historyHeader.addEventListener('focusin',()=>{
    searchFocused = true;
    updateHistoryControls();
  });
  historyHeader.addEventListener('focusout',event=>{
    if (event.relatedTarget instanceof Node && historyHeader.contains(event.relatedTarget)) return;
    searchFocused = false;
    updateHistoryControls();
  });
  function searchNow() {
    clearTimeout(searchTimer);
    activeQuery = query.value.trim();
    startReading();
    void showPage(true);
  }
  query.addEventListener('input', event => {
    clearTimeout(searchTimer);
    ++readGeneration;
    if ((event as InputEvent).isComposing) return;
    if (!query.value.trim()) return closeHistory();
    startReading();
    hasEarlier = false;
    historyStatus.replaceChildren();
    log.replaceChildren();
    log.setAttribute('aria-busy','true');
    searchTimer = setTimeout(searchNow,180);
  });
  query.addEventListener('keydown', event => {
    if (event.isComposing || !['Escape','Enter'].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Escape') {
      closeHistory();
      query.blur();
    } else {
      searchNow();
      query.blur();
    }
  });
  async function showPage(reset = false) {
    const generation = reset ? ++readGeneration : readGeneration;
    const kind = reading ? historyKind.value : 'all';
    if (reset) {
      oldest = undefined;
      historyCursor = null;
      log.replaceChildren();
      hasEarlier = false;
    }

    log.setAttribute('aria-busy','true');
    if (reset) historyStatus.textContent = label('Загружаем историю…','Loading history…');
    try {
      // Read the anchor after the request so continued scrolling is respected.
      const distance = () => reset ? 0 : log.scrollHeight - log.scrollTop;
      if (kind === 'private' && archive) {
        const pattern = activeQuery.toLowerCase();
        const {rows,more} = await archive.page(oldest,entry =>
          !pattern || entry.rolls.some(roll=>rollText(roll).toLowerCase().includes(pattern)));
        if (!active || generation !== readGeneration) return;
        oldest = rows[0] ?? oldest;
        showRows(rows.map(entry=>{
          const row = document.createElement('li');
          row.textContent = entry.rolls.map(rollText).join(' · ');
          return row;
        }),more,distance());
      } else {
        const target = new URL('/state?view=game-history',origin);
        target.searchParams.set('kind',kind);
        target.searchParams.set('lang',ru ? 'ru' : 'en');
        target.searchParams.set('field','any');
        if (activeQuery) {
          target.searchParams.set('query',activeQuery);
        }
        if (!reading) {
          if (Number.isSafeInteger(liveUntil)) target.searchParams.set('until',String(liveUntil));
        }
        if (historyCursor) target.searchParams.set('after',historyCursor);
        const response = await request(target);
        if (!response.ok) throw Error();
        const page = await response.json() as {rows:HistoryEvent[]; before:string|null};
        if (!active || generation !== readGeneration) return;
        historyCursor = page.before;
        const visibleIds = Array.from(log.children).flatMap(node => {
          const row = node as HTMLElement;
          return [row.dataset.chatHistoryId,row.dataset.chatScrollKey].filter((id):id is string=>Boolean(id));
        });
        // The cursor still advances even when a row was already in the feed.
        // Never skip an independently rolled event with the same formula.
        const newRows = reading ? page.rows : excludeVisibleArchiveRows(page.rows,visibleIds);
        const results = newRows.reverse().map(event=>{
          const row = document.createElement('li');
          row.dataset.chatHistoryId = event.id;
          const names = [...new Set(event.places.flatMap(place => place.names))].join(', ');
          const who = event.actor ? actor(event.actor) : '';
          if ('steps' in event && event.steps.length > 1) {
            const start = event.steps[0].from;
            const finish = event.steps[event.steps.length - 1].to;
            const route = `(${start.q}, ${start.r}) → (${finish.q}, ${finish.r})`;
            const details = document.createElement('details');
            details.className = 'vtt-chat-route';
            const summary = document.createElement('summary');
            summary.textContent = [event.date,who,route,names].filter(Boolean).join(' · ');
            const steps = document.createElement('ol');
            for (const step of event.steps) {
              const item = document.createElement('li');
              item.textContent = stepText(step);
              steps.append(item);
            }
            details.append(summary,steps);
            row.append(details);
          } else {
            let content;
            if ('steps' in event) content = event.steps.map(stepText).join('');
            else {
              if ('reference' in event) {
                const {formula,faces,text,fallback} = event.reference;
                const draw = faces.length ? (formula ? formula + ': ' : '') + faces.join(', ') : '';
                const result = text ?? (fallback === 'missing-row' ? label('Нет строки','No matching row')
                  : label('Карточка недоступна','Card unavailable'));
                content = [label('Таблица','Table'),draw,result].filter(Boolean).join(' · ');
              } else content = event.restEvent ? [event.restEvent.text[ru?'ru':'en'],...event.rolls.map(rollText)].join(' · ') : event.activation ? itemActivationText(event.activation,event.rolls) :
                event.opponentAction ? battleOpponentActionText(event.opponentAction,event.rolls,ru?'ru':'en',rollText) : event.rolls.map(rollText).join(' · ');
              if (event.visibility === 'gm') content += ' · ' + label('Закрытый','Private');
            }
            row.textContent = [event.date,('activation' in event&&event.activation)||('opponentAction' in event&&event.opponentAction)?undefined:who,content,names].filter(Boolean).join(' · ');
          }
          return row;
        });
        // Prose lives only in this identity's rolling chat. Never copy it into the archive.
        if (reset && kind === 'all' && activeQuery) {
          const pattern = activeQuery.normalize('NFC').toLowerCase();
          for (const event of cache.events) {
            if (event.kind !== 'message' || !event.text) continue;
            const author = actor(event.author,event.role);
            // Shared inline rolls already have a durable, audience-filtered result.
            if (event.rolls?.length && event.visibility !== 'self' &&
                event.rolls.some(roll=>roll.formula.toLowerCase().includes(pattern))) continue;
            if (!event.text.normalize('NFC').toLowerCase().includes(pattern) &&
                (event.rolls?.length || !author.normalize('NFC').toLowerCase().includes(pattern))) continue;
            const row = document.createElement('li');
            appendEvent(row,event);
            results.push(row);
          }
        }
        if (!reading) livePrefix += results.length;
        showRows(results,Boolean(historyCursor),distance());
      }
    } catch {
      if (generation !== readGeneration) return;
      historyStatus.textContent = label('История недоступна','History unavailable');
      if (kind === 'private') failedArchive();
    } finally {
      if (generation === readGeneration) {
        log.removeAttribute('aria-busy');
      }
    }
  }
  function closeHistory() {
    clearTimeout(searchTimer);
    query.value = activeQuery = '';
    searchFocused = false;
    historyKind.value = 'all';
    if (!reading) return updateHistoryControls();
    readGeneration++;
    reading = false;
    oldest = undefined;
    hasEarlier = true;
    historyCursor = null;
    log.removeAttribute('aria-busy');
    historyStatus.replaceChildren();
    updateHistoryControls();
    render();
    log.scrollTop = liveScroll;
    lastScrollTop = log.scrollTop;
  }
  historyButton.onclick = closeHistory;
  // Wheel, touch and keyboard also work when the current page is too short to scroll.
  function loadEarlier() {
    if (!active || !hasEarlier || log.scrollTop > 1 || log.hasAttribute('aria-busy') ||
        (!reading && historyVersion === undefined)) return;
    void showPage();
  }
  log.addEventListener('scroll',()=>{
    const upward = log.scrollTop < lastScrollTop;
    lastScrollTop = log.scrollTop;
    if (!reading && pendingFeed && log.scrollHeight - log.clientHeight - log.scrollTop <= 2) {
      render();
    } else if (upward) loadEarlier();
  });
  log.addEventListener('wheel',event=>{ if (event.deltaY < 0) loadEarlier(); },{passive:true});
  log.addEventListener('keydown',event=>{
    if (['ArrowUp','PageUp','Home'].includes(event.key)) loadEarlier();
  });
  let touchStart = 0;
  log.addEventListener('touchstart',event=>{ touchStart = event.touches[0].clientY; },{passive:true});
  log.addEventListener('touchmove',event=>{
    if (event.touches[0].clientY > touchStart + 10) loadEarlier();
  },{passive:true});
  historyKind.onchange = ()=>{
    const selected = historyKind.value;
    startReading();
    historyKind.value = selected;
    clearTimeout(searchTimer);
    activeQuery = query.value.trim();
    updateHistoryControls();
    void showPage(true);
  };
  // Shared text and audience presentation for the full chat and its short
  // battlefield preview. The latter omits only the detailed dice faces;
  // the action's actual result/tier remains the same canonical text.
  function appendEvent(row: HTMLLIElement, event: CachedChatEvent, compact=false) {
    if (!compact) {
      row.dataset.chatKind=event.role==='system'?'system':event.kind;
      if(event.visibility==='gm'||event.visibility==='self')row.dataset.chatAudience='private';
      if(Number.isFinite(event.at))row.title=new Date(event.at).toLocaleString(ru?'ru-RU':'en-GB',{dateStyle:'short',timeStyle:'short'});
    }
    const author = document.createElement('strong');
    author.textContent = actor(event.author,event.role);
    if (event.author?.color && colors.includes(event.author.color)) author.style.color = event.author.color;
    if(!event.activation&&!event.opponentAction)row.append(author, ': ');
    if(event.restEvent)row.append([event.restEvent.text[ru?'ru':'en'],...(event.itemRolls??[]).map(rollText)].join(' · '));
    else if(event.activation)row.append(itemActivationText(event.activation,compact?[]:event.itemRolls??[]));
    else if(event.opponentAction)row.append(battleOpponentActionText(event.opponentAction,compact?[]:event.itemRolls??[],ru?'ru':'en',rollText));
    else if(event.kind==='roll'&&event.crowTest&&!compact) {
      const c=event.crowTest, card=document.createElement('span'),tier=document.createElement('strong'),detail=document.createElement('small');
      card.className='vtt-crows-check-card';card.dataset.crowTier=String(c.tier);
      tier.textContent=crowCheckTierText(c);
      detail.textContent=[rollText({...event,crowTest:undefined}),crowCheckEdgeText(c)].filter(Boolean).join(' · ');
      const icon=document.createElement('img');icon.src='/workspace/dice.svg';icon.alt='';icon.setAttribute('aria-hidden','true');card.append(icon,tier,detail);row.append(card);
    }
    else if (event.kind === 'roll') {
      const value=event.delivery && event.total === undefined ? event.formula ?? '' :
        compact && !event.crowTest && event.formula && event.total!==undefined ? `${event.formula} = ${event.total}` : rollText(event);
      if(!compact&&event.total!==undefined){const result=document.createElement('span');result.className='vtt-chat-roll-chip';result.textContent=value;row.append(result);}
      else row.append(value);
    }
    else if (event.kind === 'movement') row.append(event.steps?.map(stepText).join(' / ') ?? '');
    else if (event.kind === 'reference') {
      const value = event.faces?.join(' → ');
      const text = event.text ?? (event.referenceLabel === 'no-row' ? label('Нет строки','No matching row')
        : label('Карточка недоступна','Card unavailable'));
      row.append(value ? value + ' · ' + text : text);
    } else appendMessage(row,event);
    const audience = audienceText(event);
    if (audience) {
      if(compact)row.append(' · '+audience);
      else {const badge=document.createElement('span');badge.className='vtt-chat-private-badge';badge.textContent=' · '+audience;row.append(badge);}
    }
  }
  function publishNotices(events: ChatEvent[]) {
    if (!onLiveNotices || !events.length) return;
    const notices=events.flatMap(event=>{
      const row=document.createElement('li');
      appendEvent(row,event,true);
      const text=row.textContent?.trim();
      return text ? [{text,color:event.author?.color&&colors.includes(event.author.color)?event.author.color:undefined}] : [];
    });
    if (notices.length) onLiveNotices(notices);
  }
  function render() {
    if (reading) return;
    const previousTop = log.scrollTop;
    const following = !log.clientHeight || log.scrollHeight - previousTop - log.clientHeight <= 4;
    const logTop = log.getBoundingClientRect().top;
    const anchor = following ? undefined : Array.from(log.children).find(row =>
      row.getBoundingClientRect().bottom > logTop) as HTMLElement | undefined;
    const anchorOffset = anchor ? anchor.getBoundingClientRect().top - logTop : 0;
    ++readGeneration;
    pendingFeed = false;
    liveUntil = cache.events[0]?.at;
    historyCursor = null;
    livePrefix = 0;
    hasEarlier = true;
    log.removeAttribute('aria-busy');
    historyStatus.replaceChildren();
    const confirmedIds = new Set(cache.events.flatMap(event => !event.localId && event.eventId ? [event.eventId] : []));
    const visibleIds = new Set<string>();
    const rows = cache.events.flatMap(event => {
      if (event.eventId) {
        if (visibleIds.has(event.eventId) || event.localId && confirmedIds.has(event.eventId)) return [];
        visibleIds.add(event.eventId);
      }
      const row = document.createElement('li');
      row.dataset.chatScrollKey = event.eventId ?? event.localId ?? (event.stream ?? '') + ':' + event.sequence;
      appendEvent(row,event);
      if (event.delivery === 'queued') {
        row.append(' · ' + (event.eventId && outbox.has(event.eventId)
          ? label('Ожидает мастера','Waiting for the GM') : label('Не доставлено','Not delivered')));
      }
      if (event.delivery === 'unknown') row.append(' · ' + label('Доставка не подтверждена','Delivery unconfirmed'));
      return row;
    });
    log.replaceChildren(...rows);
    if (following) log.scrollTop = log.scrollHeight;
    else {
      const restored = rows.find(row=>row.dataset.chatScrollKey === anchor?.dataset.chatScrollKey);
      log.scrollTop = restored ? log.scrollTop + restored.getBoundingClientRect().top - logTop - anchorOffset : previousTop;
    }
    lastScrollTop = log.scrollTop;
  }
  async function poll() {
    if (!active) return;
    try {
      const target = new URL(url);
      const after = cache.cursor;
      if (after) target.searchParams.set('after',after);
      const profileAtRequest=profileEpoch;
      const response = await request(target);
      if (response.status === 404) {
        canQueue = canReplay = false;
        if (reading && historyKind.value !== 'private') closeHistory();
        historyVersion = undefined;
        updateHistoryControls();
        outbox.clear();
        scheduleExpiry();
        render();
      }
      if (!response.ok) throw Error();
      const next = await response.json() as {cursor:string; events:ChatEvent[]; gap:boolean; profile?:ChatProfile;
        proposalAuthor?:ChatProfile; guestChatClock?:number; movementHistoryRevision?:number};
      if (!active) return;
      const received=performance.now();
      const liveNotices=onLiveNotices?freshChatEvents(after,next.cursor,next.events,cache.events,
        connected && document.visibilityState==='visible' && received-lastLivePollAt<=5000 && (transportReady?.()??true),
        next.gap,next.guestChatClock??Date.now(),master):[];
      lastLivePollAt=received;
      connected = true;
      if (Number.isSafeInteger(next.movementHistoryRevision) && next.movementHistoryRevision !== historyVersion) {
        historyVersion = next.movementHistoryRevision;
        updateHistoryControls();
        if (reading && historyKind.value !== 'private') void showPage(true);
        if (!reading && (livePrefix || log.hasAttribute('aria-busy'))) render();
      }
      const masterClock = next.guestChatClock;
      canReplay = !master && Number.isSafeInteger(masterClock);
      canQueue ||= canReplay;
      let availableEvents = cache.events;
      if (cache.cursor !== next.cursor) {
        const stream = chatStream(next.cursor);
        const receivedAt = Date.now();
        cache.cursor = next.cursor;
        for (const event of next.events) if (event.eventId) outbox.delete(event.eventId);
        cache.events = [...cache.events, ...next.events.map(event => ({...event, stream, receivedAt}))];
        cache.streams = observedStreams(cache).slice(-150);
        availableEvents = save();
        scheduleExpiry();
        // Keep the visible page and its time boundary stable during incoming
        // chat. Permission revisions above always invalidate the old rows.
        if (!reading && (livePrefix || log.hasAttribute('aria-busy')) &&
            log.scrollHeight - log.clientHeight - log.scrollTop > 2) pendingFeed = true;
        else render();
      }
      continuity = mergeChatContinuity(continuity,chatContinuity(after, next.cursor, next.gap, availableEvents));
      // Notices are independent of history scrolling/search and are never
      // sourced from cached rows or a local queued roll.
      try {publishNotices(liveNotices);} catch { /* A preview cannot disrupt chat delivery. */ }
      if (!master && next.profile && profileAtRequest===profileEpoch) {
        profile.hidden = false;
        if (!signedProfile) {
          name.value = next.profile.name ?? '';
          name.placeholder = actor(next.profile);
          color.value = next.profile.color ?? colors[0];
        }
        signedProfile = next.profile;
      }
      proposal.hidden = !next.proposalAuthor;
      proposal.textContent = next.proposalAuthor ? label('Маршрут предложил: ','Route proposed by: ') + actor(next.proposalAuthor) : '';
      proposal.style.color = next.proposalAuthor?.color ?? '';
      if (canReplay && masterClock !== undefined && outbox.size) void replayChat(masterClock, performance.now());
    } catch { connected = false; }
    if (!active) return;
    statusUpdate();
    timer = setTimeout(poll, 800);
  }

  function age(entry: QueuedChat) {
    return Math.max(0, Date.now() - entry.at, Math.floor(performance.now() - entry.startedAt));
  }
  function scheduleExpiry() {
    clearTimeout(expiryTimer);
    if (!outbox.size) return;
    const remaining = Math.min(...Array.from(outbox.values(), entry => guestChatRetentionMs - age(entry)));
    expiryTimer = setTimeout(() => {
      for (const [id, entry] of outbox) if (age(entry) >= guestChatRetentionMs) outbox.delete(id);
      render();
      scheduleExpiry();
    }, Math.max(remaining, 1));
  }
  async function queueChat(entry: QueuedChat) {
    const eventId = await guestChatEventId(client, entry.requestId);
    if (!active) return;
    if (age(entry) < guestChatRetentionMs) {
      if (outbox.size === guestChatCapacity) outbox.delete(outbox.keys().next().value!);
      outbox.set(eventId, entry);
    }
    const queuedPayload='formula' in entry.action?{formula:entry.action.formula}:{text:entry.action.text};
    cache.events.push({...queuedPayload, kind:'text' in entry.action ? 'message' : 'roll', role:'player',
      visibility:entry.action.kind.startsWith('gm-') ? 'gm' : 'public', author:signedProfile,
      sequence:0, localId:eventId, eventId, at:entry.at, delivery:'queued'});
    save();
    render();
    scheduleExpiry();
  }
  async function replayChat(masterClock: number, clockReceivedAt: number) {
    if (replaying) return;
    replaying = true;
    try {
      for (const [id, entry] of outbox) {
        if (!active || !canReplay || !canSend()) break;
        const queuedAgeMs = age(entry);
        if (queuedAgeMs >= guestChatRetentionMs) { outbox.delete(id); continue; }
        const stream = chatStream(cache.cursor ?? '');
        // A restarted authority cannot prove that a roll with a lost ACK was
        // never accepted. Retry rolls only against the same receipt stream.
        if (entry.uncertainStream !== undefined && entry.uncertainStream !== stream) {
          outbox.delete(id);
          const local = cache.events.find(event => event.localId === id);
          if (local) { local.delivery = 'unknown'; save(); }
          continue;
        }
        // The reply's timestamp predates receipt, so this deadline is conservative
        // even with different device clocks or a delayed send to the room.
        const replayDeadline = masterClock + Math.floor(performance.now() - clockReceivedAt) + guestChatRetentionMs - queuedAgeMs;
        const response = await request(url, {kind:'guest-chat-replay', queuedAgeMs, replayDeadline, action:entry.action}, entry.requestId)
          .catch(error => {
            if (rollsDice(entry.action)) entry.uncertainStream = stream;
            throw error;
          });
        if (!active) return;
        if (response.status === 404) {
          canQueue = canReplay = false;
          outbox.clear();
          break;
        }
        if (!response.ok && response.status !== 400) { connected = false; break; }
        outbox.delete(id);
        if (response.ok) {
          const local = cache.events.find(event => event.localId === id);
          if (local) { local.delivery = 'accepted'; save(); }
          await entry.delivered?.(response);
        }
      }
    } catch { connected = false; }
    finally {
      replaying = false;
      if (active) { scheduleExpiry(); render(); statusUpdate(); }
    }
  }

  async function send(payload: object, accepted?: (response: Response) => void | Promise<void>,
    deferred?: {action:ChatAction; queued:()=>void; delivered?:QueuedChat['delivered']}) {
    const entry:QueuedChat|false|undefined = canQueue && deferred && {action:deferred.action, requestId:crypto.randomUUID(),
      at:Date.now(), startedAt:performance.now(), delivered:deferred.delivered};
    if (busy || (!canSend() && !entry)) return;
    if (payload !== null && 'kind' in payload && payload.kind !== 'profile') {
      if (reading) closeHistory();
      if (livePrefix || pendingFeed) render();
    }
    busy = true;
    notice = '';
    statusUpdate();
    let response:Response | undefined;
    const stream = chatStream(cache.cursor ?? '');
    const defer = async (item: QueuedChat) => {
      connected = false;
      await queueChat(item);
      if (active) deferred?.queued();
    };
    try {
      if (entry && !canSend()) { await defer(entry); return; }
      response = await request(url,payload,entry ? entry.requestId : undefined);
      if (!active) return;
      if (response.ok) await accepted?.(response);
      else if (entry && response.status === 503) await defer(entry);
      else notice = response.status === 400 ? label('Проверьте введённое значение','Check the entered value')
        : label('Действие не подтверждено','Action not confirmed');
    } catch {
      if (active && entry && !response) {
        if (rollsDice(entry.action)) entry.uncertainStream = stream;
        await defer(entry);
      }
      else notice = label('Результат неизвестен. Проверьте ленту.','Result unknown. Check the feed.');
    } finally { busy = false; statusUpdate(); }
  }
  function submit(form: HTMLFormElement, action: () => void) {
    form.addEventListener('submit',event=>{event.preventDefault();action();});
  }
  function saveDraft() {
    draftRecord = JSON.stringify({text: input.value, audience: visibility.value, id: crypto.randomUUID()});
    if (!key) return;
    try { localStorage.setItem(draftKey(), draftRecord); } catch { storageFailed = true; }
  }

  function saveLocalRoll(payload: Pick<ChatEvent,'kind'|'text'|'rolls'|'formula'|'groups'|'total'|'crowTest'>) {
    if (reading) closeHistory();
    const at = Date.now(), localId = crypto.randomUUID();
    const rolls = payload.rolls ?? (payload.formula && payload.groups && payload.total !== undefined
      ? [{formula:payload.formula, groups:payload.groups, total:payload.total,...(payload.crowTest&&{crowTest:payload.crowTest})}] : []);
    if (archive && rolls.length) {
      void archive.append(localId,at,rolls).then(()=>{ hasPrivateRolls = true; updateHistoryControls(); },failedArchive);
    }
    cache.events.push({...payload, visibility:'self', role:master ? 'master' : 'player',
      author:signedProfile, at, sequence:0, localId});
    save();
    render();
    notice = '';
  }

  async function submitDice(value: string, accepted?: () => void, fromTray = false,crowTest?:CrowManualCheck,quick=false) {
    const dice = parseChatDice(value);
    if (!dice) {
      notice = label('Проверьте формулу броска','Check the dice formula');
      statusUpdate();
      return;
    }
    const audience = visibility.value;
    if (audience === 'self') {
      if (!key || busy) return;
      const result = rollChatDice(dice);
      if(crowTest)result.crowTest=crowManualResult(result,crowTest);
      saveLocalRoll({...result, kind:'roll'});
      if (fromTray) diceResult.textContent = rollText(result);
      if(quick)popup(rollText(result));
      accepted?.();
      statusUpdate();
      return;
    }
    if (fromTray) diceResult.textContent = '';
    const action:ChatAction = {kind:audience === 'gm' ? 'gm-roll' : 'roll', formula:dice.formula,...(crowTest&&{crowTest})};
    const showResult = fromTray ? async (response: Response) => {
      const reply: {roll?:DiceRoll} = await response.json();
      diceResult.textContent = reply.roll ? rollText(reply.roll) : label('Результат в чате', 'Result in chat');
      if(quick&&(!root?.hasAttribute('data-battle-open')||chatTab&&!chatTab.hidden&&!root?.classList.contains('is-panel-collapsed')))popup(diceResult.textContent);
    } : undefined;
    await send(action, async response => {
      await showResult?.(response);
      accepted?.();
    }, {action, delivered:showResult, queued:() => {
      if (fromTray) diceResult.textContent = label('Ожидает мастера','Waiting for the GM');
      if(quick)popup(diceResult.textContent??'');
      accepted?.();
    }});
    if (fromTray && notice) diceResult.textContent = notice;
  }

  input.addEventListener('input', () => { saveDraft(); statusUpdate(); });
  visibility.addEventListener('change', () => {saveDraft();statusUpdate();});
  submit(message, () => {
    const original = input.value;
    const text = original.trim();
    if (!text) return;
    const submittedDraft = draftRecord;
    const clearDraft = () => {
      if (draftRecord === submittedDraft && input.value === original) input.value = '';
      try {
        if (localStorage.getItem(draftKey()) === submittedDraft) {
          localStorage.setItem(draftKey(), JSON.stringify({text:'', audience:visibility.value, id:crypto.randomUUID()}));
        }
      } catch { storageFailed = true; }
    };
    if (parseChatDice(text) || looksLikeDice(text)) {
      void submitDice(text, clearDraft);
      return;
    }
    if (visibility.value !== 'public' && hasInvalidInlineChatDice(text)) {
      notice = label('Проверьте формулу броска','Check the dice formula');
      statusUpdate();
      return;
    }
    const inline = parseInlineChatDice(text);
    if (visibility.value === 'self') {
      if (!key || busy) return;
      const rolls = inline.map(({start, end, dice}) => ({start, end, ...rollChatDice(dice)}));
      saveLocalRoll({kind:'message', text, ...(rolls.length && {rolls})});
      clearDraft();
      statusUpdate();
      return;
    }
    // Older hosts reject the private action instead of exposing its text.
    const action:ChatAction = {kind:visibility.value === 'gm' ? 'gm-message' : 'message', text};
    void send(action, clearDraft, {action, queued:clearDraft});
  });
  const editProfile=()=>{profileResult='';statusUpdate();};
  name.addEventListener('input',editProfile,{signal:abort.signal});
  color.addEventListener('change',editProfile,{signal:abort.signal});
  submit(profile,()=>{
    if(master||busy||!canSend()||profile.hidden)return;
    const update={name:name.value.trim(),color:color.value};
    profileBusy=true;profileResult='';
    let saved=false;
    void send({kind:'profile',...update},()=>{
      // Acknowledge only an accepted authority write. Shared messages are
      // signed by the authority; the local private roll identity follows it.
      saved=true;profileEpoch++;
      if(signedProfile)signedProfile={...signedProfile,...update};
      name.value=update.name;
    }).finally(()=>{if(active){profileBusy=false;profileResult=saved?'saved':'failed';statusUpdate();}});
  });
  statusUpdate();
  void identity.then(({key: identityKey, client: identityClient})=>{
    if (!active) return;
    key = identityKey; client = identityClient;
    if (!master) {
      archive = privateHistory(key + ':' + client);
      const local = archive;
      void local.recover().then(()=>local.page()).then(({rows})=>{
        if (rows.length) {hasPrivateRolls = true; updateHistoryControls();}
      },failedArchive);
    }
    try {
      const raw = localStorage.getItem(key);
      const stored = raw ? JSON.parse(raw) : null;
      if (Array.isArray(stored?.events)) {
        cache = {events:stored.events, cursor:stored.cursor, streams:observedStreams(stored)};
      }
      if (draftRecord !== null) {
        localStorage.setItem(draftKey(), draftRecord);
      } else {
        draftRecord = localStorage.getItem(draftKey());
        if (draftRecord !== null) {
          const saved = JSON.parse(draftRecord);
          if (typeof saved?.text === 'string') input.value = saved.text;
          if (Array.from(visibility.options).some(option=>option.value===saved?.audience)) visibility.value=saved.audience;
        } else if (typeof stored?.draft === 'string') {
          input.value = stored.draft;
          saveDraft();
        }
      }
    } catch { storageFailed = true; }
    render();
    statusUpdate();
    void poll();
  }).catch(()=>{notice = label('Чат недоступен','Chat unavailable');statusUpdate();});
  function changeLanguage(event: Event) {
    const next = (event as CustomEvent).detail;
    if ((next !== 'ru' && next !== 'en') || (next === 'ru') === ru) return;
    ru = next === 'ru';
    const aria = (element: HTMLElement, text: string) => element.setAttribute('aria-label',text);
    get('summary').textContent = label('Чат','Chat');
    aria(input,label('Сообщение','Message'));
    input.placeholder = label('Сообщение или бросок','Message or roll');
    for (const select of [visibility,quickVisibility]) {
      const before = select.value;
      select.replaceChildren();
      setupVisibility(select);
      select.value = before;
    }
    aria(name,label('Имя игрока','Player name'));
    aria(color,label('Цвет игрока','Player color'));
    colorNames.forEach(([r,e],i)=>{color.options[i].text = label(r,e);});
    labelProfile();
    if(signedProfile)name.placeholder=actor(signedProfile);
    aria(historyKind,label('Тип событий','Event type'));
    [label('Все события','All events'),label('Перемещения','Movement'),label('Броски в чате','Chat rolls'),label('Личные броски','Private rolls')]
      .forEach((name,index)=>{historyKind.options[index].text = name;});
    query.placeholder = label('Поиск в чате','Search chat');
    aria(query,query.placeholder);
    historyButton.title = label('В чат','Back to chat');
    aria(historyButton,historyButton.title);
    diceTray?.setLanguage(next);
    updateHistoryControls();
    // Do not discard an active search or lose its exact scroll location.
    if (!reading) render();
    statusUpdate();
  }
  window.addEventListener('vtt-locale-change', changeLanguage, {signal:abort.signal});
  return () => {
    active = false;
    clearTimeout(searchTimer);clearTimeout(quickTimer);quickToast.remove();quickFit.disconnect();quickTabObserver.disconnect();quickPanel.remove();
    fit.disconnect();
    input.removeEventListener('focus', fitViewport);
    workspace?.removeAttribute('data-chat-compact-map');
    window.visualViewport?.removeEventListener('resize', fitViewport);
    window.visualViewport?.removeEventListener('scroll', fitViewport);
    workspace?.style.removeProperty('--chat-covered');
    workspace?.style.removeProperty('--chat-visible');
    archive?.close();
    abort.abort();
    clearTimeout(timer);
    clearTimeout(expiryTimer);
    outbox.clear();
    const view = {audience: visibility.value, selection: diceTray.snapshot()};
    diceTray?.remove();
    diceResult.remove();
    panel.remove();
    profile.remove();
    return view;
  };
}
