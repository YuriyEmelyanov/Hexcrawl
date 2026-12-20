export type CrowTradeRecipient = {id:string;playerId:string;playerName:string;heroName:string};
export type CrowTradeAction = {
  kind:'inventory-transfer';entryId:string;holder:string;quantity:number;recipientPlayerId:string;
};
export function createCrowTradePicker(options:{
  ru:boolean;entry:{id:string;holder:string;quantity:number;containedIn?:string};
  recipients:CrowTradeRecipient[];send:(action:CrowTradeAction)=>unknown;
}): HTMLDivElement | undefined;
