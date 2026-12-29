import {VttStorageBusyError} from './vttMapCache.ts';
import type {ChatUpdate} from '../scripts/vtt-static/room-service.mjs';

declare const __HEXCRAWL_STATIC_VTT__: boolean;

export const staticVtt = typeof __HEXCRAWL_STATIC_VTT__ !== 'undefined' && __HEXCRAWL_STATIC_VTT__;
let roomRuntime: ReturnType<typeof loadRoomRuntime> | undefined;
type MasterChatRequest = {
  kind: 'chat-request'; id: string; client: string; method: 'GET' | 'POST'; after: string | null; body?: string;
};
type MasterChatResponse = {kind: 'chat-response'; id: string; status: number; body: string};
type RoomChatChannel = {channel: BroadcastChannel; replies: Map<string, (response?: MasterChatResponse) => void>};
const chatChannels = new Map<string, RoomChatChannel>();

async function loadRoomRuntime() {
  const [{createLocalVttRoomService}, {createChatRelay}, {VttP2pHost, vttHostPublicKey}] = await Promise.all([
    import('../scripts/vtt-static/room-service.mjs'),
    import('../scripts/vtt-static/chat-relay.mjs'),
    import('./vttPeerTransport')
  ]);
  let hostIdentity: {key: string; publicKey: Promise<string>} | undefined;
  const chatHosts = new Map<string, AbortSignal>();
  const profileKey = (room: string) => 'hexcrawl-vtt-chat-profiles:' + room;
  const room = createLocalVttRoomService({
    chat:createChatRelay({
      readProfiles: room => JSON.parse(localStorage.getItem(profileKey(room)) ?? '[]'),
      saveProfiles: (room, profiles) => localStorage.setItem(profileKey(room), JSON.stringify(profiles))
    }),
    ownsChat: (room: string) => chatHosts.get(room)?.aborted === false,
    shareChatUpdate: (room, update) => chatChannels.get(room)?.channel.postMessage(update),
    async makePlayerUrl(playerPath: string, masterKey: string) {
      if (hostIdentity?.key !== masterKey) {
        hostIdentity = {key: masterKey, publicKey: vttHostPublicKey(masterKey)};
      }
      const url = new URL('/vtt-play.html', window.location.origin);
      url.hash = new URLSearchParams({room: playerPath.slice('/play/'.length), host: await hostIdentity.publicKey}).toString();
      return url.href;
    }
  });
  return {room, host: new VttP2pHost(), chatHosts};
}

function staticRoomRuntime() {
  return roomRuntime ??= loadRoomRuntime().catch(error => {
    roomRuntime = undefined;
    throw error;
  });
}

export async function listLocalVttRooms():Promise<{active:string[];deleted:string[]}> {
  if(!staticVtt)return {active:[],deleted:[]};
  const {room}=await staticRoomRuntime();
  return room.listMasterRooms();
}

export async function listLocalVttGameAccess():Promise<Record<string,boolean>>{
  if(!staticVtt)return {};
  const {room}=await staticRoomRuntime();return room.listMasterGameAccess();
}

export async function fetchVttRoom(url: URL, init?: RequestInit): Promise<Response> {
  if (!staticVtt) return fetch(url, init);
  const request = new Request(url, init);
  const {room, chatHosts} = await staticRoomRuntime();
  request.signal.throwIfAborted();
  const masterKey = request.headers.get('authorization')?.match(/^Bearer ([\w-]{32})$/)?.[1];
  if (masterKey && chatHosts.get(masterKey)?.aborted !== false && url.origin === location.origin &&
      url.pathname === '/state' && url.searchParams.get('view') === 'chat' &&
      !request.headers.has('x-preview-room') && (request.method === 'GET' || request.method === 'POST')) {
    const relay = chatChannels.get(masterKey);
    if (relay) {
      const body = request.method === 'POST' ? await request.text() : undefined;
      request.signal.throwIfAborted();
      return forwardMasterChat(relay, {
        kind:'chat-request', id:crypto.randomUUID(), client:request.headers.get('x-vtt-chat-client') ?? '',
        method:request.method, after:url.searchParams.get('after'), body
      }, request.signal);
    }
  }
  const pending = room.request(request).then(response => {
    if (response.headers.get('x-vtt-storage-busy') === '1') throw new VttStorageBusyError();
    return response;
  });
  // Local handlers are not native fetch: honor launch cancellation even if
  // a background tab or stalled artwork request is delaying the response.
  if (url.pathname !== '/open' && url.pathname !== '/activate') return pending;
  return new Promise<Response>((resolve,reject) => {
    const abort = () => reject(request.signal.reason);
    if(request.signal.aborted) abort();
    else request.signal.addEventListener('abort',abort,{once:true});
    pending.then(resolve,reject).finally(()=>request.signal.removeEventListener('abort',abort));
  });
}

