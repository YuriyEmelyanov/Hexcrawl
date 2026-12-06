type ChatProfile = {role:string; number?:number; name?:string; color?:string};
type Point = {q:number; r:number};
type Step = {from:Point; to:Point; direction:number; road?:string; river?:boolean; crossing?:string};
type ChatEvent = {sequence:number; role:string; kind:string; at:number; author?:ChatProfile; text?:string;
  count?:number; sides?:number|'F'; faces?:number[]; modifier?:number; total?:number; steps?:Step[]};
type CachedChatEvent = ChatEvent & {stream?:string};
type ChatCache = {cursor?:string; events:CachedChatEvent[]; streams?:string[]; historyVersion?:string | null};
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
  const legacy = new Map<string, CachedChatEvent>();
  const streams = new Map<string, Map<number, CachedChatEvent>>();
  const confirmedKeys = new Set<string>();
  for (const event of events) {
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
  return [...legacy.values(), ...Array.from(streamIds).flatMap(id =>
    Array.from(streams.get(id)?.values() ?? []).sort((a, b) => a.sequence - b.sequence))].slice(-150);
}

export async function chatClientIdentity(scope: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(scope));
  const key = 'hexcrawl-chat:' + Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2,'0')).join('');
  let client: string = crypto.randomUUID();
  try {
    client = localStorage.getItem(key + ':client') || client;
    localStorage.setItem(key + ':client', client);
  } catch { /* The current tab can still use its identity. */ }
  return {key, client};
}

export function connectVttChatPresence(origin: string, headers: Record<string,string>) {
  const url = new URL('/chat', origin);
  let tab: string | undefined;
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  const update = (kind: 'presence' | 'leave', id: string) => {
    void fetch(url, {method:'POST', keepalive:kind === 'leave', cache:'no-store',
      headers:{...headers, 'x-vtt-chat-tab':id, 'content-type':'application/json'},
      body:JSON.stringify({kind})}).catch(() => {});
  };
  const start = () => {
    if (tab) return;
    const id = crypto.randomUUID();
    tab = id;
    update('presence', id);
    heartbeat = setInterval(() => update('presence', id), 25_000);
  };
  const leave = () => {
    if (tab) update('leave', tab);
    tab = undefined;
    clearInterval(heartbeat);
  };
  window.addEventListener('pagehide', leave);
  window.addEventListener('pageshow', start);
  start();
  return {tab:() => tab, dispose() {
    window.removeEventListener('pagehide', leave);
    window.removeEventListener('pageshow', start);
    leave();
  }};
}

