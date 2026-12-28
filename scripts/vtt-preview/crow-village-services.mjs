import {exchangeCrowTreasure} from './crow-treasure-room.mjs';
import {activeCrowVillage,crowHeroAtInstitution} from './crow-institution-visits.mjs';
import {nextPlaybackRevision} from './room.mjs';
import {appendCrowRestEvent} from './crow-rest-chat.mjs';
const types={smithy:4,crypt:5,shop:3,inn:5,temple:5,alchemyLab:4,auctionHouse:5,barracks:5,beacon:5,bookshop:6,enchanter:4,stable:5,crowsGuild:5};
const sale=p=>p===-10?30:p<=-6?40:p<=-2?45:p<=1?50:p<=5?55:p===10?70:60;
export function crowsServiceOptions(site){
 if(!site||!Array.isArray(site.buildings))return [];
 const p=site.prosperity;
 if(!Number.isInteger(p)||p< -10||p>10)return [];
 const out=[];
 for(const {type,level:l} of site.buildings){
  if(!Object.hasOwn(types,type)||!Number.isInteger(l)||l<1||l>types[type])continue;
  const cap=l===types[type]&&p===10,tradeRU='Скупка: '+sale(p)+'% цены.',tradeEN='Buyback: '+sale(p)+'% of price.';
  const add=(id,ru,en,hintRu='',hintEn='',gate=true)=>{if(gate)out.push({type,level:l,id,ru,en,hintRu,hintEn});};
  const trade=()=>add('trade','Торговля','Trade','Сложность до '+l+'; '+tradeRU,'Complexity up to '+l+'; '+tradeEN);
  const craft=()=>{add('craft','Заказать изготовление','Commission crafting','Материалы; бонус уровня '+l,'Materials; level '+l+' bonus');add('workshop','Мастерская','Workshop','5 зм/день; бонус уровня '+l,'5 gc/day; level '+l+' bonus');};
  switch(type){
   case 'smithy':trade();add('repair','Ремонт','Repair','5 зм за комплект брони или щит','5 gc per suit of armor or shield');craft();add('quality1','Улучшение Brutal / Pummeling','Brutal / Pummeling upgrade','+25% к цене','+25% price',l>=2);add('quality2','Улучшение Defensive / Dismembering','Defensive / Dismembering upgrade','+25% к цене','+25% price',l>=3);add('honed','Заточка','Honing','500 зм; +1 урон оружия до Doom, не складывается','500 gc; +1 weapon damage until Doom, non-stacking',cap);break;
   case 'alchemyLab':trade();add('identify','Опознание','Identify','10 зм','10 gc');craft();add('potent','Усиленное зелье','Potent potion','+25% цена; +1 UD','+25% price; +1 UD',l>=2);add('bomb','Усиленная бомба','Enhanced bomb','+25% цена; +1 область','+25% price; +1 area',l>=3);add('healingGift','Зелье исцеления','Healing potion','Первой покупке за цикл — бесплатное зелье','First purchase per cycle: free potion',cap);break;
   case 'auctionHouse':add('buy','Покупка на аукционе','Auction purchase','Не уникальные и разрешённые к покупке; наличие '+(10+10*l)+'%; цена ±1d6×10%, запас 1d10 обычных / 1 магический','Non-unique purchasable items; availability '+(10+10*l)+'%; price ±1d6×10%, stock 1d10 mundane / 1 magic');add('sell','Продажа на аукционе','Auction sale','1d10×'+(10+p)+'%'+(cap?'; один раз за цикл результат ниже 80% заменяется на 80%':''),'1d10×'+(10+p)+'%'+(cap?'; once per cycle result below 80% becomes 80%':''));break;
   case 'barracks':add('hire','Нанять наёмника','Hire a henchman','Сила до '+2*l+'; 10 зм×сила/день (мин. 10)'+(cap?'; 12 личных пайков':''),'Power up to '+2*l+'; 10 gc×Power/day (min. 10)'+(cap?'; 12 personal rations':''));break;
   case 'beacon':add('fadeOut','Ослабление миазмы','Fade Out','100 зм/гекс, до 5 существ; радиус '+(cap?6:l),'100 gc/hex, up to 5 creatures; radius '+(cap?6:l));add('medallion','Медальон','Medallion','500 зм; возврат к этому маяку из зоны его действия, до 5 согласных существ в пределах 10 клеток','500 gc; return to this beacon from its protected area, up to 5 willing creatures within 10 squares');break;
   case 'bookshop':add('spellbooks','Книги заклинаний','Spellbooks','Ранг до '+(l-1),'Rank up to '+(l-1));add('lore','Книги знаний','Lore books',l>=5?'Шедевр':l>=3?'Превосходные':'Обычные',l>=5?'Masterwork':l>=3?'Fine':'Ordinary');add('readLonger','Продлить чтение','Read longer','250 зм; +1 UD временно, без восстановления отдыхом, не складывается','250 gc; temporary +1 UD, no rest restoration, non-stacking',cap);break;
   case 'crypt':add('inter','Погребение','Inter','Останки погибшего ворона','Remains of a fallen Crow');add('boon','Благословение','Boon','Нужна могила ворона; раз за цикл, только одно благословение. Действующий уровень '+(cap?6:l),'Crow grave required; once per cycle, one boon at a time. Effective level '+(cap?6:l));break;
   case 'crowsGuild':add('stay','Ночлег ворона','Crow lodging','Бесплатно для воронов','Free for Crows');add('swap','Обмен','Swap',1000*l+' зм; '+l+' обменов/цикл',1000*l+' gc; '+l+' trades/cycle');add('monsterRecords','Записи о чудовищах','Monster records','Награда за 5 / 20 чудовищ','Reward for 5 / 20 monsters');add('information','Сведения о месте','Site information','До '+l+' ответов/цикл','Up to '+l+' answers/cycle');add('hexInformation','Сведения о гексе','Hex information','Неизвестные POI, подземелья и деревни в радиусе 1; '+l+' раз/цикл','Unknown POIs, dungeons and villages within 1 hex; '+l+' times/cycle');break;
   case 'enchanter':trade();craft();add('retrofit','Изменить форму','Retrofit','При покупке носимого магического предмета +10%: пояс, кольцо, шляпа, маска, ожерелье, перчатки или обувь','When buying a wearable magic item, +10% to reform as belt, ring, hat, mask, necklace, gloves or shoes',l>=2);add('lastLonger','Продлить действие','Last Longer','При покупке предмета/зачарования, теряющего свойства при исчерпании UD: +50% за +1 UD','When buying an item/enchantment that loses effectiveness after UD depletion: +50% for +1 UD',l>=3);add('ward','Оберег','Ward','500 зм; 10 AD до потери от урона; не складывается','500 gc; 10 AD until depleted by damage; non-stacking',cap);break;
   case 'shop':add('trade','Торговля','Trade',(l===3?'Товары до шедеврального качества':l===2?'Товары до превосходного качества':'Обычные товары')+' · '+tradeRU,(l===3?'Goods up to masterwork quality':l===2?'Goods up to fine quality':'Ordinary goods')+' · '+tradeEN);add('bonus','Дополнительный товар','Bonus stock','При покупке 3 пайков/масла/факелов одного качества +1','Buy 3 rations/oil/torches of same quality, get 1',cap);break;
   case 'inn':add('stay','Ночлег','Lodging','5 зм; питание дня включено','5 gc; day meal included');add('gamble','Азартная игра','Gamble','Ставка 1–'+Math.max(0,[15,25,35,45,60][l-1]+p),'Stake 1–'+Math.max(0,[15,25,35,45,60][l-1]+p));add('travellingMerchant','Странствующий торговец','Travelling merchant','Раз в цикл любой товар с ценой +25%','Once per cycle any priced item +25%',cap);break;
   case 'stable':add('pet','Купить животное','Buy animal','Сила до '+2*l,'Power up to '+2*l);add('vehicle','Транспорт','Vehicle');add('repair','Ремонт транспорта','Vehicle repair','5 зм за выносливость','5 gc/Stamina');add('feed','Корм','Feed',cap?'При покупке 3 дней +1 бесплатно':'',cap?'Buy 3 days, get 1 free':'');break;
   case 'temple':{const e=cap?6:l;add('craft','Изготовление','Craft','Бонус '+e,'Bonus '+e);add('armor','Благословение брони','Armor blessing','200 зм; +'+2*e+' AD до потери','200 gc; +'+2*e+' AD until lost');add('exchange','Обмен магического предмета','Exchange magic item','Предмет от 100 зм; бросок +'+(e+p),'Item 100+ gc; roll +'+(e+p));add('heal','Исцеление','Healing','100 зм; до '+e+' ран','100 gc; up to '+e+' wounds');add('mount','Благословение скакуна','Mount blessing','100 зм; +3 скорость на '+e+' дней','100 gc; +3 speed for '+e+' days');add('return','Вернуть утраченное','Recover lost item','Владение ≥24 ч, потеря ≤'+5*e+' дней; 50% цены или 1d10×1000 зм за бесценный','Held ≥24h, lost ≤'+5*e+' days; 50% price or 1d10×1000 gc for priceless');break;}
  }
 }
 return out;
}
const uuid=s=>typeof s==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(s);
export function requestCrowVillageService(room,a,master,controlled=[],{random=Math.random}={}){
 if(a.service==='exchange')return exchangeCrowTreasure(room,a,master,controlled,{random});
 const visit=activeCrowVillage(room);
 if(!visit||a.villageVisitBasis!==visit.id||a.village!==visit.noteId||a.routeBasis!==(room.routeInputRevision??0)||!uuid(a.requestId)||typeof a.detail!=='string'||a.detail.length>250)return null;
 const hero=room.heroCards?.find(c=>c.id===a.id&&c.crow&&!c.archived);
 if(!crowHeroAtInstitution(room,hero,visit)||!master&&!controlled.some(c=>c.id===hero.id))return null;
 const option=crowsServiceOptions(visit.site).find(o=>o.type===a.building&&o.level===a.level&&o.id===a.service);
 if(!option)return null;
 if((room.villageServiceRequests??[]).includes(a.requestId))return room;
 const detail=a.detail.trim(),next=appendCrowRestEvent(room,{kind:'encounter',visibility:'gm',text:{ru:hero.name+' · Запрос услуги: '+option.ru+(detail?' · '+detail:'')+' · Оплата не совершена',en:hero.name+' · Service request: '+option.en+(detail?' · '+detail:'')+' · Not paid'}});
 return {...next,state:nextPlaybackRevision(room.state),villageServiceRequests:[...(room.villageServiceRequests??[]).slice(-255),a.requestId]};
}
