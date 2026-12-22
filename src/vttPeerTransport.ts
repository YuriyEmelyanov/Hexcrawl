import {finalizeEvent, generateSecretKey, getPublicKey, verifyEvent, type Event as NostrEvent} from 'nostr-tools/pure';

const relays = ['wss://nos.lol', 'wss://purplerelay.com', 'wss://relay.primal.net'];
const iceServers = [{urls: 'stun:stun.cloudflare.com:3478'}];
const eventKind = 24347;
const subscription = 'hexcrawl-vtt-1';
const channelName = 'hexcrawl-vtt-1';
const invitationPattern = /^[\w-]{22}$/;
const publicKeyPattern = /^[a-f0-9]{64}$/;
const connectionTimeout = 24000;
const iceTimeout = 4500;
const attemptLifetime = 30000;
const maxPeersPerInvite = 24;
const requestSize = 64 * 1024;
const packetSize = 512 * 1024;
const chunkSize = 8192;
const maxConcurrentRequests = 8;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

type Signal = {kind: 'offer' | 'answer'; attempt: string; sdp: string};
type InviteSecret = {topic: string; key: CryptoKey};
type RequestPacket = {view: string; method: string; body: string | null; travelAfter: string | null; heroAccess: string | null;
  chatAfter: string | null; chatClient: string | null; historyKind: string | null; historyField: string | null; historyQuery: string | null; historyUntil: string | null;
  historyLanguage: string | null; asset: string | null};
type GuestHandler = (request: Request) => Promise<Response>;

const digest = (label: string, value: string) => crypto.subtle.digest('SHA-256', encoder.encode(`${label}\n${value}`));
const hex = (bytes: ArrayBuffer) => Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');

async function hostSecret(masterKey: string) {
  return new Uint8Array(await digest('hexcrawl-vtt-host-identity-v1', masterKey));
}

export async function vttHostPublicKey(masterKey: string) {
  return getPublicKey(await hostSecret(masterKey));
}

async function inviteSecret(invite: string): Promise<InviteSecret> {
  if (!invitationPattern.test(invite)) throw new TypeError('Invalid invitation');
  const [topic, keyBytes] = await Promise.all([
    digest('hexcrawl-vtt-signal-topic-v1', invite), digest('hexcrawl-vtt-signal-key-v1', invite)
  ]);
  return {topic: hex(topic), key: await crypto.subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['encrypt', 'decrypt'])};
}

function encodeBytes(bytes: Uint8Array) {
  let value = '';
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    value += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(value);
}

const decodeBytes = (text: string) => Uint8Array.from(atob(text), character => character.charCodeAt(0));

async function signedSignal(signal: Signal, secret: InviteSecret, signingKey: Uint8Array): Promise<NostrEvent> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({name: 'AES-GCM', iv, additionalData: encoder.encode(secret.topic)},
    secret.key, encoder.encode(JSON.stringify(signal)));
  const envelope = new Uint8Array(iv.length + encrypted.byteLength);
  envelope.set(iv);
  envelope.set(new Uint8Array(encrypted), iv.length);
  return finalizeEvent({kind: eventKind, created_at: Math.floor(Date.now() / 1000),
    tags: [['t', secret.topic]], content: encodeBytes(envelope)}, signingKey);
}

async function readSignal(event: NostrEvent, secret: InviteSecret): Promise<Signal | null> {
  try {
    const envelope = decodeBytes(event.content);
    const text = await crypto.subtle.decrypt({name: 'AES-GCM', iv: envelope.subarray(0, 12),
      additionalData: encoder.encode(secret.topic)}, secret.key, envelope.subarray(12));
    const signal = JSON.parse(decoder.decode(text)) as Signal;
    if (!signal || (signal.kind !== 'offer' && signal.kind !== 'answer') ||
      typeof signal.attempt !== 'string' || !/^[a-f0-9-]{36}$/.test(signal.attempt) ||
      typeof signal.sdp !== 'string' || signal.sdp.length > 20000) return null;
    return signal;
  } catch {
    return null;
  }
}

