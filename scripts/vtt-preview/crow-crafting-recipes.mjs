// October PT3, Characters pp. 32–34, 36, 41. Standard items with
// canonical digital inventory cards; no upgrades or enchantments.
const prefix='crow-pt3-item-';
const smith='blacksmithing',alchemy='alchemy';
const rows=[
 ...['ball-bearings','block-tackle','caltrops','chain','lockpick-set','miner-s-pick','padlock','pitons','pot','shovel'].map(key=>[key,smith,1,'iron',1,5,1]),
 ['bear-trap',smith,2,'treated-iron',1,15,1],
 ['oil-flask',alchemy,1,'creature',1,5,4],['soap',alchemy,1,'creature',1,5,4],['torch',alchemy,1,'hickory',1,5,4],
 ...['hammer','mace','flail','maul','handaxe','axe','halberd','greataxe','knife','sword','glaive','greatsword','stiletto','spear','pike','warpick','quiver-of-arrows','case-of-20-crossbow-bolts'].map(key=>[key,smith,1,'iron',1,5,1]),
 ...['shortbow','longbow','crossbow'].map(key=>[key,smith,1,'hickory',1,5,1]),
 ['light-armor',smith,1,'animal',2,10,1],['medium-armor',smith,1,'iron',16,20,1],['heavy-armor',smith,1,'iron',24,30,1],['shield',smith,1,'iron',4,5,1],
 ['acid-vial',alchemy,1,'monster',1,5,1],['strong-acid-vial',alchemy,2,'monster',3,15,1],['demolition-bomb',alchemy,3,'demon',10,50,1],['fire-bomb',alchemy,1,'demon',3,15,1],['force-bomb',alchemy,4,'angel',25,125,1],['gluepot',alchemy,1,'monster',2,7,1],['hallucinogenic-poison',alchemy,3,'plant',10,50,1],['healing-potion',alchemy,1,'monster',1,5,1],['greater-healing-potion',alchemy,3,'monster',5,25,1],['phasing-potion',alchemy,4,'blood-creature',10,50,1],['poison-vial',alchemy,1,'monster',1,5,1],['strong-poison',alchemy,2,'monster',3,15,1],['rage-potion',alchemy,2,'monster',3,15,1],['sleep-poison',alchemy,3,'plant',5,25,1],['smoke-bomb',alchemy,1,'demon',1,5,1],['speed-potion',alchemy,1,'monster',1,5,1],['truth-poison',alchemy,2,'angel',3,15,1],['weakening-gas-bomb',alchemy,2,'undead',5,25,1],
];
export const crowCraftRecipes=Object.freeze(rows.map(([key,expertise,complexity,material,quantity,goal,yieldCount])=>Object.freeze({id:prefix+key,expertise,complexity,material,quantity,goal,yield:yieldCount})));
const recipes=new Map(crowCraftRecipes.map(r=>[r.id,r]));
export const crowCraftRecipe=id=>recipes.get(id);
export const crowCraftMaterials=Object.freeze({
 iron:['Железный слиток','Iron bar'],'treated-iron':['Обработанный железный слиток','Treated iron bar'],
 hickory:['Бревно гикори','Hickory log'],creature:['Часть существа (любая)','Creature part (any)'],
 monster:['Часть чудовища (любая)','Monster part (any)'],animal:['Часть животного','Animal part'],
 angel:['Часть ангела','Angel part'],'blood-creature':['Часть кровавого существа','Blood creature part'],
 demon:['Часть демона','Demon part'],plant:['Часть растения-чудовища','Monster plant part'],undead:['Часть нежити','Undead part']
});
export const validCrowCraftProgress=x=>x&&Object.keys(x).length===2&&!!crowCraftRecipe(x.recipe)&&Number.isSafeInteger(x.points)&&x.points>0&&x.points<crowCraftRecipe(x.recipe).goal;
