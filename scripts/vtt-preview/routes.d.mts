export function marksAt<T extends {x:number;y:number}>(marks:readonly T[],position:{q:number;r:number}):T[];
export function routesAt<T extends {kind:string;points:[number,number][];crossing?:[number,number]}>(routes:readonly T[],position:{q:number;r:number},visibleMarks:readonly {kind:string;x:number;y:number}[], options?:{wholeWaterEdges?:boolean;extendLocalRoads?:boolean}):T[];
export function interiorWaterArtwork<T extends {kind:string;visibilityKey?:string}>(cells:readonly {q:number;r:number}[],items:readonly T[],overrides?:Record<string,string>,position?:{q:number;r:number}|null):T[];
