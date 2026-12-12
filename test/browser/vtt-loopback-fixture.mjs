// Nostr stays local to the test. The browser data channel can run normally on
// a host with an ICE candidate, or use a deterministic fixture in a namespace
// where network address enumeration is disabled.
export function createVttLoopbackFixture() {
  const relayClients = new Set();
  const pendingRelayWaits = new WeakMap();
  const channelPairs = new Map();
  const published = [];
  let responseToDrop;

  function attachRelay(socket) {
    const client = {socket, filter: null, subscription: null};
    relayClients.add(client);
    socket.onClose(() => relayClients.delete(client));
    socket.onMessage(message => {
      const [type, first, second] = JSON.parse(message);
      if (type === 'REQ') {
        client.subscription = first;
        client.filter = second;
        socket.send(JSON.stringify(['EOSE', first]));
        return;
      }
      if (type !== 'EVENT') return;
      published.push(first);
      for (const listener of relayClients) {
        if (listener.socket.url() !== socket.url() || !listener.filter?.kinds.includes(first.kind) ||
            !first.tags.some(([tag, value]) => tag === 't' && listener.filter['#t'].includes(value))) continue;
        listener.socket.send(JSON.stringify(['EVENT', listener.subscription, first]));
      }
    });
  }

  function attachChannel(socket) {
    let pair;
    socket.onClose(() => {
      if (!pair) return;
      pair.sockets.delete(socket);
      for (const other of pair.sockets) other.close();
      channelPairs.delete(pair.id);
    });
    socket.onMessage(message => {
      const [type, data] = JSON.parse(message);
      if (type === 'join' && !pair) {
        pair = channelPairs.get(data) ?? {id:data, sockets:new Set()};
        channelPairs.set(data, pair);
        pair.sockets.add(socket);
        if (pair.sockets.size === 2) for (const participant of pair.sockets) participant.send(JSON.stringify(['open']));
      }
      if (type === 'data' && pair) {
        if (responseToDrop && discardResponseFrame(pair.id, data)) return;
        for (const other of pair.sockets) if (other !== socket) other.send(message);
      }
    });
  }

  function discardResponseFrame(pairId, data) {
    // The test room is small enough that each request/response frame fits one packet.
    if (!data.startsWith('.')) return false;
    const [type, id, fields] = JSON.parse(data.slice(1));
    const drop = responseToDrop;
    if (!drop.request && type === 'request' && drop.matches(fields)) drop.request = {pairId, id};
    if (drop.request?.pairId !== pairId || drop.request.id !== id) return false;
    if (type === 'response') drop.status = fields;
    if (type === 'end') responseToDrop = undefined;
    return ['response', 'data', 'end'].includes(type);
  }

  function dropNextResponse(matches) {
    responseToDrop = {matches};
    return responseToDrop;
  }

  async function attach(context, {simulateRtc = true} = {}) {
    await context.routeWebSocket(/^wss:\/\/(?:nos\.lol|purplerelay\.com|relay\.primal\.net)\/?$/, socket => {
      attachRelay(socket);
      pendingRelayWaits.get(context)?.();
    });
    if (!simulateRtc) return;
    await context.routeWebSocket('wss://hexcrawl-webrtc.test/', attachChannel);
    await context.addInitScript(() => {
      class FixtureChannel extends EventTarget {
        readyState = 'connecting';
        bufferedAmountLowThreshold = 0;
        socket;

        constructor(label) { super(); this.label = label; }
        get bufferedAmount() { return this.socket?.bufferedAmount ?? 0; }

        async pair(id) {
          const socket = new WebSocket('wss://hexcrawl-webrtc.test/');
          this.socket = socket;
          socket.onopen = () => socket.send(JSON.stringify(['join', id]));
          socket.onmessage = event => {
            const [type, data] = JSON.parse(event.data);
            if (type === 'open') {
              this.readyState = 'open';
              this.dispatchEvent(new Event('open'));
            }
            if (type === 'data') this.dispatchEvent(new MessageEvent('message', {data}));
          };
          socket.onclose = () => this.close();
        }

        send(data) {
          if (this.readyState !== 'open') throw new Error('Fixture channel is closed');
          this.socket.send(JSON.stringify(['data', data]));
          if (this.bufferedAmount > this.bufferedAmountLowThreshold) {
            const check = () => {
              if (this.readyState !== 'open') return;
              if (this.bufferedAmount <= this.bufferedAmountLowThreshold) this.dispatchEvent(new Event('bufferedamountlow'));
              else setTimeout(check, 1);
            };
            setTimeout(check, 1);
          }
        }

        close() {
          if (this.readyState === 'closed') return;
          this.readyState = 'closed';
          this.socket?.close();
          this.dispatchEvent(new Event('close'));
        }
      }

      class FixturePeer extends EventTarget {
        connectionState = 'new';
        iceGatheringState = 'complete';
        localDescription;
        channel;
        offer;

        createDataChannel(label) {
          return this.channel = new FixtureChannel(label);
        }

        async createOffer() {
          return {type:'offer', sdp:'hexcrawl-test-offer-' + crypto.randomUUID()};
        }

        async createAnswer() {
          return {type:'answer', sdp:'hexcrawl-test-answer-' + this.offer};
        }

        async setLocalDescription(description) {
          this.localDescription = description;
          if (description.type === 'answer') {
            this.channel = new FixtureChannel('hexcrawl-vtt-1');
            this.ondatachannel({channel:this.channel});
            void this.channel.pair(this.offer);
          }
        }

        async setRemoteDescription(description) {
          if (description.type === 'offer') {
            this.offer = description.sdp;
            return;
          }
          if (description.sdp !== 'hexcrawl-test-answer-' + this.localDescription.sdp) throw new Error('Invalid test answer');
          void this.channel.pair(this.localDescription.sdp);
        }

        close() {
          this.connectionState = 'closed';
          this.channel?.close();
        }
      }
      window.RTCPeerConnection = FixturePeer;
    });
  }

  function waitForRelay(context) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pendingRelayWaits.delete(context);
        reject(new Error('The guest did not start signaling'));
      }, 10000);
      pendingRelayWaits.set(context, () => {
        clearTimeout(timer);
        pendingRelayWaits.delete(context);
        resolve();
      });
    });
  }

  return {attach, published, waitForRelay, dropNextResponse};
}
