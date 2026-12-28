import test from 'node:test';
import assert from 'node:assert/strict';
import {crowsInstitutionMerchandise,crowsInstitutionSaleOffers} from '../scripts/vtt-preview/crow-institution-catalogue.mjs';
import {crowPT3BaseItems,crowPT3CreaturePartItems} from '../scripts/vtt-preview/crow-pt3-base-items.mjs';
const catalog = (type,level,prosperity=0) => crowsInstitutionMerchandise({prosperity,buildings:[{type,level}]});
const id = key => 'crow-pt3-item-'+key;
const find = (rows,key)=>rows.find(x=>x.id===id(key));
test('canonical standard gear is explicit; fine and masterwork are distinct request-only entries',()=>{
 const l1=catalog('shop',1),l2=catalog('shop',2),l3=catalog('shop',3);
 for(const [key,price] of Object.entries({chain:10,pitons:10,pot:25,soap:5,torch:2,rope:2})){
  const r=find(l1,key);assert.ok(r);assert.equal(r.price,price);assert.equal(r.mode,'direct');assert.equal(r.itemId,id(key));
 }
 assert.equal(find(l1,'sword'),undefined);assert.equal(find(l1,'light-armor'),undefined);
 assert.equal(find(l1,'rope-fine'),undefined);assert.equal(find(l2,'rope-fine').mode,'request');
 assert.equal(find(l2,'rope-masterwork'),undefined);assert.equal(find(l3,'rope-masterwork').price,1000);
 assert.equal(find(l1,'gem'),undefined);
});
test('smith complexity includes standard armor/weapons, improved variants and specialist tools',()=>{
 const l1=catalog('smithy',1),l2=catalog('smithy',2),l4=catalog('smithy',4);
 assert.equal(find(l1,'longbow').price,12);assert.equal(find(l1,'heavy-armor').mode,'direct');
 assert.equal(find(l1,'bear-trap'),undefined);assert.equal(find(l2,'bear-trap').price,300);
 assert.equal(find(l1,'sword-steel').price,512);assert.equal(find(l1,'sword-star-diamond'),undefined);
 assert.equal(find(l4,'sword-star-diamond').price,10012);assert.equal(find(l1,'blacksmith-s-tools-masterwork').price,1000);
 assert.equal(find(l1,'medium-armor-barding-large').price,1600);
});
test('alchemy and enchantment complexity follow their respective tables',()=>{
 assert.ok(find(catalog('alchemyLab',1),'fire-bomb'));
 assert.equal(find(catalog('alchemyLab',1),'strong-acid-vial'),undefined);
 assert.equal(find(catalog('alchemyLab',2),'strong-acid-vial').price,300);
 assert.equal(find(catalog('alchemyLab',3),'force-bomb'),undefined);
 assert.equal(find(catalog('alchemyLab',4),'force-bomb').price,2500);
 assert.equal(find(catalog('enchanter',1),'boom-wand'),undefined);
 assert.equal(find(catalog('enchanter',2),'boom-wand').price,500);
 assert.ok(catalog('enchanter',4).some(x=>x.id==='armor-enchant-flying'&&x.mode==='request'&&x.price===7500));
 assert.ok(!catalog('enchanter',3).some(x=>x.id==='armor-enchant-flying'));
});
test('bookshop ranks and lore quality thresholds, stable animal power, hireling daily price',()=>{
 const books=catalog('bookshop',1);assert.equal(books.filter(x=>x.service==='spellbooks').length,21);
 assert.equal(find(books,'spellbook-shrink'),undefined);assert.ok(find(catalog('bookshop',2),'spellbook-shrink'));
 assert.equal(find(catalog('bookshop',2),'lore-book-fine'),undefined);
 assert.equal(find(catalog('bookshop',3),'lore-book-fine').price,1000);
 assert.equal(find(catalog('bookshop',5),'lore-book-masterwork').price,2000);
 assert.ok(catalog('stable',1).some(x=>x.id==='pet-dog'&&x.price===100));
 assert.ok(!catalog('stable',1).some(x=>x.id==='pet-bear'));
 assert.ok(catalog('stable',3).some(x=>x.id==='pet-bear'&&x.price===5000));
 assert.ok(!catalog('stable',5).some(x=>x.id==='pet-ape-giant'));
 assert.ok(catalog('stable',1).some(x=>x.id==='vehicle-cart'&&x.price===1000));
 assert.ok(catalog('barracks',1).every(x=>x.service==='hire'&&x.price<=20));
});
test('auction and travelling merchant expose possible not guaranteed stock; cap gated',()=>{
 const auction=catalog('auctionHouse',3);assert.ok(find(auction,'torch'));assert.ok(auction.every(x=>x.mode==='request'&&!x.itemId));
 assert.equal(find(auction,'alteration-stone'),undefined);assert.equal(find(auction,'zaziel-s-book-of-elation'),undefined);
 assert.equal(catalog('inn',5,9).length,0);assert.equal(catalog('inn',4,10).length,0);
 assert.ok(catalog('inn',5,10).some(x=>x.service==='travellingMerchant'&&x.id===id('torch')&&x.mode==='request'));
});
test('invalid site fails closed and all direct offers have a unique canonical identity',()=>{
 assert.deepEqual(catalog('shop',4),[]);assert.deepEqual(catalog('shop',1,11),[]);
 assert.deepEqual(crowsInstitutionMerchandise(null),[]);
 const rows=crowsInstitutionMerchandise({prosperity:10,buildings:Object.entries({smithy:4,shop:3,alchemyLab:4,bookshop:6,enchanter:4,stable:5,auctionHouse:5,barracks:5,beacon:5,inn:5}).map(([type,level])=>({type,level}))});
 assert.equal(rows.length,new Set(rows.map(r=>r.type+'/'+r.id)).size);
 for(const row of rows.filter(x=>x.mode==='direct')){
  const item=crowPT3BaseItems.find(x=>x.id===row.itemId);assert.ok(item?.stack&&item?.slots, row.id);
  assert.ok(Number.isInteger(row.price)&&row.price>0,row.id);
 }
 for(const row of rows.filter(x=>x.mode==='request'))assert.equal(row.itemId,undefined);
});

