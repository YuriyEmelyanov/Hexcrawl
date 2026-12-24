import {hirelingTraits} from './crow-hirelings.mjs';
import {crowOwnedTraits} from './crow-traits.mjs';
import {localCrowProfile} from './crow-profile-locale.mjs';
import {crowNpcBenefit} from './crow-pt3.mjs';
import {crowPT3ConnectionReminder} from './crow-pt3-trait-effects.mjs';

// The same bilingual catalogue supplies the sheet and the authoritative chat
// declaration. Merely inspecting or announcing a feature never applies it.
export function crowPlayReferences(profile){
 if(!profile)return [];
 if(profile.hirelingProfile)return hirelingTraits(profile.hirelingProfile).filter(t=>t?.name?.en&&t?.name?.ru&&t?.effect?.en&&t?.effect?.ru).map((t,index)=>({id:'hireling:'+profile.hirelingProfile+':'+index,kind:'trait',label:t.name,description:t.effect}));
 const result=crowOwnedTraits(profile).map(trait=>({id:trait.id,kind:'trait',label:trait.label,description:trait.description}));
 const benefit=crowNpcBenefit(profile.rules?.benefit?.[0]??profile.benefit);
 if(benefit){
  const ru=crowPT3ConnectionReminder(benefit.id,true),en=crowPT3ConnectionReminder(benefit.id,false);
  if(ru&&en){
   const npc=profile.npc?.trim();
   const label=benefit.label;
   const detail=(lang,text)=>[npc,localCrowProfile(profile,'relationship',lang==='ru'),text].filter(Boolean).join(' · ');
   result.push({id:'benefit:'+benefit.id,kind:'benefit',label,description:{ru:detail('ru',ru),en:detail('en',en)}});
  }
 }
 return result;
}
