import {chatDiceMaxFormulaLength, parseChatDice, rollChatDice, type DiceRollGroup, type DiceSides} from './vttDice.ts';

type ChatProfile = {role:string; number?:number; name?:string; color?:string};
type Point = {q:number; r:number};
type Step = {from:Point; to:Point; direction:number; road?:string; river?:boolean; crossing?:string};
type ChatEvent = {sequence:number; role:string; kind:string; at:number; author?:ChatProfile; text?:string;
  formula?:string; groups?:DiceRollGroup[]; visibility?:string; total?:number;
  count?:number; sides?:DiceSides; faces?:number[]; modifier?:number; steps?:Step[]};
type CachedChatEvent = ChatEvent & {stream?:string; receivedAt?:number; localId?:string};
type ChatCache = {cursor?:string; events:CachedChatEvent[]; streams?:string[]};
type ClientIdentity = {key:string; client:string};
type RoomRequest = (url:URL, init?:RequestInit) => Promise<Response>;
const colors = ['#9fcbff','#ffd080','#9be1bd','#f2a9ce','#d3c0ff','#ffae96'];

function chatStream(cursor: string) {
  return cursor.slice(0, cursor.lastIndexOf(':'));
}

export function hasUnrecoveredChatGap(after: string | undefined, latest: string, relayGap: boolean, events: CachedChatEvent[]) {
  if (!after || after === latest) return relayGap;
  const stream = chatStream(after);
  // A new stream cannot prove where the previous stream ended.
  if (!stream || chatStream(latest) !== stream) return relayGap;
  const previousSequence = after.slice(stream.length + 1);
  const latestSequence = latest.slice(stream.length + 1);
  if (!/^\d+$/.test(previousSequence) || !/^\d+$/.test(latestSequence)) return relayGap;
  const seen = Number(previousSequence);
  const end = Number(latestSequence);
  if (!Number.isSafeInteger(seen) || !Number.isSafeInteger(end) || end <= seen) return relayGap;
  const unseen = end - seen;
  if (unseen > events.length) return true;
  const available = new Set(events.filter(event => event.stream === stream && Number.isSafeInteger(event.sequence) &&
    event.sequence > seen && event.sequence <= end).map(event => event.sequence));
  return available.size !== unseen;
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

function mergeChatHistory(events: CachedChatEvent[], order: string[]) {
  const local = new Map<string, CachedChatEvent>();
  const legacy = new Map<string, CachedChatEvent>();
  const streams = new Map<string, Map<number, CachedChatEvent>>();
  const confirmedKeys = new Set<string>();
  for (const event of events) {
    if (event.localId) {
      local.set(event.localId, event);
      continue;
    }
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
  const localRolls = [...local.values()].sort((a, b) => a.at - b.at);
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

export async function chatClientIdentity(scope: string): Promise<ClientIdentity> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(scope));
  const key = 'hexcrawl-chat:' + Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2,'0')).join('');
  let client: string = crypto.randomUUID();
  try {
    const stored = localStorage.getItem(key + ':client');
    if (stored && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(stored)) client = stored;
    localStorage.setItem(key + ':client', client);
  } catch { /* The current tab can still use its identity. */ }
  return {key, client};
}