const sales=(type,level=1,prosperity=0)=>crowsInstitutionSaleOffers({prosperity,buildings:[{type,level}]});
test('merchant purchases stock without the merchant sell-level cap',()=>{
 assert.equal(find(sales('smithy'),'bear-trap').mode,'direct');
 assert.equal(find(sales('alchemyLab'),'greater-healing-potion').price,500);
 assert.ok(find(sales('bookshop'),'spellbook-devour-soul'));
 assert.ok(!find(sales('shop'),'light-armor'));
 assert.ok(!find(sales('smithy'),'greater-healing-potion'));
 assert.ok(!find(sales('stable'),'sword'));
});
test('unpriced treasure/materials and auctions are appraisal only; canonical base price consistent',()=>{
 assert.equal(find(sales('shop'),'gem').mode,'request');
 assert.equal(find(sales('shop'),'gem').price,undefined);
 assert.ok(!find(sales('shop'),'crafting-material-log'));
 assert.equal(find(sales('smithy'),'crafting-material-log').mode,'request');
 assert.equal(find(sales('alchemyLab'),'creature-part').price,undefined);
 assert.equal(find(sales('enchanter'),'gem').mode,'request');
 assert.ok(sales('auctionHouse').every(x=>x.mode==='request'&&x.service==='sell'));
 assert.equal(find(sales('shop'),'chain').price,10);
 assert.equal(find(sales('smithy'),'chain').price,10);
 assert.deepEqual(sales('inn',5,10),[]);
});

test('PT3 p45 materials have typed values and may be sold only by a matching merchant',()=>{
 const ordinary=crowPT3CreaturePartItems.filter(i=>i.partType!=='elemental');
 assert.equal(ordinary.length,7);assert.ok(ordinary.every(i=>i.price===20&&i.stack===5&&i.slots===1));
 assert.equal(crowPT3CreaturePartItems.find(i=>i.partType==='elemental').price,3000);
 assert.equal(find(sales('alchemyLab'),'creature-part').mode,'request');
 assert.equal(find(sales('alchemyLab'),'creature-part-animal'),undefined);
 assert.equal(find(sales('alchemyLab'),'creature-part-elemental'),undefined);
 for(const item of ordinary.filter(i=>i.partType!=='animal')){
  const sale=sales('alchemyLab').find(x=>x.itemId===item.id);
  assert.equal(sale.mode,'direct');assert.equal(sale.price,20);
 }
 assert.equal(find(sales('enchanter'),'creature-part-animal').price,20);
 for(const type of ['alchemyLab','enchanter','auctionHouse','shop','smithy','inn','stable','barracks','beacon','bookshop']){
  const stock=catalog(type,1);
  assert.equal(find(stock,'creature-part-elemental'),undefined);
  assert.ok(stock.every(x=>!x.itemId?.startsWith('crow-pt3-item-creature-part')));
 }
 assert.equal(find(catalog('auctionHouse',1),'creature-part-animal').mode,'request');
 assert.equal(find(sales('auctionHouse'),'creature-part-elemental').price,3000);
 assert.equal(find(sales('auctionHouse'),'creature-part-elemental').mode,'request');
 assert.equal(find(sales('enchanter'),'creature-part-elemental').mode,'request');
 assert.equal(find(sales('shop'),'creature-part-demon'),undefined);
});
