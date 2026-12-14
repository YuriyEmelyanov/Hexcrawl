import {createInventoryPanel} from './inventory-ui.mjs';
import {createCrowSheet} from './crow-sheet.mjs';

export function setupHeroAccess(path, headers, fragment, {
  heroAccessFile, isHeroAccessToken, newHeroAccess, readHeroAccessFile, readVttHeroInvitation,
  request: requestRoom, selfRegistration = false, roomIdentity, onPlayer
}) {
  const get = id => document.getElementById(id);
  const panel = get('player-heroes');
  const fileInput = get('hero-access-file');
  const exportButton = get('hero-access-export');
  const form = get('assigned-hero-form');
  const cardsList = get('assigned-heroes');
  const name = get('assigned-hero-name');
  const description = get('assigned-hero-description');
  const identity = get('hero-player-name');
  const createButton = get('create-assigned-hero');
  const ru = document.documentElement.lang !== 'en';
  const generateButton = document.createElement('button');
  generateButton.type = 'button';
  generateButton.hidden = true;
  createButton.after(generateButton);
  const saveButton = get('save-assigned-hero');
  const cancelButton = get('cancel-assigned-hero');
  const controllers = get('assigned-hero-controllers');
  const shareForm = get('assigned-hero-share');
  const sharePlayer = get('assigned-hero-share-player');
  const shareButton = get('share-assigned-hero');
  const status = get('hero-player-status');
  const cachePrefix = 'hex-vtt-hero-access:v1:';
  const legacyCacheKey = cachePrefix + path;
  const cacheKey = selfRegistration && roomIdentity ? cachePrefix + 'host:' + roomIdentity : legacyCacheKey;
  const pendingKey = cacheKey + ':pending';
  const registrationKey = cacheKey + ':registration';
  let token;
  let pending;
  let replacePending;
  let registration;
  let pendingCheck = 0;
  let authorized = false;
  let crows = false;
  let cards = [];
  let player;
  let players = [];
  let assignments = {};
  let inventoryRows = [];
  let inventoryRecipients = [];
  let currentCard;
  let newCardId;
  let pendingCrowId;
  let busy = false;
  let generation = 0;
  let revision = -1;
  const notify = message => {status.textContent = message; status.hidden = !message;};
  const inventoryHost = document.createElement('div');
  const crowProfile = document.createElement('div');
  crowProfile.hidden = true;
  form.append(crowProfile);
  let crowSheet;
  let loadedCard;
  let loadedNewCardId;
  form.after(inventoryHost);
  const inventory = createInventoryPanel(inventoryHost, action =>
    submitAction(action, applyProjection, '', ''));

  function renderInventory() {
    inventory.update({enabled:selfRegistration && authorized, disabled:busy,
      language:document.documentElement.lang === 'en' ? 'en' : 'ru', revision,
      hero:currentCard && inventoryRecipients.find(holder => holder.id === currentCard.id),
      recipients:inventoryRecipients, rows:inventoryRows});
  }

  function readCache(key = cacheKey) {
    try {return localStorage.getItem(key);} catch {return null;}
  }

  function readCachedAccess() {
    const saved = readCache();
    return isHeroAccessToken(saved) ? saved : readCache(legacyCacheKey);
  }

  function cacheAccess(value) {
    try {
      localStorage.setItem(cacheKey, value);
      if (cacheKey !== legacyCacheKey && localStorage.getItem(legacyCacheKey) === value) {
        localStorage.removeItem(legacyCacheKey);
      }
    } catch {
      notify('Браузер не сохранил доступ. Сохраните JSON для повторного входа.');
    }
  }

  function forgetCachedAccess(access) {
    try {
      for (const key of new Set([cacheKey, legacyCacheKey])) {
        if (localStorage.getItem(key) === access) localStorage.removeItem(key);
      }
    } catch {
      // The room still rejects the invalid access key.
    }
  }

  function rememberPending(access) {
    pending = access;
    try {
      if (access) sessionStorage.setItem(pendingKey, access);
      else sessionStorage.removeItem(pendingKey);
    } catch {
      // The current page can still retry while open.
    }
  }

  function clearRegistration(access) {
    if (registration === access) registration = undefined;
    try {
      if (localStorage.getItem(registrationKey) === access) localStorage.removeItem(registrationKey);
    } catch {
      // Registration still works within the current page.
    }
  }

  async function prepareRegistration() {
    const {token: fresh} = await newHeroAccess();
    const prepare = () => {
      const cached = readCachedAccess();
      if (isHeroAccessToken(cached)) return {access:cached, registered:true};
      const inFlight = readCache(registrationKey);
      if (isHeroAccessToken(inFlight)) return {access:inFlight, registered:false};
      try {localStorage.setItem(registrationKey, fresh);} catch {
        // Use the same in-memory token for retries if storage is unavailable.
      }
      return {access:fresh, registered:false};
    };
    return navigator.locks ? navigator.locks.request(registrationKey, prepare) : prepare();
  }

  function renderSharing() {
    const controlling = selfRegistration && currentCard && player && assignments[currentCard.id];
    const names = controlling ? players.filter(entry => controlling.includes(entry.id)).map(entry => entry.name) : [];
    controllers.hidden = names.length === 0;
    controllers.textContent = names.length ? 'Управляют: ' + names.join(', ') : '';
    const candidates = controlling ? players.filter(entry => !controlling.includes(entry.id)) : [];
    const selected = sharePlayer.value;
    sharePlayer.replaceChildren(new Option('Выберите игрока', ''),
      ...candidates.map(entry => new Option(entry.name, entry.id)));
    sharePlayer.value = candidates.some(entry => entry.id === selected) ? selected : '';
    shareForm.hidden = candidates.length === 0;
    sharePlayer.disabled = busy;
    shareButton.disabled = busy || !sharePlayer.value;
  }

  function renderCards() {
    exportButton.hidden = !authorized;
    fileInput.disabled = busy;
    identity.hidden = !player;
    identity.textContent = player ? 'Вы: ' + player.name : '';
    createButton.hidden = !selfRegistration || !authorized || Boolean(newCardId);
    createButton.disabled = busy;
    generateButton.hidden = createButton.hidden || !crows;
    generateButton.disabled = busy;
    generateButton.textContent = pendingCrowId && !busy
      ? (ru ? 'Повторить генерацию' : 'Retry generation') : (ru ? 'Сгенерировать героя' : 'Generate hero');
    cardsList.replaceChildren(...cards.map(card => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'secondary';
      button.textContent = card.name;
      button.disabled = busy;
      button.setAttribute('aria-pressed', String(currentCard?.id === card.id));
      button.addEventListener('click', () => {
        newCardId = undefined;
        currentCard = card;
        loadedCard = undefined;
        name.value = card.name;
        description.value = card.description;
        notify('');
        renderCards();
      });
      return button;
    }));
    get('assigned-heroes-empty').hidden = !authorized || selfRegistration || cards.length > 0;
    form.hidden = !currentCard && !newCardId;
    if (form.hidden) name.value = description.value = '';
    name.disabled = description.disabled = saveButton.disabled = busy;
    saveButton.textContent = newCardId ? 'Создать героя' : 'Сохранить героя';
    cancelButton.hidden = !newCardId;
    cancelButton.disabled = busy;
    crowProfile.hidden = !crows || form.hidden;
    if (crowProfile.hidden) {
      if (crowSheet) crowProfile.replaceChildren();
      crowSheet = loadedCard = loadedNewCardId = undefined;
    } else {
      if (!crowSheet) crowSheet = createCrowSheet(crowProfile, ru);
      if (loadedCard !== currentCard || loadedNewCardId !== newCardId) {
        loadedCard = currentCard;
        loadedNewCardId = newCardId;
        crowSheet.load(currentCard?.crow);
      }
      crowSheet.setDisabled(busy);
    }
    renderSharing();
    renderInventory();
  }

  async function request(access, action) {
    const response = await requestRoom('/state?view=heroes', {
      headers:{...headers, 'x-vtt-hero-access':access, ...(action && {'content-type':'application/json'})},
      ...(action && {method:'POST', body:JSON.stringify(action)}),
      signal:AbortSignal.timeout(4500)
    });
    if (response.status === 404 && !selfRegistration) return {authorized:false, cards:[], revision:0};
    if (response.status === 409 && action) {
      if (action.kind === 'register-hero-player' && (await response.json()).code === 'room-changed') {
        throw new Error('Hero registration is waiting for another room update');
      }
      return null;
    }
    if (!response.ok) throw new Error('Hero access unavailable');
    const data = await response.json();
    return action ? data.view : data;
  }

  function applyProjection(data, resetDraft = false) {
    if (!data.authorized) {
      const attempted = token;
      token = undefined;
      forgetCachedAccess(attempted);
      authorized = false;
      crows = false;
      cards = [];
      if (player) onPlayer?.(null);
      player = undefined;
      players = [];
      assignments = {};
      inventoryRows = [];
      inventoryRecipients = [];
      currentCard = undefined;
      newCardId = undefined;
      pendingCrowId = undefined;
      renderCards();
      notify('Доступ к героям недействителен. Откройте новую личную ссылку или JSON доступа.');
      return;
    }
    if (data.revision < revision) return;
    revision = data.revision;
    authorized = true;
    if (resetDraft) {
      currentCard = undefined;
      newCardId = undefined;
      pendingCrowId = undefined;
    }
    if (currentCard && !data.cards.some(card => card.id === currentCard.id)) {
      currentCard = undefined;
      notify('Назначение этой карточки изменилось.');
    }
    const nextPlayers = data.players ?? [];
    const nextAssignments = data.assignments ?? {};
    const nextCrows = data.crows === true;
    const changed = resetDraft || exportButton.hidden || crows !== nextCrows || JSON.stringify(cards) !== JSON.stringify(data.cards) ||
      JSON.stringify(player) !== JSON.stringify(data.player) || JSON.stringify(players) !== JSON.stringify(nextPlayers) ||
      JSON.stringify(assignments) !== JSON.stringify(nextAssignments);
    cards = data.cards;
    crows = nextCrows;
    if (player?.id !== data.player?.id) onPlayer?.(data.player?.id ?? null);
    player = data.player;
    players = nextPlayers;
    assignments = nextAssignments;
    inventoryRows = data.inventory ?? [];
    inventoryRecipients = data.inventoryRecipients ?? [];
    if (changed) renderCards();
    else renderInventory();
  }

  async function connect(access, replaceInvalid = false) {
    const attempt = ++generation;
    pendingCheck = attempt;
    rememberPending(access);
    replacePending = replaceInvalid;
    try {
      const data = await request(access);
      if (attempt !== generation) return;
      rememberPending(undefined);
      if (!data.authorized) {
        forgetCachedAccess(access);
        if (access === token) applyProjection(data);
        else notify('Доступ к героям недействителен. Откройте новую личную ссылку или JSON доступа.');
        if (replaceInvalid) {
          clearRegistration(access);
          void startRegistration();
        }
        return;
      }
      const switchedAccess = token !== access;
      token = access;
      revision = -1;
      notify('');
      applyProjection(data, switchedAccess);
      cacheAccess(access);
      if (registration) clearRegistration(registration);
    } catch {
      if (attempt === generation) notify('Не удалось проверить доступ к героям. Ожидаем подключения.');
    } finally {
      if (pendingCheck === attempt) pendingCheck = 0;
    }
  }

  async function register(access) {
    const attempt = ++generation;
    pendingCheck = attempt;
    try {
      const data = await request(access, {kind:'register-hero-player'});
      if (attempt !== generation) return;
      if (!data?.authorized) {
        clearRegistration(access);
        notify('Не удалось получить доступ к созданию героев.');
        return;
      }
      token = access;
      revision = -1;
      notify('');
      applyProjection(data, true);
      cacheAccess(access);
      clearRegistration(access);
    } catch {
      if (attempt === generation) notify('Ожидаем подключения к игре…');
    } finally {
      if (pendingCheck === attempt) pendingCheck = 0;
    }
  }

  async function startRegistration() {
    const attempt = generation;
    try {
      const {access, registered} = await prepareRegistration();
      if (attempt !== generation) return;
      if (registered) {
        token = access;
        void connect(access, true);
      } else {
        registration = access;
        void register(access);
      }
    } catch {
      if (attempt === generation) notify('Не удалось получить доступ к созданию героев.');
    }
  }

  function readInvitation(hash) {
    const {token, remainingHash} = readVttHeroInvitation(hash);
    if (token !== null) {
      const url = new URL(location.href);
      url.hash = remainingHash;
      history.replaceState(history.state, '', url.href);
    }
    return token;
  }
  const invitation = readInvitation(fragment);
  const cached = readCachedAccess();
  try {
    const savedPending = sessionStorage.getItem(pendingKey);
    if (isHeroAccessToken(savedPending)) pending = savedPending;
  } catch {
    // The verified token and link still work if session storage is disabled.
  }
  panel.hidden = false;
  // Reissued invitations can navigate within the existing room document.
  window.addEventListener('hashchange', () => {
    const next = readInvitation(location.hash.slice(1));
    if (next === null) return;
    panel.open = true;
    if (isHeroAccessToken(next)) void connect(next);
    else notify('Доступ к героям недействителен. Откройте новую личную ссылку или JSON доступа.');
  });
  const access = isHeroAccessToken(invitation) ? invitation : pending ?? cached;
  if (invitation !== null && !isHeroAccessToken(invitation)) {
    rememberPending(undefined);
    panel.open = true;
    notify('Доступ к героям недействителен. Откройте новую личную ссылку или JSON доступа.');
  } else if (isHeroAccessToken(access)) {
    panel.open = true;
    // Retry a failed first network read in the same tab. Persist only verified access.
    token = access;
    void connect(access, selfRegistration && invitation === null && access === cached);
  } else if (selfRegistration && invitation === null) {
    void startRegistration();
  }

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) return;
    try {
      const access = file.size <= 2048 && readHeroAccessFile(JSON.parse(await file.text()), path);
      if (access) {
        await connect(access);
        return;
      }
    } catch {
      // JSON access files are small and belong to this specific room.
    }
    notify('Выберите JSON доступа к героям этой комнаты.');
  });

  exportButton.addEventListener('click', () => {
    if (!token || !authorized) return;
    const source = new Blob([JSON.stringify(heroAccessFile(path, token))], {type:'application/json'});
    const url = URL.createObjectURL(source);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'hexcrawl-hero-access.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  createButton.addEventListener('click', () => {
    if (!authorized || busy || newCardId) return;
    newCardId = crypto.randomUUID();
    currentCard = undefined;
    name.value = description.value = '';
    notify('');
    renderCards();
    name.focus();
  });

  generateButton.addEventListener('click', () => {
    if (!crows || !selfRegistration || !authorized || busy || newCardId) return;
    const id = pendingCrowId ?? crypto.randomUUID();
    pendingCrowId = id;
    notify('');
    const unconfirmed = ru ? 'Сохранение героя не подтверждено. Повторите попытку.'
      : 'Hero creation is unconfirmed. Try again.';
    void submitAction({kind:'create-player-hero', id, generateCrow:true, ru}, data => {
      const generated = data.cards.find(entry => entry.id === id);
      if (generated) {
        pendingCrowId = undefined;
        currentCard = generated;
        name.value = generated.name;
        description.value = generated.description;
        notify('');
      } else notify(unconfirmed);
      applyProjection(data);
    }, unconfirmed, unconfirmed);
  });

  cancelButton.addEventListener('click', () => {
    newCardId = undefined;
    notify('');
    renderCards();
    createButton.focus();
  });

  async function submitAction(action, apply, conflict, unavailable) {
    if (!authorized || !token || busy) return;
    const access = token;
    const attempt = ++generation;
    const inventoryAction = action.kind.startsWith('inventory-');
    busy = true;
    renderCards();
    try {
      const data = await request(access, action).catch(error => {
        if (!inventoryAction && action.generateCrow !== true) throw error;
        if (attempt !== generation || access !== token) return;
        // The host may have committed the action before its response was lost.
        // Replay the original command, including its ID and revision.
        return request(access, action);
      });
      if (attempt !== generation || access !== token) return;
      if (data?.authorized) {
        apply(data);
        return true;
      }
      else if (data) applyProjection(data);
      else {
        notify(conflict);
        const fresh = await request(access);
        if (attempt !== generation || access !== token) return;
        if (inventoryAction && fresh.authorized && fresh.revision > action.revision &&
            JSON.stringify(fresh.inventory) === JSON.stringify(inventoryRows) &&
            JSON.stringify(fresh.inventoryRecipients) === JSON.stringify(inventoryRecipients)) {
          // Other room actions can advance the revision without changing this inventory form.
          const retried = await request(access, {...action, revision:fresh.revision});
          if (attempt !== generation || access !== token) return;
          if (retried?.authorized) {
            apply(retried);
            return true;
          }
          applyProjection(retried ?? fresh);
          return;
        }
        // The host may have saved the action before the first response was lost.
        const created = action.kind === 'create-player-hero' && fresh.cards.some(card => card.id === action.id);
        const granted = action.kind === 'grant-hero-control' && fresh.assignments?.[action.id]?.includes(action.playerId);
        if (fresh.authorized && (created || granted)) {
          apply(fresh);
          return true;
        }
        else applyProjection(fresh);
      }
    } catch {
      if (attempt === generation) notify(unavailable);
    } finally {
      busy = false;
      renderCards();
    }
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!currentCard && !newCardId) return;
    const profile = crowSheet?.read();
    const card = {name:name.value, description:description.value, ...(profile && {crow:profile})};
    const creating = Boolean(newCardId);
    const action = creating ? {kind:'create-player-hero', id:newCardId, card}
      : {kind:'edit-assigned-hero', id:currentCard.id, cardRevision:currentCard.revision, card};
    void submitAction(action, data => {
      newCardId = undefined;
      currentCard = creating ? data.cards.find(entry => entry.id === action.id) : undefined;
      if (currentCard) {
        name.value = currentCard.name;
        description.value = currentCard.description;
      }
      notify('');
      applyProjection(data);
    }, creating ? 'Не удалось создать героя.'
      : 'Карточка изменилась или доступ отозван. Выберите её снова, чтобы открыть сохранённую версию.',
    'Не удалось сохранить карточку. Введённый текст остался в форме.');
  });

  sharePlayer.addEventListener('change', () => {shareButton.disabled = busy || !sharePlayer.value;});
  shareForm.addEventListener('submit', event => {
    event.preventDefault();
    if (!currentCard || !sharePlayer.value) return;
    void submitAction({kind:'grant-hero-control', id:currentCard.id, playerId:sharePlayer.value}, data => {
      notify('');
      applyProjection(data);
    }, 'Не удалось выдать доступ. Проверьте текущий список управляющих.', 'Не удалось выдать доступ к герою.');
  });

  async function followAssignments() {
    if (pending && !busy && !pendingCheck) {
      await connect(pending, replacePending);
    } else if (registration && !busy && !pendingCheck) {
      await register(registration);
    } else if (token && !busy && !pendingCheck) {
      const attempt = generation;
      const access = token;
      try {
        const projection = await request(access);
        if (attempt === generation && access === token && !busy) {
          const previous = authorized;
          applyProjection(projection);
          if (!previous && authorized) {
            notify('');
            cacheAccess(access);
          }
        }
      } catch {
        // Keep the active draft until a server response confirms an access change.
      }
    }
    setTimeout(followAssignments, 700);
  }
  setTimeout(followAssignments, 700);
  return () => authorized ? token : undefined;
}
