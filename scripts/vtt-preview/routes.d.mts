export function marksAt<T extends {x:number;y:number}>(marks:readonly T[],position:{q:number;r:number}):T[];
export function routesAt<T extends {kind:string;points:[number,number][];crossing?:[number,number]}>(routes:readonly T[],position:{q:number;r:number},visibleMarks:readonly {kind:string;x:number;y:number}[]):T[];
