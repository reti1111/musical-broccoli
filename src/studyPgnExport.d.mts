export type StudyVariation = {id?:string;name?:string;fen:string;san:string[];parentId?:string;branchPly?:number};
export function buildStudyPgn(input:{mainlinePgn:string;notes?:Record<string,string>;variations?:StudyVariation[]}):string;
export function readVeyraPgnVariations(pgn:string):StudyVariation[];