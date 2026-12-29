import {useState} from 'react';
import {InkCommandIcon} from './InkCommandIcon';
import type {VttSavedGame} from './vttMapCache';

type Props = {
  games: VttSavedGame[]; language: 'ru'|'en'; running?:string; busy:boolean;
  rename:(key:string,name:string)=>Promise<boolean>;
  launch:(key:string)=>Promise<boolean>;
  share:(key:string)=>Promise<string|undefined>;
  remove:(key:string)=>Promise<boolean>;
};
const modeNames={classic:'Classic',crows:'CROWS',knave:'Knave',mythic:'Mythic Bastionland'};
export const savedGameTitle=(game:VttSavedGame, ru:boolean)=>game.name||game.world||((ru?'Игра ':'Game ')+game.labelId);

export function VttSavedGames({games,language,running,busy,rename,launch,share,remove}:Props) {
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
        <div className="saved-game-actions">
          {!active&&<button type="button" className="secondary saved-game-icon" data-saved-game-launch
            aria-label={(ru?'Запустить ':'Launch ')+title} title={ru?'Запустить':'Launch'} disabled={disabled}
            onClick={()=>{setLink(undefined);setCopied(undefined);void launch(game.masterKey);}}><InkCommandIcon kind="play"/></button>}
          <button type="button" className="secondary saved-game-share" data-saved-game-share
            aria-label={(ru?'Ссылка игроков: ':'Player link: ')+title} title={ru?'Скопировать ссылку игроков':'Copy player link'} disabled={disabled}
            onClick={async()=>{setWorking(true);setLink(undefined);setCopied(undefined);try{
              const url=await share(game.masterKey);if(!url)return;
              try{await navigator.clipboard.writeText(url);setCopied(game.masterKey);}catch{setLink({key:game.masterKey,url});}
            }finally{setWorking(false);}}}>{copied===game.masterKey?'✓':(ru?'Ссылка':'Link')}</button>
          <button type="button" className="secondary saved-game-icon" data-saved-game-delete
            aria-label={(ru?'Удалить ':'Delete ')+title} title={ru?'Удалить игру':'Delete game'} disabled={disabled}
            onClick={()=>{if(window.confirm(ru?`Удалить игру «${title}»? Её персонажи, прогресс и приглашение будут удалены из этого браузера. Выгруженные JSON-файлы не затрагиваются.`:`Delete “${title}”? Its characters, progress and invitation will be removed from this browser. Exported JSON files are not affected.`)){setLink(undefined);setCopied(undefined);void remove(game.masterKey);}}}><InkCommandIcon kind="delete"/></button>
        </div>
        {copied===game.masterKey&&<small role="status" data-saved-game-copied>{ru?'Ссылка скопирована.':'Link copied.'}{!active&&(ru?' Игроки подключатся после запуска.':' Players can connect when the game is launched.')}</small>}
        {link?.key===game.masterKey&&<input className="saved-game-link" aria-label={ru?'Ссылка для игроков':'Player link'} readOnly value={link.url} onFocus={event=>event.target.select()}/>}
      </li>;
    })}
  </ul>;
}