class Signaling {
  private topics = new Map<string, (event: NostrEvent) => void>();
  private sockets = new Set<WebSocket>();
  private reconnect = new Set<ReturnType<typeof setTimeout>>();

  listen(topic: string, receive: (event: NostrEvent) => void) {
    this.topics.set(topic, receive);
    if (this.sockets.size === 0 && this.reconnect.size === 0) {
      for (const relay of relays) this.open(relay);
    } else {
      for (const socket of this.sockets) this.subscribe(socket);
    }
  }

  unlisten(topic: string) {
    this.topics.delete(topic);
    if (this.topics.size === 0) this.close();
    else for (const socket of this.sockets) this.subscribe(socket);
  }

  publish(event: NostrEvent) {
    for (const socket of this.sockets) this.send(socket, ['EVENT', event]);
  }

  close() {
    this.topics.clear();
    for (const timeout of this.reconnect) clearTimeout(timeout);
    this.reconnect.clear();
    for (const socket of this.sockets) socket.close();
    this.sockets.clear();
  }

  private send(socket: WebSocket, value: unknown) {
    if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(value));
  }

  private subscribe(socket: WebSocket) {
    if (this.topics.size === 0) return;
    this.send(socket, ['REQ', subscription, {kinds: [eventKind], '#t': [...this.topics.keys()], limit: 0}]);
  }

  private open(relay: string) {
    const socket = new WebSocket(relay);
    this.sockets.add(socket);
    socket.onopen = () => this.subscribe(socket);
    socket.onclose = () => {
      if (!this.sockets.delete(socket) || this.topics.size === 0) return;
      const retry = setTimeout(() => {
        this.reconnect.delete(retry);
        if (this.topics.size > 0) this.open(relay);
      }, 4000);
      this.reconnect.add(retry);
    };
    socket.onmessage = ({data}) => {
      if (typeof data !== 'string' || data.length > 48000) return;
      try {
        const packet = JSON.parse(data);
        if (!Array.isArray(packet) || packet[0] !== 'EVENT' || packet[1] !== subscription) return;
        const event = packet[2] as NostrEvent;
        if (!event || event.kind !== eventKind || typeof event.content !== 'string' ||
          !Number.isSafeInteger(event.created_at) || Math.abs(Date.now() / 1000 - event.created_at) > 90 ||
          !Array.isArray(event.tags) || event.tags.length !== 1 || event.tags[0]?.[0] !== 't') return;
        this.topics.get(event.tags[0][1])?.(event);
      } catch {
        // A public relay can send unrelated or invalid messages at any time.
      }
    };
  }
}

