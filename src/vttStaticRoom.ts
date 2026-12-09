declare const __HEXCRAWL_STATIC_VTT__: boolean;

export const staticVtt = typeof __HEXCRAWL_STATIC_VTT__ !== 'undefined' && __HEXCRAWL_STATIC_VTT__;
let roomRuntime: ReturnType<typeof loadRoomRuntime> | undefined;
const chatChannels = new Map<string, BroadcastChannel>();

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
    shareChatUpdate: (room, update) => chatChannels.get(room)?.postMessage(update),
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

export async function fetchVttRoom(url: URL, init?: RequestInit): Promise<Response> {
  if (!staticVtt) return fetch(url, init);
  const request = new Request(url, init);
  const {room} = await staticRoomRuntime();
  request.signal.throwIfAborted();
  return room.request(request);
}

export function retainVttChat(masterKey: string): (() => void) | undefined {
  if (!staticVtt) return undefined;
  // A second editor tab can update the same IndexedDB room while the first hosts players.
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('hexcrawl-vtt-chat:' + masterKey) : undefined;
  if (channel) {
    chatChannels.set(masterKey, channel);
    channel.onmessage = event => {
      void roomRuntime?.then(({room}) => room.receiveChatUpdate(masterKey, event.data)).catch(() => {});
    };
  }
  return () => {
    if (chatChannels.get(masterKey) === channel) chatChannels.delete(masterKey);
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
