export type HirelingProfile={id:string;name:{ru:string;en:string};power:number;variantPower?:number;family:string;stamina:number;ad:number;speed:{walk:number};slots:number;stats:{mind:number;agility:number;strength:number};traits?:unknown[];actions:unknown[]};
export const hirelingProfiles:ReadonlyArray<HirelingProfile>;
export function hirelingProfile(id:unknown):HirelingProfile|undefined;
export function hirelingWage(id:unknown):number|undefined;
export function hirelingProfileLabel(id:unknown,ru:boolean):string|undefined;
export function hirelingKit(id:unknown):Array<{item:unknown;quantity:number}>|undefined;
export function hirelingTraits(id:unknown):Array<{name:{ru:string;en:string};effect:{ru:string;en:string}}>;
export function hirelingGuardSpec(id:unknown):{itemId:string;max:number}|undefined;
