// Source: PT3 Rules, Edges/Banes and Conditions. Only the acting creature
// is known here; opposing target effects remain GM decisions.
export function crowConditionRoll(crow,{attack=false,melee=false,edges=0,banes=0,modifier=0}={}) {
  const edgeCount=Math.min(2,edges+Number(crow?.Blessed===1));
  const baneCount=Math.min(2,banes+Number(crow?.Weakened===1)+Number(melee&&crow?.Prone===1));
  const level=edgeCount-baneCount;
  return {rollModifier:Math.abs(level)===1?modifier+2*level:modifier,
    tierShift:Math.abs(level)===2?Math.sign(level):0,
    attackBonus:attack&&crow?.Blessed===1?modifier:0};
}
export function crowAdjustedTier(roll,shift=0,criticalThreshold=19) {
 const raw=roll.groups[0].faces.reduce((sum,n)=>sum+n,0),doom=raw<=3,critical=raw>=criticalThreshold;
 return {doom,critical,tier:doom?1:critical?3:Math.max(1,Math.min(3,(roll.total<=11?1:roll.total<=16?2:3)+shift))};
}