function forwardMasterChat(relay: RoomChatChannel, message: MasterChatRequest, signal: AbortSignal) {
  return new Promise<Response>((resolve, reject) => {
    const finish = (reply?: MasterChatResponse) => {
      clearTimeout(timeout);
      signal.removeEventListener('abort', abort);
      relay.replies.delete(message.id);
      if (reply) resolve(new Response(reply.body, {status:reply.status, headers:{'content-type':'application/json'}}));
      else reject(signal.reason ?? new Error('Chat host did not respond'));
    };
    const abort = () => finish();
    const timeout = setTimeout(finish, 2000);
    relay.replies.set(message.id, finish);
    signal.addEventListener('abort', abort, {once:true});
    try { relay.channel.postMessage(message); } catch { finish(); }
  });
}

export function retainVttChat(masterKey: string): (() => void) | undefined {
  if (!staticVtt) return undefined;
  // The host serializes actions. Other open master tabs retain an in-memory copy for handover.
  // A tab with an earlier relay must not receive the new private roll snapshots.
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('hexcrawl-vtt-chat-v2:' + masterKey) : undefined;
  const replies: RoomChatChannel['replies'] = new Map();
  if (channel) {
    chatChannels.set(masterKey, {channel, replies});
    channel.onmessage = ({data}: MessageEvent<ChatUpdate | MasterChatRequest | MasterChatResponse>) => {
      if (!data) return;
      if (data.kind === 'chat-response') {
        replies.get(data.id)?.(data);
        return;
      }
      void staticRoomRuntime().then(async ({room, chatHosts}) => {
        if (chatChannels.get(masterKey)?.channel !== channel) return;
        if (data.kind !== 'chat-request') {
          room.receiveChatUpdate(masterKey, data);
          return;
        }
        if (chatHosts.get(masterKey)?.aborted !== false) return;
        const url = new URL('/state?view=chat', location.origin);
        if (data.after) url.searchParams.set('after', data.after);
        const response = await room.request(new Request(url, {
          method:data.method, body:data.body, headers:{authorization:'Bearer ' + masterKey, 'x-vtt-chat-client':data.client}
        }));
        channel.postMessage({kind:'chat-response', id:data.id, status:response.status, body:await response.text()});
      }).catch(() => {});
    };
    channel.postMessage({kind:'chat-snapshot-request'});
  }
  return () => {
    if (chatChannels.get(masterKey)?.channel === channel) chatChannels.delete(masterKey);
    for (const reply of replies.values()) reply();
    channel?.close();
    void roomRuntime?.then(({room}) => room.clearChat(masterKey)).catch(() => {});
  };
}

export function listenForVttGuests(playerPath: string | null | undefined, masterKey: string): (() => void) | undefined {
  if (!staticVtt) return undefined;
  const invite = playerPath ? /^\/play\/([\w-]{22})$/.exec(playerPath)?.[1] : undefined;
  const controller = new AbortController();
  const listen = async () => {
    const {room, host, chatHosts} = await staticRoomRuntime();
    if (controller.signal.aborted) return;
    try {
      chatHosts.set(masterKey, controller.signal);
      if (invite) host.listen(invite, masterKey, request => room.request(request));
      if (!controller.signal.aborted) {
        await new Promise<void>(resolve => controller.signal.addEventListener('abort', () => resolve(), {once: true}));
      }
    } finally {
      if (chatHosts.get(masterKey) === controller.signal) chatHosts.delete(masterKey);
      if (invite && playerPath) {
        const revoked = await room.isInviteRevoked(playerPath).catch(() => false);
        host.unlisten(invite, revoked);
      }
    }
  };
  // Only one master tab hosts the room, including when its guest link is closed.
  const listening = navigator.locks
    ? navigator.locks.request('hexcrawl-vtt-host:' + masterKey, {signal: controller.signal}, listen)
    : listen();
  void listening.catch(() => {});
  return () => controller.abort();
}
