type Language='ru'|'en';

// A recovered ration can contribute half a coin cent. Keep all three exact
// decimal places instead of displaying a rounded amount above the real award.
export function returnXpNumber(value:number,language:Language){
 return value.toLocaleString(language==='ru'?'ru-RU':'en-US',{maximumFractionDigits:3});
}
export function returnXpPlayerLabel(playerCount:number,language:Language){
 const rem=playerCount%100,last=playerCount%10;
 const noun=language==='en'?(playerCount===1?'player':'players'):
  rem>=11&&rem<=14?'игроков':last===1?'игрок':last>=2&&last<=4?'игрока':'игроков';
 return returnXpNumber(playerCount,language)+' '+noun;
}
// Display only: the caller passes the award computed by the existing rule.
// The room writes only the committed aggregate, never the individual finds.
export function returnXpFormula(totalCents:number,playerCount:number,award:number,language:Language){
 const total=returnXpNumber(totalCents/100,language)+(language==='ru'?' зм':' gc');
 const divisor=returnXpPlayerLabel(playerCount,language);
 const result=returnXpNumber(award,language)+' XP';
 const each=language==='ru'?'каждому':'each';
 const rounded=totalCents!==award*100*playerCount?(language==='ru'?' (округлено вниз)':' (rounded down)'):'';
 return {total,divisor,result,each,rounded,text:`${total} ÷ ${divisor} = ${result} ${each}${rounded}`};
}
