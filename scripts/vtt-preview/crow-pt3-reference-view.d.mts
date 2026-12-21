export type CrowPT3Source={book:'characters'|'rules'|'inventory';page:number;name:string;id?:string;regions?:[number,number,number,number][]};
export const crowPT3Originals:Readonly<Record<CrowPT3Source['book'],Readonly<{name:string;hash:string}>>>;
export function createCrowPT3SourceView(ru:boolean,kind:string):{node:HTMLDetailsElement;show(next?:CrowPT3Source):void};
export function crowPT3FileIsExact(book:string,file:Blob,hash?:SubtleCrypto):Promise<boolean>;
export function readCrowPT3Regions(items:{x:number;y:number;text:string}[],regions:CrowPT3Source['regions']):string;
