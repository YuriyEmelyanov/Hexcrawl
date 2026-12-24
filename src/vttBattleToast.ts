import type {LiveChatNotice} from './vttChat';

/** A short, room/scene-scoped preview of the already audience-projected
 * live chat. No chat cache or transport of its own. */
export function mountBattleToast(board:HTMLElement, chatHost:HTMLElement, openChat:()=>void) {
  const root=board.closest<HTMLElement>('.map-card,.vtt-room-card');
  const chatPanel=chatHost.closest<HTMLElement>('[role=tabpanel]');
  const host=document.createElement('div');
  host.className='battle-chat-notice';
  host.dataset.battleChatNotice='';
  host.setAttribute('role','status');
  host.setAttribute('aria-live','polite');
  host.setAttribute('aria-atomic','true');
  board.append(host);
  let scene:string|undefined;
  let timer:ReturnType<typeof setTimeout>|undefined;
  let disposed=false;
  let count=0,expired=false;
  let card:HTMLDivElement|undefined;
  let text:HTMLSpanElement|undefined;
  let button:HTMLButtonElement|undefined;
  let marker:HTMLSpanElement|undefined;
  const chatVisible=()=>!root?.classList.contains('is-panel-collapsed') && !chatPanel?.hidden &&
    chatHost.getClientRects().length>0 && getComputedStyle(chatHost).visibility!=='hidden';
  const visible=()=>!disposed&&!!scene&&board.isConnected&&!board.hidden&&!chatVisible()&&document.visibilityState==='visible';
  const layout=()=>board.dispatchEvent(new Event('battle-toast-layout'));
  function clear(){clearTimeout(timer);timer=undefined;count=0;expired=false;host.replaceChildren();card=text=button=marker=undefined;layout();}
  const check=()=>{if(!visible())clear();};
  const observer=new MutationObserver(check);
  observer.observe(board,{attributes:true,attributeFilter:['hidden']});
  if(root)observer.observe(root,{attributes:true,attributeFilter:['class']});
  if(chatPanel)observer.observe(chatPanel,{attributes:true,attributeFilter:['hidden']});
  document.addEventListener('visibilitychange',check);
  return {
    setScene(id:string|undefined){if(scene!==id){scene=id;clear();}},
    show(events:LiveChatNotice[]){
      if(!visible()||!events.length)return;
      clearTimeout(timer);expired=false;count+=events.length;
      const newest=events[events.length-1];
      if(!card||!text||!button||!marker){
        card=document.createElement('div');card.dataset.battleChatToast='';
        text=document.createElement('span');text.className='battle-chat-notice-text';
        button=document.createElement('button');button.type='button';button.className='battle-chat-notice-open';
        marker=document.createElement('span');marker.setAttribute('aria-hidden','true');
        const arrow=document.createElementNS('http://www.w3.org/2000/svg','svg');
        arrow.setAttribute('viewBox','0 0 16 16');arrow.setAttribute('aria-hidden','true');
        const path=document.createElementNS('http://www.w3.org/2000/svg','path');
        path.setAttribute('d','M3 13 13 3 M6 3h7v7');path.setAttribute('fill','none');path.setAttribute('stroke','currentColor');path.setAttribute('stroke-width','1.8');
        arrow.append(path);button.append(marker,arrow);
        button.addEventListener('click',()=>{clear();openChat();});
        button.addEventListener('blur',()=>{if(expired)clear();});
        card.append(text,button);host.append(card);
      }
      const ru=document.documentElement.lang!=='en';
      button.title=ru?'Открыть чат':'Open chat';
      button.setAttribute('aria-label',`${button.title}${count>1?(ru?` · ещё ${count-1}`:` · ${count-1} more`):''}`);
      if(newest.color)card.style.setProperty('--battle-chat-color',newest.color);
      else card.style.removeProperty('--battle-chat-color');
      text.textContent=newest.text;
      marker.textContent=count>1?`+${count-1}`:'';
      layout();
      // Do not steal focus or remove the control while a keyboard user has
      // deliberately focused it; it expires as soon as focus leaves.
      timer=setTimeout(()=>{if(document.activeElement===button)expired=true;else clear();},6000);
    },
    clear,
    dispose(){disposed=true;clear();observer.disconnect();document.removeEventListener('visibilitychange',check);host.remove();}
  };
}
