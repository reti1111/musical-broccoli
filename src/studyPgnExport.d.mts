export type StudyVariation = {id?:string;name?:string;fen:string;san:string[];parentId?:string;branchPly?:number};
export type ParsedStudyVariation = StudyVariation & {id:string;name:string};
export function buildStudyPgn(input:{mainlinePgn:string;notes?:Record<string,string>;variations?:StudyVariation[]}):string;
export function readVeyraPgnVariations(pgn:string):StudyVariation[];
export function parseStandardPgnVariations(pgn:string):{mainlinePgn:string;variations:ParsedStudyVariation[]};
