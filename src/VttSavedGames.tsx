import {useState} from 'react';
import {InkCommandIcon} from './InkCommandIcon';
import type {VttSavedGame} from './vttMapCache';

type Props = {
  games: VttSavedGame[]; language: 'ru'|'en'; running?:string; busy:boolean;
  rename:(key:string,name:string)=>Promise<boolean>;
  launch:(key:string,saveFirst?:boolean)=>Promise<boolean>;
  needsSave?:boolean;
  share:(key:string)=>Promise<string|undefined>;
  renew:(key:string)=>Promise<boolean>;
  exportGame:(key:string)=>Promise<boolean>;
  activeLink?:string;
  access?:Record<string,boolean>;
  remove:(key:string)=>Promise<boolean>;
};
const modeNames={classic:'Classic',crows:'CROWS',knave:'Knave',mythic:'Mythic Bastionland'};
export const savedGameTitle=(game:VttSavedGame, ru:boolean)=>game.name||game.world||((ru?'Игра ':'Game ')+game.labelId);

export function VttSavedGames({games,language,running,busy,rename,launch,needsSave,share,renew,exportGame,activeLink,access,remove}:Props) {
  const ru=language==='ru';
  const [editing,setEditing]=useState<string>();
  const [name,setName]=useState('');
  const [copied,setCopied]=useState<string>();
  const [link,setLink]=useState<{key:string;url:string}>();
  const [working,setWorking]=useState(false);
  const disabled=busy||working;
  const commit=async(key:string)=>{
    if(!name.trim()||disabled)return;
    setWorking(true);
    try{if(await rename(key,name.trim()))setEditing(undefined);}
    finally{setWorking(false);}
  };
  const copyLink=async(key:string)=>{
    setWorking(true);setLink(undefined);setCopied(undefined);
    try{const url=await share(key);if(!url)return;
      try{await navigator.clipboard.writeText(url);setCopied(key);}catch{setLink({key,url});}
    }finally{setWorking(false);}
  };
  if(!games.length)return <p className="saved-games-empty">{ru?'Пока нет сохранённых игр. Начните игру на карте.':'No saved games yet. Start a game on a map.'}</p>;
  return <ul className="saved-games" data-saved-games>
    {games.map(game=>{
      const title=savedGameTitle(game,ru),active=game.masterKey===running;
      return <li key={game.masterKey} data-saved-game data-active={active||undefined}>
        <div className="saved-game-primary">
          {editing===game.masterKey?<form onSubmit={event=>{event.preventDefault();void commit(game.masterKey)}} className="saved-game-name-editor">
            <input autoFocus aria-label={ru?'Название игры':'Game name'} value={name} maxLength={120}
              disabled={disabled} onChange={event=>setName(event.target.value)} onKeyDown={event=>{if(event.key==='Escape'){event.preventDefault();setEditing(undefined);}}}/>
            <button type="submit" className="secondary saved-game-icon" disabled={disabled||!name.trim()} aria-label={ru?'Сохранить название':'Save name'} title={ru?'Сохранить название':'Save name'}><InkCommandIcon kind="done"/></button>
          </form>:<button type="button" className="saved-game-name" disabled={disabled}
            aria-label={(ru?'Переименовать ':'Rename ')+title} title={(ru?'Переименовать: ':'Rename: ')+title}
            onClick={()=>{setEditing(game.masterKey);setName(title);}}><span>{title}</span><InkCommandIcon kind="edit"/></button>}
          <small className="saved-game-meta">{modeNames[game.mode]} · {game.labelId}{game.lastOpenedAt?' · '+new Intl.DateTimeFormat(ru?'ru':'en',{day:'numeric',month:'short',...(new Date(game.lastOpenedAt).getFullYear()!==new Date().getFullYear()&&{year:'numeric' as const})}).format(game.lastOpenedAt):''}{active&&(ru?' · Активна':' · Active')}</small>
        </div>
        <div className="saved-game-actions" data-vtt-game-files={active||undefined}>
          {!active&&!needsSave&&<button type="button" className="secondary saved-game-icon osr-icon-button" data-saved-game-launch data-command-label={ru?'Запуск':'Play'}
            aria-label={(ru?'Запустить ':'Launch ')+title} title={ru?'Запустить':'Launch'} disabled={disabled}
            onClick={()=>{setLink(undefined);setCopied(undefined);void launch(game.masterKey);}}><InkCommandIcon kind="play"/></button>}
          {active&&activeLink?<a href={activeLink} className="secondary saved-game-icon osr-icon-button vtt-game-controls__invite" data-saved-game-share data-command-label={ru?'Ссылка':'Link'}
            aria-label={ru?'Ссылка игроков':'Player link'} title={ru?'Скопировать ссылку игроков':'Copy player link'} aria-disabled={disabled}
            onClick={event=>{event.preventDefault();if(!disabled)void copyLink(game.masterKey);}}><InkCommandIcon kind={copied===game.masterKey?'done':'link'}/></a>:
            access?.[game.masterKey]!==false&&!active&&<button type="button" className="secondary saved-game-icon osr-icon-button" data-saved-game-share data-command-label={ru?'Ссылка':'Link'}
            aria-label={(ru?'Ссылка игроков: ':'Player link: ')+title} title={ru?'Скопировать ссылку игроков':'Copy player link'} disabled={disabled}
            onClick={()=>void copyLink(game.masterKey)}><InkCommandIcon kind={copied===game.masterKey?'done':'link'}/></button>}
          <button type="button" className="secondary saved-game-icon osr-icon-button" data-saved-game-renew data-command-label={ru?'Обновить':'Renew'}
            aria-label={(ru?'Обновить ссылку':'Renew link')+(active?'':': '+title)} title={ru?'Обновить ссылку (старая перестанет работать)':'Renew link (old invitation stops working)'} disabled={disabled}
            onClick={async()=>{if(!window.confirm(ru?`Обновить ссылку игры «${title}»? Старая ссылка перестанет работать.`:`Renew the invitation to “${title}”? The old link will stop working.`))return;setWorking(true);setLink(undefined);setCopied(undefined);try{await renew(game.masterKey);}finally{setWorking(false);}}}><InkCommandIcon kind="regenerate"/></button>
          <button type="button" className="secondary saved-game-icon osr-icon-button" data-saved-game-export data-command-label={ru?'Экспорт':'Export'}
            aria-label={(ru?'JSON игры мастера':'Master game JSON')+(active?'':': '+title)} title={ru?'Выгрузить JSON игры':'Export game JSON'} disabled={disabled}
            onClick={()=>void exportGame(game.masterKey)}><InkCommandIcon kind="upload"/></button>
          <button type="button" className="secondary saved-game-icon osr-icon-button" data-saved-game-delete data-command-label={ru?'Удалить':'Delete'} data-destructive
            aria-label={(ru?'Удалить ':'Delete ')+title} title={ru?'Удалить игру':'Delete game'} disabled={disabled}
            onClick={()=>{if(window.confirm(ru?`Удалить игру «${title}»? Её персонажи, прогресс и приглашение будут удалены из этого браузера. Выгруженные JSON-файлы не затрагиваются.`:`Delete “${title}”? Its characters, progress and invitation will be removed from this browser. Exported JSON files are not affected.`)){setLink(undefined);setCopied(undefined);void remove(game.masterKey);}}}><InkCommandIcon kind="delete"/></button>
        </div>
        {!active&&needsSave&&<button type="button" className="secondary saved-game-save-launch" data-saved-game-save-launch
          aria-label={(ru?'Сохранить и открыть игру ':'Save and open game ')+title} disabled={disabled}
          onClick={async()=>{setLink(undefined);setCopied(undefined);setWorking(true);try{await launch(game.masterKey,true);}finally{setWorking(false);}}}>
          <InkCommandIcon kind="done"/><span>{ru?'Сохранить и открыть игру':'Save and open game'}</span></button>}
        {copied===game.masterKey&&<small role="status" data-saved-game-copied>{ru?'Ссылка скопирована.':'Link copied.'}{!active&&(ru?' Игроки подключатся после запуска.':' Players can connect when the game is launched.')}</small>}
        {link?.key===game.masterKey&&<input className="saved-game-link" aria-label={ru?'Ссылка для игроков':'Player link'} readOnly value={link.url} onFocus={event=>event.target.select()}/>}
      </li>;
    })}
  </ul>;
}
