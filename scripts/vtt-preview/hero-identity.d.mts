type Card={id:string;revision:number;name:string;description:string};
export function createHeroIdentity(host:HTMLElement,save:(card:Card,field:'name'|'description',value:string)=>Promise<boolean|undefined>):{
  update(card:Card|undefined,ru:boolean,disabled:boolean):void
};
export function revealHeroTab(row:HTMLElement|null|undefined,button:HTMLElement|null|undefined):void;
