export type RepertoireArchiveGame = {pgn?:string|null};
export type RepertoireOpening = {id:string;name:string;eco:string;moves:string[]};
export type RepertoireRow = {id:string;name:string;eco:string;games:number;completeLines:number;deviations:number;firstDeviationPly:number|null;expectedNextMove:string|null;playedNextMove:string|null};
export function analyzeOpeningRepertoire(archive:RepertoireArchiveGame[],openings:RepertoireOpening[]):{analyzed:number;unmatched:number;matchedGames:number;repertoire:RepertoireRow[];mostPlayed:RepertoireRow|null};