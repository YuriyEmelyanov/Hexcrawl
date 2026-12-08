declare const __HEXCRAWL_STATIC_VTT__: boolean;

export const staticVtt = typeof __HEXCRAWL_STATIC_VTT__ !== 'undefined' && __HEXCRAWL_STATIC_VTT__;
let roomRuntime: ReturnType<typeof loadRoomRuntime> | undefined;

async function loadRoomRuntime() {
  const [{createLocalVttRoomService}, {VttP2pHost, vttHostPublicKey}] = await Promise.all([
    import('../scripts/vtt-static/room-service.mjs'),
    import('./vttPeerTransport')
  ]);
  let hostIdentity: {key: string; publicKey: Promise<string>} | undefined;
  const room = createLocalVttRoomService({
    async makePlayerUrl(playerPath: string, masterKey: string) {
      if (hostIdentity?.key !== masterKey) {
        hostIdentity = {key: masterKey, publicKey: vttHostPublicKey(masterKey)};
      }
      const url = new URL('/vtt-play.html', window.location.origin);
      url.hash = new URLSearchParams({room: playerPath.slice('/play/'.length), host: await hostIdentity.publicKey}).toString();
      return url.href;
    }
  });
  return {room, host: new VttP2pHost()};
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

export function listenForVttGuests(playerPath: string, masterKey: string): (() => void) | undefined {
  if (!staticVtt) return undefined;
  const invite = /^\/play\/([\w-]{22})$/.exec(playerPath)?.[1];
  if (!invite) return undefined;
  const controller = new AbortController();
  const listen = async () => {
    const {room, host} = await staticRoomRuntime();
    if (controller.signal.aborted) return;
    try {
      await host.listen(invite, masterKey, request => room.request(request));
      if (!controller.signal.aborted) {
        await new Promise<void>(resolve => controller.signal.addEventListener('abort', () => resolve(), {once: true}));
      }
    } finally {
      const revoked = await room.isInviteRevoked(playerPath).catch(() => false);
      host.unlisten(invite, revoked);
    }
  };
  // Only one master tab answers the same invitation. Another open tab can take over when it closes.
  const listening = navigator.locks
    ? navigator.locks.request('hexcrawl-vtt-host:' + invite, {signal: controller.signal}, listen)
    : listen();
  void listening.catch(() => {});
  return () => controller.abort();
}