export function mountVttChat(host: HTMLElement, origin: string, headers: Record<string,string>,
  identity: Promise<ClientIdentity>, language: 'ru'|'en', master: boolean, roomRequest: RoomRequest) {
  const ru = language === 'ru';
  const label = (r:string,e:string) => ru?r:e;
  const panel = document.createElement('details');
  panel.className = 'vtt-chat';
  panel.open = host.closest('[role=tabpanel]') !== null;
  panel.innerHTML = '<summary></summary><ol aria-live="polite"></ol><p role="status"></p><p data-chat-proposal-author hidden></p>' +
    '<form data-message><input name="message" maxlength="1000" required><button></button></form>' +
    '<form data-roll><div data-quick><select name="visibility"></select></div><input name="formula" required><button></button>' +
    '<small data-dice-help></small></form>' +
    '<form data-profile hidden><input name="name" maxlength="32"><select name="color"></select><button></button></form>';
  host.append(panel);
  const get = <T extends HTMLElement>(selector:string) => panel.querySelector<T>(selector)!;
  get('summary').textContent = label('Чат', 'Chat');
  const log = get<HTMLOListElement>('ol');
  const status = get('p[role=status]');
  const proposal = get('[data-chat-proposal-author]');
  const message = get<HTMLFormElement>('[data-message]');
  const roll = get<HTMLFormElement>('[data-roll]');
  const profile = get<HTMLFormElement>('[data-profile]');
  const input = get<HTMLInputElement>('[name=message]');
  const formula = get<HTMLInputElement>('[name=formula]');
  const visibility = get<HTMLSelectElement>('[name=visibility]');
  const sendButton = get<HTMLButtonElement>('[data-message] button');
  const profileButton = get<HTMLButtonElement>('[data-profile] button');
  const name = get<HTMLInputElement>('[name=name]');
  const color = get<HTMLSelectElement>('[name=color]');
  input.setAttribute('aria-label', label('Сообщение','Message'));
  formula.setAttribute('aria-label', label('Формула броска','Dice formula'));
  formula.maxLength = chatDiceMaxFormulaLength;
  formula.placeholder = '2d6+3';
  const diceHelp = label('2d20kh1 — большее · 2d20kl1 — меньшее', '2d20kh1 keeps highest · 2d20kl1 keeps lowest');
  formula.title = diceHelp;
  get('[data-dice-help]').textContent = diceHelp;
  visibility.setAttribute('aria-label', label('Кто видит бросок','Who sees the roll'));
  visibility.add(new Option(label('Всем','Everyone'), 'public'));
  visibility.add(new Option(label('Только мне','Only me'), 'self'));
  visibility.add(new Option(label('Только мастеру','GM only'), 'gm'));
  name.setAttribute('aria-label',label('Имя игрока','Player name'));
  color.setAttribute('aria-label',label('Цвет игрока','Player color'));
  const colorNames = [['Голубой','Blue'],['Золотой','Gold'],['Зелёный','Green'],['Розовый','Pink'],['Сиреневый','Purple'],['Коралловый','Coral']];
  colors.forEach((value,i) => color.add(new Option(label(colorNames[i][0],colorNames[i][1]),value)));
  get('[data-roll] button').textContent = label('Бросить','Roll');
  profileButton.textContent = label('Сохранить имя и цвет','Save name and color');
  const abort = new AbortController();
  let active = true;
  let connected = false;
  let busy = false;
  let storageFailed = false;
  let notice = '';
  let gap = false;
  let timer: ReturnType<typeof setTimeout>;
  let cache: ChatCache = {events:[]};
  let draftRecord: string | null = null;
  let key = '';
  let client = '';
  let signedProfile: ChatProfile | undefined;
  const url = new URL('/state?view=chat', origin);
  const request = (target: URL, payload?: object) => roomRequest(target, {
    headers:{...headers, 'x-vtt-chat-client':client, ...(payload && {'content-type':'application/json'})},
    ...(payload && {method:'POST', body:JSON.stringify({...payload, requestId:crypto.randomUUID()})}),
    signal:abort.signal, cache:'no-store'
  });
  const actor = (who: ChatProfile | undefined, role?: string) =>
    who?.name || (role === 'system' ? label('Отряд','Party') : (who?.role ?? role) === 'master'
      ? label('Ведущий','GM') : label('Игрок','Player') + (who?.number ? ' ' + who.number : ''));
  const draftKey = () => key + ':draft';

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
    for (const button of roll.querySelectorAll<HTMLButtonElement>('button')) button.disabled = busy || (!connected && !selfReady);
    sendButton.disabled = busy || (!connected && !(selfReady && messageIsRoll));
    sendButton.textContent = messageIsRoll ? label('Бросить','Roll') : label('Отправить','Send');
    profileButton.disabled = busy || !connected;
    status.textContent = [busy ? label('Отправка…','Sending…') : notice || (!connected ? label('Чат недоступен','Chat unavailable') : ''),
      gap ? label('Часть событий пропущена','Some events were missed') : '',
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
  function rollText(event: ChatEvent) {
    const audience = event.visibility === 'gm' ? label(' · Только мастеру',' · GM only') :
      event.visibility === 'self' ? label(' · Только мне',' · Only me') : '';
    if (!event.groups) {
      const faces = event.faces?.map(value => faceText(value, event.sides)).join(', ');
      const mod = event.modifier ? (event.modifier > 0 ? '+' : '') + event.modifier : '';
      return `${event.count}d${event.sides}${mod}: ${faces} = ${event.total}${audience}`;
    }
    const groups = event.groups.map(({sign, sides, faces, kept}, groupIndex) => {
      const values = faces.map((value, index) => {
        const face = faceText(value, sides);
        return kept && !kept.includes(index) ? `(${face})` : face;
      }).join(', ');
      return (sign < 0 ? (groupIndex ? ' − ' : '−') : groupIndex ? ' + ' : '') + values;
    }).join('');
    return `${event.formula}: ${groups} = ${event.total}${audience}`;
  }
  function render() {
    const rows = cache.events.map(event => {
      const row = document.createElement('li');
      const author = document.createElement('strong');
      author.textContent = actor(event.author,event.role);
      if (event.author?.color && colors.includes(event.author.color)) author.style.color = event.author.color;
      const details = event.kind === 'roll' ? rollText(event)
        : event.kind === 'movement' ? event.steps?.map(stepText).join(' / ') ?? '' : event.text ?? '';
      row.append(author, ': ' + details);
      return row;
    });
    log.replaceChildren(...rows);
    log.scrollTop = log.scrollHeight;
  }
  async function poll() {
    if (!active) return;
    try {
      const target = new URL(url);
      const after = cache.cursor;
      if (after) target.searchParams.set('after',after);
      const response = await request(target);
      if (!response.ok) throw Error();
      const next = await response.json() as {cursor:string; events:ChatEvent[]; gap:boolean; profile?:ChatProfile; proposalAuthor?:ChatProfile};
      if (!active) return;
      connected = true;
      let availableEvents = cache.events;
      if (cache.cursor !== next.cursor) {
        const stream = chatStream(next.cursor);
        const receivedAt = Date.now();
        cache.cursor = next.cursor;
        cache.events = [...cache.events, ...next.events.map(event => ({...event, stream, receivedAt}))];
        cache.streams = observedStreams(cache).slice(-150);
        availableEvents = save();
        render();
      }
      gap ||= hasUnrecoveredChatGap(after, next.cursor, next.gap, availableEvents);
      if (!master && next.profile) {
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
    } catch { connected = false; }
    if (!active) return;
    statusUpdate();
    timer = setTimeout(poll, 800);
  }
  async function send(payload: object, accepted?: () => void) {
    if (!connected || busy) return;
    busy = true;
    notice = '';
    statusUpdate();
    try {
      const response = await request(url,payload);
      if (response.ok) accepted?.();
      else notice = response.status === 400 ? label('Проверьте введённое значение','Check the entered value')
        : label('Действие не подтверждено','Action not confirmed');
    } catch {
      notice = label('Результат неизвестен. Проверьте ленту.','Result unknown. Check the feed.');
    } finally { busy = false; statusUpdate(); }
  }
  function submit(form: HTMLFormElement, action: () => void) {
    form.addEventListener('submit',event=>{event.preventDefault();action();});
  }
  function saveDraft() {
    draftRecord = JSON.stringify({text: input.value, id: crypto.randomUUID()});
    if (!key) return;
    try { localStorage.setItem(draftKey(), draftRecord); } catch { storageFailed = true; }
  }

  function submitDice(value: string, accepted?: () => void) {
    const dice = parseChatDice(value);
    if (!dice) {
      notice = label('Проверьте формулу броска','Check the dice formula');
      statusUpdate();
      return;
    }
    const audience = visibility.value;
    if (audience === 'self') {
      if (!key || busy) return;
      cache.events.push({...rollChatDice(dice), kind:'roll', visibility:'self', role:master ? 'master' : 'player',
        author:signedProfile, at:Date.now(), sequence:0, localId:crypto.randomUUID()});
      save();
      render();
      notice = '';
      accepted?.();
      statusUpdate();
      return;
    }
    // Older hosts reject an unknown action instead of exposing a private roll.
    void send({kind:audience === 'gm' ? 'gm-roll' : 'roll', formula:dice.formula}, () => {
      if (audience === 'gm' && !master) notice = label('Бросок отправлен мастеру','Roll sent to the GM');
      accepted?.();
    });
  }

  input.addEventListener('input', () => { saveDraft(); statusUpdate(); });
  visibility.addEventListener('change', statusUpdate);
  submit(message, () => {
    const text = input.value;
    const submittedDraft = draftRecord;
    const clearDraft = () => {
      if (draftRecord === submittedDraft && input.value === text) input.value = '';
      try {
        if (localStorage.getItem(draftKey()) === submittedDraft) {
          localStorage.setItem(draftKey(), JSON.stringify({text:'', id:crypto.randomUUID()}));
        }
      } catch { storageFailed = true; }
    };
    if (looksLikeDice(text)) submitDice(text, clearDraft);
    else void send({kind:'message', text}, clearDraft);
  });
  submit(roll,()=>submitDice(formula.value));
  submit(profile,()=>void send({kind:'profile',name:name.value,color:color.value}));
  for (const value of ['1d6','1d20','4dF']) {
    const button = document.createElement('button'); button.type = 'button'; button.textContent = value.replace(/^1/,'');
    button.onclick = () => submitDice(value);
    get('[data-quick]').append(button);
  }
  statusUpdate();
  void identity.then(({key: identityKey, client: identityClient})=>{
    if (!active) return;
    key = identityKey; client = identityClient;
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
  return () => {
    active = false;
    abort.abort();
    clearTimeout(timer);
    panel.remove();
  };
}
