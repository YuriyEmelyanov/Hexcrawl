// Nostr stays local to the test. The browser data channel can run normally on
// a host with an ICE candidate, or use a deterministic fixture in a namespace
// where network address enumeration is disabled.
export function createVttLoopbackFixture({traceCommands=false}={}) {
  const relayClients = new Set();
  const pendingRelayWaits = new WeakMap();
  const channelPairs = new Map();
  const published = [];
  let responseToDrop,pairedRequests,requestToHold;
  const commands=[],observed=new Map();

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
    const pending = [];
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
        pending.push(data);
        if (data.startsWith('+')) return;
        const frames = pending.splice(0);
        const forward = () => {
          for (const other of pair.sockets) {
            if (other === socket) continue;
            for (const frame of frames) other.send(JSON.stringify(['data',frame]));
          }
        };
        if(traceCommands||pairedRequests||requestToHold){
          let packet;try{packet=JSON.parse(frames.map(frame=>frame.slice(1)).join(''));}catch{}
          if(Array.isArray(packet)){
            const [type,id,fields]=packet,key=pair.id+':'+id;
            if(traceCommands&&type==='request'&&fields?.method==='POST'){
              let a;try{a=JSON.parse(fields.body);}catch{}
              if(a){const row={kind:a.kind,op:a.op,revision:a.revision,routeBasis:a.routeBasis,hero:a.hero,task:a.task};
                commands.push(row);observed.set(key,row);}
            }else if(type==='response'&&observed.has(key)){observed.get(key).status=fields;observed.delete(key);}
            if(type==='request'&&requestToHold?.matches(fields)){
              const held=requestToHold;requestToHold=undefined;
              clearTimeout(held.timeout);held.forward=forward;held.resolve();
              return;
            }
            if(type==='request'&&pairedRequests?.matches(fields)){
              pairedRequests.pending.push({pair:pair.id,forward});
              if(pairedRequests.pending.length===2){
                const queued=pairedRequests;pairedRequests=undefined;
                clearTimeout(queued.timeout);
                if(queued.pending[0].pair===queued.pending[1].pair)queued.reject(new Error('Expected two separate guest channels'));
                else queued.resolve();
                queued.pending.forEach(x=>x.forward());
              }
              return;
            }
          }
        }
        if (responseToDrop && data.startsWith('.') && interceptResponsePacket(pair.id, frames, forward)) return;
        forward();
      }
    });
  }

  function interceptResponsePacket(pairId, frames, forward) {
    let packet;
    try { packet = JSON.parse(frames.map(frame => frame.slice(1)).join('')); }
    catch { return false; }
    if (!Array.isArray(packet)) return false;
    const [type, id, fields] = packet;
    const drop = responseToDrop;
    if (!drop.request && type === 'request' && drop.matches(fields)) drop.request = {pairId, id};
    if (drop.request?.pairId !== pairId || drop.request.id !== id) return false;
    if (type === 'response') {drop.status = fields; drop.statuses.push(fields);}
    if (['response', 'data', 'end'].includes(type)) drop.hold?.push(forward);
    if (type === 'end') {
      drop.ready?.(drop.status);
      if (--drop.remaining === 0) responseToDrop = undefined;
      else drop.request = undefined;
    }
    return ['response', 'data', 'end'].includes(type);
  }

  function dropNextResponse(matches,remaining=1) {
    responseToDrop = {matches,remaining,statuses:[]};
    return responseToDrop;
  }

  function holdNextResponse(matches) {
    const pending = dropNextResponse(matches);
    pending.hold = [];
    const arrived = new Promise((resolve,reject) => {
      const deadline = setTimeout(()=>reject(new Error('The held response did not arrive')),12000);
      pending.ready = status=>{clearTimeout(deadline);resolve(status);};
    });
    return {arrived,release(){for(const forward of pending.hold.splice(0))forward();}};
  }

  async function attach(context, {simulateRtc = true, fragmentPackets = false} = {}) {
    await context.routeWebSocket(/^wss:\/\/(?:nos\.lol|purplerelay\.com|relay\.primal\.net)\/?$/, socket => {
      attachRelay(socket);
      pendingRelayWaits.get(context)?.();
    });
    if (!simulateRtc) return;
    await context.routeWebSocket('wss://hexcrawl-webrtc.test/', attachChannel);
    await context.addInitScript(fragmentPackets => {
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
          if (fragmentPackets && data.startsWith('.') && data.length > 3) {
            const middle = Math.floor(data.length / 2);
            this.socket.send(JSON.stringify(['data', '+' + data.slice(1,middle)]));
            this.socket.send(JSON.stringify(['data', '.' + data.slice(middle)]));
          } else this.socket.send(JSON.stringify(['data', data]));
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
    },fragmentPackets);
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

  // Test-only deterministic interleaving: both UI requests leave distinct
  // clients before either can update the room. No generated game action is
  // fabricated or replaced; both real requests are delivered unchanged.
  function pairNextRequests(matches){
    if(pairedRequests)throw new Error('Already waiting for two requests');
    return new Promise((resolve,reject)=>{
      const pending=[];
      const timeout=setTimeout(()=>{pairedRequests=undefined;pending.forEach(x=>x.forward());reject(new Error('Expected two concurrent guest requests'));},10000);
      pairedRequests={matches,pending,timeout,resolve,reject};
    });
  }
  function holdNextRequest(matches){
    if(requestToHold)throw new Error('Already holding an outgoing request');
    const held={matches};
    const arrived=new Promise((resolve,reject)=>{
      held.resolve=resolve;held.timeout=setTimeout(()=>{requestToHold=undefined;reject(new Error('Expected outgoing guest request'));},10000);
    });
    requestToHold=held;
    return {arrived,release(){held.forward?.();held.forward=undefined;}};
  }
  return {attach, published, waitForRelay, dropNextResponse, holdNextResponse,commands,pairNextRequests,holdNextRequest};
}