function waitForIce(peer: RTCPeerConnection) {
  if (peer.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise<void>(resolve => {
    const finish = () => {
      clearTimeout(timer);
      peer.removeEventListener('icegatheringstatechange', changed);
      peer.removeEventListener('connectionstatechange', changed);
      resolve();
    };
    const changed = () => {
      if (peer.iceGatheringState === 'complete' || peer.connectionState === 'closed') finish();
    };
    const timer = setTimeout(finish, iceTimeout);
    peer.addEventListener('icegatheringstatechange', changed);
    peer.addEventListener('connectionstatechange', changed);
  });
}

function watchPeer(peer: RTCPeerConnection, close: () => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  peer.addEventListener('connectionstatechange', () => {
    if (timer !== undefined) clearTimeout(timer);
    if (peer.connectionState === 'failed') close();
    if (peer.connectionState === 'disconnected') timer = setTimeout(close, 2500);
  });
}

// A reliable ordered channel carries framed messages. Splitting each logical
// packet keeps messages below the negotiated size even on older browsers.
class Packets {
  private tail = Promise.resolve();
  private received: string[] = [];
  private receivedLength = 0;

  constructor(private channel: RTCDataChannel, receive: (value: unknown) => void) {
    channel.bufferedAmountLowThreshold = 64 * 1024;
    channel.addEventListener('message', ({data}) => {
      if (typeof data !== 'string' || (data[0] !== '+' && data[0] !== '.') || data.length > chunkSize + 2 ||
        this.receivedLength + data.length > packetSize) {
        channel.close();
        return;
      }
      this.received.push(data.slice(1));
      this.receivedLength += data.length;
      if (data[0] === '+') return;
      const message = this.received.join('');
      this.received = [];
      this.receivedLength = 0;
      try { receive(JSON.parse(message)); } catch { channel.close(); }
    });
  }

  send(value: unknown) {
    const text = JSON.stringify(value);
    const result = this.tail.then(async () => {
      for (let start = 0; start < text.length;) {
        let end = Math.min(start + chunkSize, text.length);
        if (end < text.length && text.charCodeAt(end - 1) >= 0xd800 && text.charCodeAt(end - 1) <= 0xdbff) end--;
        if (this.channel.bufferedAmount > this.channel.bufferedAmountLowThreshold) await this.waitForBuffer();
        if (this.channel.readyState !== 'open') throw new Error('VTT peer unavailable');
        this.channel.send((end === text.length ? '.' : '+') + text.slice(start, end));
        start = end;
      }
    });
    this.tail = result.catch(() => {});
    return result;
  }

  private waitForBuffer() {
    if (this.channel.readyState !== 'open') return Promise.reject(new Error('VTT peer unavailable'));
    return new Promise<void>((resolve, reject) => {
      const finish = (error?: Error) => {
        clearTimeout(timer);
        this.channel.removeEventListener('bufferedamountlow', drained);
        this.channel.removeEventListener('close', closed);
        if (error) reject(error);
        else resolve();
      };
      const drained = () => finish();
      const closed = () => finish(new Error('VTT peer unavailable'));
      const timer = setTimeout(closed, connectionTimeout);
      this.channel.addEventListener('bufferedamountlow', drained);
      this.channel.addEventListener('close', closed);
      if (this.channel.bufferedAmount <= this.channel.bufferedAmountLowThreshold) drained();
    });
  }
}

function guestRequest(invite: string, value: Partial<RequestPacket> | null, signal: AbortSignal): Request | null {
  const historyView = value?.view === 'movement-history' || value?.view === 'roll-history' || value?.view === 'game-history';
  const battleAsset=value?.view==='battle-scene-asset';
  const battle=value?.view==='battle-scene';
  if (!value || (value.method !== 'GET' && value.method !== 'POST') ||
    (value.view !== '' && value.view !== 'player' && value.view !== 'heroes' && value.view !== 'chat' && !historyView && !battleAsset && !battle) ||
    ((historyView || battleAsset) && value.method !== 'GET') ||
    (battleAsset && (typeof value.asset !== 'string' || !/^[a-f0-9-]{36}$/i.test(value.asset))) ||
    (value.method === 'POST' && (typeof value.body !== 'string' || encoder.encode(value.body).length > requestSize))) return null;
  const url = new URL('/state', window.location.origin);
  if (value.view) url.searchParams.set('view', value.view);
  if (battleAsset && value.asset) url.searchParams.set('asset',value.asset);
  const headers = new Headers({'x-preview-room': '/play/' + invite});
  if (value.method === 'POST') headers.set('content-type', 'application/json');
  if (typeof value.travelAfter === 'string' && /^\d{1,16}$/.test(value.travelAfter)) headers.set('x-vtt-travel-after', value.travelAfter);
  if ((value.view !== 'chat' || value.method === 'POST') &&
    typeof value.heroAccess === 'string' && publicKeyPattern.test(value.heroAccess)) {
    headers.set('x-vtt-hero-access', value.heroAccess);
  }
  if (value.view === 'chat' || historyView) {
    if (typeof value.chatAfter === 'string' && value.chatAfter.length <= 128) url.searchParams.set('after', value.chatAfter);
  }
  if (value.view === 'game-history') {
    if (typeof value.historyKind === 'string' && value.historyKind.length <= 8) url.searchParams.set('kind',value.historyKind);
    if (typeof value.historyField === 'string' && value.historyField.length <= 5) url.searchParams.set('field',value.historyField);
    if (typeof value.historyUntil === 'string' && /^\d{1,16}$/.test(value.historyUntil)) url.searchParams.set('until',value.historyUntil);
    if (typeof value.historyQuery === 'string' && value.historyQuery.length <= 120) url.searchParams.set('query',value.historyQuery);
    if (value.historyLanguage === 'ru' || value.historyLanguage === 'en') url.searchParams.set('lang',value.historyLanguage);
  }
  if (value.view === 'chat' || value.view === 'roll-history' || value.view === 'game-history') {
    if (typeof value.chatClient === 'string' && /^[\da-f-]{36}$/i.test(value.chatClient)) {
      headers.set('x-vtt-chat-client', value.chatClient);
    }
  }
  return new Request(url, {method: value.method, headers, body: value.method === 'POST' ? value.body : null, signal});
}

function availableResponse(status: number, revoked = false) {
  return Response.json({error: 'Room unavailable', ...(revoked ? {revoked: true} : {})}, {status});
}

class HostChannel {
  private packets: Packets;
  private requests = new Map<number, AbortController>();
  private closed = false;

  constructor(private channel: RTCDataChannel, private invite: string, private handle: GuestHandler) {
    this.packets = new Packets(channel, value => this.receive(value));
    channel.addEventListener('close', () => this.stop());
  }

  async revoke() {
    this.stop();
    await this.packets.send(['revoked']).catch(() => {});
  }

  close() {
    this.stop();
    this.channel.close();
  }

  private stop() {
    this.closed = true;
    for (const request of this.requests.values()) request.abort();
    this.requests.clear();
  }

  private receive(value: unknown) {
    if (this.closed || !Array.isArray(value) || !Number.isSafeInteger(value[1]) || value[1] < 1) return;
    const [type, id, fields] = value;
    if (type === 'cancel') this.requests.get(id)?.abort();
    if (type !== 'request' || this.requests.has(id)) return;
    if (this.requests.size >= maxConcurrentRequests) {
      void this.packets.send(['error', id]).catch(() => {});
      return;
    }
    const controller = new AbortController();
    const request = guestRequest(this.invite, fields, controller.signal);
    this.requests.set(id, controller);
    void this.respond(id, controller, request);
  }

  private async respond(id: number, controller: AbortController, request: Request | null) {
    let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
    const cancel = () => { void reader?.cancel().catch(() => {}); };
    try {
      const response = request ? await this.handle(request) : availableResponse(405);
      if (controller.signal.aborted) { await response.body?.cancel(); return; }
      reader = response.body?.getReader();
      controller.signal.addEventListener('abort', cancel, {once:true});
      await this.packets.send(['response', id, response.status, response.headers.get('content-type'), Boolean(reader)]);
      if (reader) {
        while (!controller.signal.aborted) {
          const {done, value} = await reader.read();
          if (done) break;
          for (let offset = 0; offset < value.length && !controller.signal.aborted; offset += chunkSize) {
            await this.packets.send(['data', id, encodeBytes(value.subarray(offset, offset + chunkSize))]);
          }
        }
      }
      if (!controller.signal.aborted) await this.packets.send(['end', id]);
    } catch {
      if (!controller.signal.aborted) await this.packets.send(['error', id]).catch(() => {});
    } finally {
      cancel();
      controller.signal.removeEventListener('abort', cancel);
      this.requests.delete(id);
    }
  }
}

type GuestRequest = {
  resolve: (response: Response) => void;
  reject: (reason: Error) => void;
  cleanup: () => void;
  refresh: () => void;
  controller?: ReadableStreamDefaultController<Uint8Array>;
};

class GuestChannel {
  private packets: Packets;
  private requests = new Map<number, GuestRequest>();
  private nextId = 0;

  constructor(private channel: RTCDataChannel, private revoke: () => void) {
    this.packets = new Packets(channel, value => this.receive(value));
    channel.addEventListener('close', () => this.close());
  }

  get ready() { return this.channel.readyState === 'open'; }

  close() {
    for (const id of this.requests.keys()) this.fail(id, new Error('VTT peer unavailable'));
    this.channel.close();
  }

  request(request: Request, fields: RequestPacket) {
    if (this.requests.size >= maxConcurrentRequests) return Promise.reject(new Error('Too many VTT requests'));
    const id = ++this.nextId;
    return new Promise<Response>((resolve, reject) => {
      const abort = () => {
        this.fail(id, new Error('VTT request cancelled'));
        void this.packets.send(['cancel', id]).catch(() => {});
      };
      let timeout: ReturnType<typeof setTimeout>;
      const refresh = () => {
        clearTimeout(timeout);
        timeout = setTimeout(() => {
          this.fail(id, new Error('VTT response timed out'));
          void this.packets.send(['cancel', id]).catch(() => {});
        }, connectionTimeout);
      };
      const cleanup = () => {
        clearTimeout(timeout);
        request.signal.removeEventListener('abort', abort);
      };
      this.requests.set(id, {resolve, reject, cleanup, refresh});
      refresh();
      request.signal.addEventListener('abort', abort, {once:true});
      if (request.signal.aborted) { abort(); return; }
      void this.packets.send(['request', id, fields]).catch(error => this.fail(id, error));
    });
  }

  private fail(id: number, error: Error) {
    const request = this.requests.get(id);
    if (!request) return;
    this.requests.delete(id);
    request.cleanup();
    if (request.controller) request.controller.error(error);
    else request.reject(error);
  }

  private receive(value: unknown) {
    if (!Array.isArray(value)) return;
    const [type, id] = value;
    if (type === 'revoked') {
      this.revoke();
      for (const request of this.requests.values()) {
        if (request.controller) request.controller.error(new Error('VTT invitation revoked'));
        else request.resolve(availableResponse(404, true));
        request.cleanup();
      }
      this.requests.clear();
      this.channel.close();
      return;
    }
    const request = this.requests.get(id);
    if (!request) return;
    if (type === 'response') {
      const [, , status, contentType, hasBody] = value;
      request.refresh();
      const body = hasBody ? new ReadableStream<Uint8Array>({
        start: controller => { request.controller = controller; },
        cancel: () => {
          this.requests.delete(id);
          request.cleanup();
          void this.packets.send(['cancel', id]).catch(() => {});
        }
      }) : null;
      request.resolve(new Response(body, {status, headers: contentType ? {'content-type': contentType} : undefined}));
    }
    if (type === 'data' && request.controller && typeof value[2] === 'string' && value[2].length <= chunkSize * 2) {
      request.refresh();
      request.controller.enqueue(decodeBytes(value[2]));
    }
    if (type === 'end') {
      this.requests.delete(id);
      request.cleanup();
      request.controller?.close();
    }
    if (type === 'error') this.fail(id, new Error('VTT response failed'));
  }
}

type HostAttempt = {close: () => void; receivedOffers: Set<string>; channel?: HostChannel; answer?: Signal};
type HostInvitation = {
  masterKey: string;
  handle: GuestHandler;
  attempts: Map<string, HostAttempt>;
  topic?: string;
};

export class VttP2pHost {
  private signaling = new Signaling();
  private invitations = new Map<string, HostInvitation>();

  listen(invite: string, masterKey: string, handle: GuestHandler) {
    const existing = this.invitations.get(invite);
    if (existing?.masterKey === masterKey) { existing.handle = handle; return; }
    this.unlisten(invite);
    const invitation: HostInvitation = {masterKey, handle, attempts: new Map()};
    this.invitations.set(invite, invitation);
    void Promise.all([inviteSecret(invite), hostSecret(masterKey)]).then(([secret, signingKey]) => {
      if (this.invitations.get(invite) !== invitation) return;
      invitation.topic = secret.topic;
      this.signaling.listen(secret.topic, event => {
        void this.receiveOffer(event, invite, invitation, secret, signingKey).catch(() => {});
      });
    }).catch(() => { if (this.invitations.get(invite) === invitation) this.unlisten(invite); });
  }

  unlisten(invite: string, revoked = false) {
    const invitation = this.invitations.get(invite);
    if (!invitation) return;
    this.invitations.delete(invite);
    if (invitation.topic) this.signaling.unlisten(invitation.topic);
    for (const attempt of invitation.attempts.values()) {
      if (revoked && attempt.channel) {
        void attempt.channel.revoke();
        setTimeout(attempt.close, 350);
      } else attempt.close();
    }
  }

  close() {
    for (const invite of this.invitations.keys()) this.unlisten(invite);
    this.signaling.close();
  }

  private async receiveOffer(event: NostrEvent, invite: string, invitation: HostInvitation, secret: InviteSecret, signingKey: Uint8Array) {
    const offer = await readSignal(event, secret);
    if (this.invitations.get(invite) !== invitation || !offer || offer.kind !== 'offer' || !verifyEvent(event)) return;
    const id = `${event.pubkey}:${offer.attempt}`;
    const existing = invitation.attempts.get(id);
    if (existing) {
      if (!existing.answer || existing.receivedOffers.has(event.id) || existing.receivedOffers.size >= 16) return;
      existing.receivedOffers.add(event.id);
      const answer = await signedSignal(existing.answer, secret, signingKey);
      if (this.invitations.get(invite) === invitation && invitation.attempts.get(id) === existing) this.signaling.publish(answer);
      return;
    }
    if (invitation.attempts.size >= maxPeersPerInvite) return;
    const peer = new RTCPeerConnection({iceServers});
    const close = () => {
      clearTimeout(expire);
      invitation.attempts.delete(id);
      attempt.channel?.close();
      peer.close();
    };
    const expire = setTimeout(close, attemptLifetime);
    const attempt: HostAttempt = {close, receivedOffers: new Set([event.id])};
    invitation.attempts.set(id, attempt);
    watchPeer(peer, close);
    peer.ondatachannel = ({channel}) => {
      if (channel.label !== channelName || attempt.channel || this.invitations.get(invite) !== invitation) { channel.close(); return; }
      attempt.channel = new HostChannel(channel, invite, request => invitation.handle(request));
      channel.addEventListener('open', () => clearTimeout(expire), {once:true});
      channel.addEventListener('close', close, {once:true});
      if (channel.readyState === 'open') clearTimeout(expire);
    };
    try {
      await peer.setRemoteDescription({type: 'offer', sdp: offer.sdp});
      await peer.setLocalDescription(await peer.createAnswer());
      await waitForIce(peer);
      if (this.invitations.get(invite) !== invitation || invitation.attempts.get(id) !== attempt) return;
      const sdp = peer.localDescription?.sdp;
      if (!sdp) throw new Error('VTT answer unavailable');
      attempt.answer = {kind: 'answer', attempt: offer.attempt, sdp};
      const answer = await signedSignal(attempt.answer, secret, signingKey);
      if (this.invitations.get(invite) === invitation && invitation.attempts.get(id) === attempt) this.signaling.publish(answer);
    } catch { close(); }
  }
}

export class VttP2pGuest {
  private connecting?: Promise<GuestChannel>;
  private channel?: GuestChannel;
  private disconnect?: () => void;
  private closed = false;
  private revoked = false;

  constructor(private invite: string, private hostPublicKey: string) {}

  get connected() { return !this.closed && !this.revoked && this.channel?.ready === true; }

  async request(request: Request) {
    if (this.revoked) return availableResponse(404, true);
    if (this.closed || !invitationPattern.test(this.invite) || !publicKeyPattern.test(this.hostPublicKey)) return availableResponse(404);
    const url = new URL(request.url);
    if (url.pathname !== '/state' || (request.method !== 'GET' && request.method !== 'POST')) return availableResponse(405);
    const body = request.method === 'POST' ? await request.text() : null;
    if (body && encoder.encode(body).length > requestSize) return availableResponse(413);
    if (request.signal.aborted) throw new Error('VTT request cancelled');
    const fields = {view: url.searchParams.get('view') ?? '', method: request.method, body,
      travelAfter: request.headers.get('x-vtt-travel-after'), heroAccess: request.headers.get('x-vtt-hero-access'),
      chatAfter:url.searchParams.get('after'), chatClient:request.headers.get('x-vtt-chat-client'),
      historyKind:url.searchParams.get('kind'),historyField:url.searchParams.get('field'),historyQuery:url.searchParams.get('query'),
      historyUntil:url.searchParams.get('until'),
      historyLanguage:url.searchParams.get('lang'),asset:url.searchParams.get('asset')};
    const channel = this.channel?.ready ? this.channel : await this.open();
    if (this.revoked) return availableResponse(404, true);
    return channel.request(request, fields);
  }

  close() {
    this.closed = true;
    this.disconnect?.();
    this.channel = undefined;
  }

  private open() {
    if (this.connecting) return this.connecting;
    this.disconnect?.();
    this.connecting = this.connect().finally(() => { this.connecting = undefined; });
    return this.connecting;
  }

  private async connect() {
    const secret = await inviteSecret(this.invite);
    if (this.closed) throw new Error('VTT peer unavailable');
    const signaling = new Signaling();
    const attempt = crypto.randomUUID();
    const signingKey = generateSecretKey();
    const peer = new RTCPeerConnection({iceServers});
    const channel = peer.createDataChannel(channelName);
    let rejectJoin: (error: Error) => void;
    let repeat: ReturnType<typeof setInterval> | undefined;
    let receivedAnswer = false;
    let connected = false;
    const guest = new GuestChannel(channel, () => { this.revoked = true; });
    const closedError = new Error('VTT peer unavailable');
    const joined = new Promise<void>((resolve, reject) => {
      rejectJoin = reject;
      channel.addEventListener('open', () => resolve(), {once:true});
      channel.addEventListener('close', () => reject(closedError), {once:true});
      channel.addEventListener('error', () => reject(closedError), {once:true});
    });
    const stop = () => {
      if (this.disconnect === stop) this.disconnect = undefined;
      if (this.channel === guest) this.channel = undefined;
      rejectJoin(closedError);
      guest.close();
      peer.close();
    };
    this.disconnect = stop;
    watchPeer(peer, stop);
    channel.addEventListener('close', stop, {once:true});
    const timeout = setTimeout(stop, connectionTimeout);
    const connect = async () => {
      await peer.setLocalDescription(await peer.createOffer());
      await waitForIce(peer);
      if (this.closed || peer.connectionState === 'closed') throw closedError;
      const sdp = peer.localDescription?.sdp;
      if (!sdp) throw closedError;
      const offer: Signal = {kind: 'offer', attempt, sdp};
      signaling.listen(secret.topic, event => {
        if (receivedAnswer || event.pubkey !== this.hostPublicKey || !verifyEvent(event)) return;
        void readSignal(event, secret).then(answer => {
          if (receivedAnswer || !answer || answer.kind !== 'answer' || answer.attempt !== attempt) return;
          receivedAnswer = true;
          return peer.setRemoteDescription({type: 'answer', sdp: answer.sdp});
        }).catch(stop);
      });
      const publish = () => {
        if (!receivedAnswer) void signedSignal(offer, secret, signingKey).then(event => signaling.publish(event)).catch(stop);
      };
      repeat = setInterval(publish, 1800);
      publish();
    };
    try {
      await Promise.all([connect(), joined]);
      if (this.closed || !guest.ready) throw closedError;
      connected = true;
      this.channel = guest;
      return guest;
    } finally {
      clearTimeout(timeout);
      if (repeat !== undefined) clearInterval(repeat);
      signaling.close();
      if (!connected) stop();
    }
  }
}
