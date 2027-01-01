export type ArchiveMetadata = {white:string;black:string;opponent:string;eco:string;opening:string;openingName:string;openingKey:string;dateIso:string;timeControl:string;pgnResult:string};
export function extractArchiveMetadata(entry: {pgn:string;date?:string;color?:'w'|'b';result?:string}): ArchiveMetadata;
export function validateArchivePgn(pgn:string): {valid:boolean;comments:number;braceComments:number;semicolonComments:number;nags:number;ravs:number;maxRavDepth:number;warnings:string[]};
export function buildArchivePgnExport(entries:ReadonlyArray<{pgn:string}>):string;
export function filterArchiveEntries(rows:ReadonlyArray<unknown>,filters?:Record<string,unknown>,reviewedKeys?:Set<string>):unknown[];
export function compareArchiveGames(firstPgn:string,secondPgn:string): {commonPlies:number;firstDivergence:{ply:number;first:string;second:string}|null;firstMoves:string[];secondMoves:string[];firstResult:string;secondResult:string};
export function buildSmartCollections(rows:ReadonlyArray<unknown>,reviewedKeys?:Set<string>):Array<{id:string;label:string;count:number}>;
