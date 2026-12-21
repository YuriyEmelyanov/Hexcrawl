import {createCrowItemIcon} from './crow-item-catalogue.mjs';

// The approved item tile markup is shared by every ruleset. Rules-specific
// values (defense, damage or worn state) belong to the caller.
export function paintItemPosition(button,{label,value,view,worn,detail,linkedTitle}){
  const number=document.createElement('span');number.className='crow-position-number';number.textContent=label;
  const item=document.createElement('span');item.className='crow-position-item';item.textContent=value;
  item.title=item.textContent;
  button.append(number);
  if(!view){button.append(item);return;}
  button.dataset.crowItemKind=view.kind;
  if(worn)button.dataset.crowWorn='';
  const info=document.createElement('span');info.className='crow-item-info';
  item.title=[item.textContent,view.type,detail,worn].filter(Boolean).join(' · ');
  button.setAttribute('aria-label',item.title);
  info.append(item);
  if(linkedTitle){const link=document.createElement('small');link.className='crow-linked-item';link.textContent=linkedTitle;info.append(link);}
  if(detail||worn){
    const meaning=document.createElement('small');meaning.className='crow-item-meaning';
    if(worn){const tag=document.createElement('b');tag.className='crow-worn-marker';tag.textContent=worn;meaning.append(tag,document.createTextNode(detail?' · ':''));}
    meaning.append(detail??'');meaning.title=meaning.textContent;info.append(meaning);
  }
  button.append(createCrowItemIcon(view),info);
}
