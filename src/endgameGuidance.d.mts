export type KbnkGuidance={
 bishopSquare:string;
 kingSquare:string;
 targetCorner:string;
 targetCorners:string[];
 distance:number;
 stage:'corner-control'|'wrong-corner'|'edge-drive'|'drive-to-edge';
 title:string;
 hint:string;
};
export function getKbnkGuidance(fen:string):KbnkGuidance|null;
