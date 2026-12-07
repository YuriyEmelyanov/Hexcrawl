import {heroAccessFile, isHeroAccessToken, readHeroAccessFile} from '/vtt-hero-access.mjs';

export function setupHeroAccess(path, headers, fragment) {
  const get = id => document.getElementById(id);
  const panel = get('player-heroes');
  const fileInput = get('hero-access-file');
  const exportButton = get('hero-access-export');
  const form = get('assigned-hero-form');
  const cardsList = get('assigned-heroes');
  const name = get('assigned-hero-name');
  const description = get('assigned-hero-description');
  const status = get('hero-player-status');
  const cacheKey = 'hex-vtt-hero-access:v1:' + path;
  let token;
  let authorized = false;
  let cards = [];
  let currentCard;
  let busy = false;
  let generation = 0;
  let revision = -1;
  const notify = message => {status.textContent = message; status.hidden = !message;};

  function readCache() {
    try {return localStorage.getItem(cacheKey);} catch {return null;}
  }

  function cacheAccess(value) {
    try {
      if (value) localStorage.setItem(cacheKey, value);
      else localStorage.removeItem(cacheKey);
    } catch {
      if (value) notify('Браузер не сохранил доступ. Сохраните JSON для повторного входа.');
    }
  }

  function renderCards() {
    exportButton.hidden = !authorized;
    cardsList.replaceChildren(...cards.map(card => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'secondary';
      button.textContent = card.name;
      button.disabled = busy;
      button.setAttribute('aria-pressed', String(currentCard?.id === card.id));
      button.addEventListener('click', () => {
        currentCard = card;
        name.value = card.name;
        description.value = card.description;
        notify('');
        renderCards();
      });
      return button;
    }));
    get('assigned-heroes-empty').hidden = !authorized || cards.length > 0;
    form.hidden = !currentCard;
    if (!currentCard) name.value = description.value = '';
  }

  async function request(access, action) {
    const response = await fetch('/state?view=heroes', {
      headers:{...headers, 'x-vtt-hero-access':access, ...(action && {'content-type':'application/json'})},
      ...(action && {method:'POST', body:JSON.stringify(action)}),
      signal:AbortSignal.timeout(4500)
    });
    if (response.status === 404) return {authorized:false, cards:[], revision:0};
    if (response.status === 409 && action) return null;
    if (!response.ok) throw new Error('Hero access unavailable');
    const data = await response.json();
    return action ? data.view : data;
  }

  function applyProjection(data, resetDraft = false) {
    if (!data.authorized) {
      const attempted = token;
      token = undefined;
      if (readCache() === attempted) cacheAccess(null);
      authorized = false;
      cards = [];
      currentCard = undefined;
      renderCards();
      notify('Доступ к героям недействителен. Откройте новую личную ссылку или JSON доступа.');
      return;
    }
    if (data.revision < revision) return;
    revision = data.revision;
    authorized = true;
    if (resetDraft) currentCard = undefined;
    if (currentCard && !data.cards.some(card => card.id === currentCard.id)) {
      currentCard = undefined;
      notify('Назначение этой карточки изменилось.');
    }
    if (resetDraft || JSON.stringify(cards) !== JSON.stringify(data.cards) || exportButton.hidden) {
      cards = data.cards;
      renderCards();
    }
  }

  async function connect(access) {
    const attempt = ++generation;
    try {
      const data = await request(access);
      if (attempt !== generation) return;
      if (!data.authorized) {
        if (access === readCache()) cacheAccess(null);
        if (access === token) applyProjection(data);
        else notify('Доступ к героям недействителен. Откройте новую личную ссылку или JSON доступа.');
        return;
      }
      const switchedAccess = token !== access;
      token = access;
      revision = -1;
      notify('');
      applyProjection(data, switchedAccess);
      cacheAccess(access);
    } catch {
      if (attempt === generation) notify('Не удалось проверить доступ к героям. Повторите вход.');
    }
  }

  function readInvitation(hash) {
    const invitation = new URLSearchParams(hash).get('hero-access');
    if (invitation !== null) history.replaceState(history.state, '', location.pathname + location.search);
    return invitation;
  }
  const invitation = readInvitation(fragment);
  const cached = readCache();
  panel.hidden = false;
  // Reissued invitations can navigate within the existing room document.
  window.addEventListener('hashchange', () => {
    const next = readInvitation(location.hash.slice(1));
    if (next === null) return;
    panel.open = true;
    if (isHeroAccessToken(next)) void connect(next);
    else notify('Доступ к героям недействителен. Откройте новую личную ссылку или JSON доступа.');
  });
  const access = isHeroAccessToken(invitation) ? invitation : cached;
  if (isHeroAccessToken(access)) {
    panel.open = true;
    // Retry a failed first network read in the same tab. Persist only verified access.
    token = access;
    void connect(access);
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

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!authorized || !token || !currentCard || busy) return;
    const access = token;
    const attempt = ++generation;
    const action = {kind:'edit-assigned-hero', id:currentCard.id, cardRevision:currentCard.revision,
      card:{name:name.value, description:description.value}};
    busy = true;
    fileInput.disabled = true;
    get('save-assigned-hero').disabled = true;
    renderCards();
    try {
      const data = await request(access, action);
      if (attempt !== generation) return;
      if (data) {
        currentCard = undefined;
        notify('');
        applyProjection(data);
      } else {
        notify('Карточка изменилась или доступ отозван. Выберите её снова, чтобы открыть сохранённую версию.');
        const projection = await request(access);
        if (attempt === generation && access === token) applyProjection(projection);
      }
    } catch {
      if (attempt === generation) notify('Не удалось сохранить карточку. Введённый текст остался в форме.');
    } finally {
      busy = false;
      fileInput.disabled = false;
      get('save-assigned-hero').disabled = false;
      renderCards();
    }
  });

  async function followAssignments() {
    if (token && !busy) {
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
}