export function mountVttChat(host: HTMLElement, origin: string, headers: Record<string,string>, scope: string,
  language: 'ru'|'en', master: boolean, clientOverride?: string,
  sharedPresence?: ReturnType<typeof connectVttChatPresence>) {
  const ru = language === 'ru';
  const label = (r:string,e:string) => ru?r:e;
  const panel = document.createElement('details');
  panel.className = 'vtt-chat';
  panel.innerHTML = '<summary></summary><ol aria-live="polite"></ol><p role="status"></p><p data-chat-proposal-author hidden></p>' +
    '<form data-message><input name="message" maxlength="1000" required><button></button></form>' +
    '<form data-roll><div data-quick></div><input name="formula" maxlength="32" required><button></button></form>' +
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
  const name = get<HTMLInputElement>('[name=name]');
  const color = get<HTMLSelectElement>('[name=color]');
  input.setAttribute('aria-label', label('Сообщение','Message'));
  formula.setAttribute('aria-label', label('Формула броска','Dice formula'));
  name.setAttribute('aria-label',label('Имя игрока','Player name'));
  color.setAttribute('aria-label',label('Цвет игрока','Player color'));
  const colorNames = [['Голубой','Blue'],['Золотой','Gold'],['Зелёный','Green'],['Розовый','Pink'],['Сиреневый','Purple'],['Коралловый','Coral']];
  colors.forEach((value,i) => color.add(new Option(label(colorNames[i][0],colorNames[i][1]),value)));
  get('[data-message] button').textContent = label('Отправить','Send');
  get('[data-roll] button').textContent = label('Бросить','Roll');
  get('[data-profile] button').textContent = label('Сохранить имя и цвет','Save name and color');
  const abort = new AbortController();
  let active = true;
  let connected = false;
  let busy = false;
  let storageFailed = false;
  let notice = '';
  let gap = false;
  let timer: ReturnType<typeof setTimeout>;
  let feedAbort: AbortController | undefined;
  let historyVersion: string | null = null;
  let cache: ChatCache = {events:[]};
  let draftRecord: string | null = null;
  let key = '';
  let client = '';
  let signedProfile: ChatProfile | undefined;
  const url = new URL('/chat', origin);
  const presence = sharedPresence ?? connectVttChatPresence(origin, headers);
  const request = (target: URL, payload?: object, signal = abort.signal) => {
    const tab = presence.tab();
    if (!tab) return Promise.reject(new Error('Room connection is inactive'));
    return fetch(target, {
      headers:{...headers, 'x-vtt-chat-client':client, 'x-vtt-chat-tab':tab, ...(payload && {'content-type':'application/json'})},
      ...(payload && {method:'POST', body:JSON.stringify(payload)}), signal, cache:'no-store'
    });
  };
  const actor = (who: ChatProfile | undefined, role?: string) =>
    who?.name || (role === 'system' ? label('Отряд','Party') : (who?.role ?? role) === 'master'
      ? label('Ведущий','GM') : label('Игрок','Player') + (who?.number ? ' ' + who.number : ''));
  const resetKey = () => key + ':history-reset';
  const draftKey = () => key + ':draft';

  function syncHistoryReset() {
    if (!key) return false;
    try {
      const storedVersion = localStorage.getItem(resetKey());
      if (storedVersion === historyVersion) return false;
      historyVersion = storedVersion;
      cache = {events:[]};
      gap = false;
      render();
      return true;
    } catch {
      storageFailed = true;
      return false;
    }
  }

  function save() {
    syncHistoryReset();
    // Delivery coverage includes events that the rolling history can evict.
    let availableEvents = cache.events;
    cache.events = cache.events.slice(-150);
    try {
      const raw = localStorage.getItem(key);
      const stored = raw ? JSON.parse(raw) as ChatCache : null;
      let resumeCursor = cache.cursor;
      if (stored && Array.isArray(stored.events) && (stored.historyVersion ?? null) === historyVersion) {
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
      localStorage.setItem(key,JSON.stringify({...cache, cursor:resumeCursor, historyVersion}));
    } catch { storageFailed = true; }
    return availableEvents;
  }
  function statusUpdate() {
    for (const button of panel.querySelectorAll<HTMLButtonElement>('form button')) button.disabled = !connected || busy;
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
  function render() {
    const rows = cache.events.map(event => {
      const row = document.createElement('li');
      const author = document.createElement('strong');
      author.textContent = actor(event.author,event.role);
      if (event.author?.color && colors.includes(event.author.color)) author.style.color = event.author.color;
      const faces = event.faces?.map(value=>event.sides === 'F' ? ['−','0','+'][value+1] : value).join(', ');
      const mod = event.modifier ? (event.modifier > 0 ? '+' : '') + event.modifier : '';
      const details = event.kind === 'roll' ? `${event.count}d${event.sides}${mod}: ${faces} = ${event.total}`
        : event.kind === 'movement' ? event.steps?.map(stepText).join(' / ') ?? '' : event.text ?? '';
      row.append(author, ': ' + details);
      return row;
    });
    log.replaceChildren(...rows);
    log.scrollTop = log.scrollHeight;
  }
  async function poll() {
    if (!active) return;
    syncHistoryReset();
    const version = historyVersion;
    const controller = new AbortController();
    feedAbort = controller;
    try {
      const target = new URL(url);
      const after = cache.cursor;
      if (after) target.searchParams.set('after',after);
      const response = await request(target, undefined, AbortSignal.any([abort.signal, controller.signal]));
      if (!response.ok) throw Error();
      const next = await response.json() as {cursor:string; events:ChatEvent[]; gap:boolean; profile?:ChatProfile; proposalAuthor?:ChatProfile};
      if (!active || controller.signal.aborted) return;
      syncHistoryReset();
      if (version !== historyVersion) {
        restartFeed();
        return;
      }
      connected = true;
      let availableEvents = cache.events;
      if (cache.cursor !== next.cursor) {
        const stream = chatStream(next.cursor);
        cache.cursor = next.cursor;
        cache.events = [...cache.events, ...next.events.map(event => ({...event, stream}))];
        cache.streams = observedStreams(cache).slice(-150);
        availableEvents = save();
        if (version !== historyVersion) {
          restartFeed();
          return;
        }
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
    } catch { if (!controller.signal.aborted) connected = false; }
    if (!active || controller.signal.aborted) return;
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

  input.addEventListener('input', saveDraft);
  submit(message, () => {
    const text = input.value;
    const submittedDraft = draftRecord;
    void send({kind:'message', text}, () => {
      if (draftRecord === submittedDraft && input.value === text) input.value = '';
      try {
        if (localStorage.getItem(draftKey()) === submittedDraft) {
          localStorage.setItem(draftKey(), JSON.stringify({text:'', id:crypto.randomUUID()}));
        }
      } catch { storageFailed = true; }
    });
  });
  submit(roll,()=>void send({kind:'roll',formula:formula.value}));
  submit(profile,()=>void send({kind:'profile',name:name.value,color:color.value}));
  for (const value of ['1d6','1d20','4dF']) {
    const button = document.createElement('button'); button.type = 'button'; button.textContent = value.replace(/^1/,'');
    button.onclick = () => void send({kind:'roll',formula:value});
    get('[data-quick]').append(button);
  }
  function restartFeed() {
    clearTimeout(timer);
    feedAbort?.abort();
    void poll();
  }

  function onStorage(event: StorageEvent) {
    if (key && event.key === resetKey() && syncHistoryReset()) restartFeed();
  }
  window.addEventListener('storage', onStorage);

  statusUpdate();
  void chatClientIdentity(scope).then(identity=>{
    if (!active) return;
    key = identity.key; client = clientOverride ?? identity.client;
    try {
      historyVersion = localStorage.getItem(resetKey());
      const raw = localStorage.getItem(key);
      const stored = raw ? JSON.parse(raw) : null;
      if (Array.isArray(stored?.events) && (stored.historyVersion ?? null) === historyVersion) {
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
    void poll();
  }).catch(()=>{notice = label('Чат недоступен','Chat unavailable');statusUpdate();});
  return () => {
    active = false;
    if (!sharedPresence) presence.dispose();
    abort.abort();
    clearTimeout(timer);
    window.removeEventListener('storage', onStorage);
    panel.remove();
  };
}
