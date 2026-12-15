import {fetchVttRoom} from './vttStaticRoom'
import {type Journey} from './expedition'
// Create a playable, independently keyed room through the same command path as the editor.
export async function beginBridgeJourney(origin:string,save:unknown,caravan=false){
 const post=async(path:string,body:unknown,key?:string)=>{
  const response=await fetchVttRoom(new URL(path,origin),{method:'POST',headers:{'content-type':'application/json',...(key?{authorization:'Bearer '+key}:{})},body:JSON.stringify(body)})
  if(!response.ok)throw Error('Could not start voyage: '+response.status)
  return response.json()
 }
 const room=await post('/open',{save,position:{q:0,r:1},routes:[],marks:[],pois:[]})
 const key=room.masterPath.slice(8)
 let revision=room.revision
 const act=async (a:object)=>{
  const {view}=await post('/state',{kind:'expedition',revision,...a},key)
  revision=view.revision
  return view.expedition as Journey
 }
 const names=['Мира','Эльмар','Рен','Ива']
 if(caravan)names.push('Торн','Лис','Грета','Олаф','Бран','Нелл','Финн')
 const ids=names.map(()=>crypto.randomUUID())
 for(const [index,name] of names.entries())await act({kind:'create-hero',id:ids[index],card:{name,description:''}})
 const horse=(holder:string,name:string)=>act({op:'add',holder,type:'horse',name,seats:1,speed:10})
 for(const [i,name] of ['Искра','Ветер','Гроза'].entries())await horse(ids[i],name)
 await act({kind:'inventory-add',requestId:crypto.randomUUID(),holder:ids[3],quantity:2,name:'Походный рацион'})
 await act({op:'hero',hero:ids[3],fields:{wounds:2}})
 await act({kind:'set-weather',operation:'choose',weather:'clear'})
 const j=await act({op:'store',name:'У старого моста'})
 await horse(j.stores[1].id,'Седой')
 await act({op:'store',name:'Тайник Миры',hero:ids[0]})
 await act({op:'settings',clock:true})
 await act({kind:'set-calendar',calendar:{mode:'date-time',date:{year:917,month:9,day:17},time:'09:00',parts:['date','time']}})
 await act({kind:'propose-route',route:[2]})
 return {key,revision,version:room.mapVersion}
}
