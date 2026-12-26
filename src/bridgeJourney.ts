import {fetchVttRoom} from './vttStaticRoom'
import {type Journey} from './expedition'
// Create a playable, independently keyed room through the same command path as the editor.
export async function beginBridgeJourney(origin:string,save:unknown,caravan=false){
 const post=async(path:string,body:unknown,key?:string)=>{
  const response=await fetchVttRoom(new URL(path,origin),{method:'POST',headers:{'content-type':'application/json',...(key?{authorization:'Bearer '+key}:{})},body:JSON.stringify(body)})
  if(!response.ok)throw Error('Could not start voyage: '+response.status)
  return response.json()
 }
 const room=await post('/open',{save,position:null,routes:[],marks:[],pois:[]})
 const key=room.masterPath.slice(8)
 let revision=room.revision
 const act=async (a:object)=>{
  const {view}=await post('/state',{kind:'expedition',revision,...a},key)
  revision=view.revision
  return view.expedition as Journey
 }
 // The demo starts on a fixed campaign date. Anchor the village cycle on
 // first placement, not the room's temporary random pre-game clock.
 await act({kind:'place-party',position:{q:0,r:1},calendar:{mode:'date-time',date:{year:917,month:9,day:17},time:'09:00',parts:['date','time']}})
 const names=['Мира','Эльмар','Рен','Ива']
 if(caravan)names.push('Торн','Лис','Грета','Олаф','Бран','Нелл','Финн')
 const ids=names.map(()=>crypto.randomUUID())
 const sheet={version:1,edition:'PT3',speed:5}
 for(const [index,name] of names.entries())await act({kind:'create-hero',id:ids[index],card:{name,description:'',crow:sheet}})
 for(const hero of ids)await act({op:'hero',hero,fields:{away:false}})
 const horse=(holder:string,name:string)=>act({op:'add',holder,type:'horse',name,seats:1,speed:10})
 for(const [i,name] of ['Искра','Ветер','Гроза'].entries())await horse(ids[i],name)
 const ration=crypto.randomUUID(), rope=crypto.randomUUID()
 await act({kind:'inventory-add',requestId:ration,holder:ids[3],quantity:2,name:'Походный рацион'})
 await act({kind:'inventory-add',requestId:rope,holder:ids[3],quantity:1,name:'Верёвка'})
 await act({kind:'edit-hero',id:ids[3],cardRevision:2,card:{name:names[3],description:'',crow:{...sheet,wound1:1,wound2:1,slotEntry1:ration,slotEntry2:rope}}})
 await act({kind:'set-weather',operation:'choose',weather:'clear'})
 const j=await act({op:'store',name:'У старого моста'})
 await horse(j.stores.find(store=>store.name==='У старого моста')!.id,'Седой')
 await act({op:'store',name:'Тайник Миры',hero:ids[0]})
 await act({op:'settings',clock:true})
 await act({kind:'propose-route',route:[2]})
 return {key,revision,version:room.mapVersion}
}
