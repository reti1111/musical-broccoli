export type DailyPuzzle={id:number;key:string;title:string;theme:string;difficulty:string;rating:number;fen:string;solution:string};
export const DAILY_PUZZLES:DailyPuzzle[]=[
  {
    "id": 1,
    "key": "rook-net-normal",
    "title": "Kale desteğiyle mat",
    "theme": "Hat kontrolü",
    "difficulty": "Orta",
    "rating": 1150,
    "fen": "7k/6pp/5Q2/8/8/8/8/6RK w - - 0 1",
    "solution": "f6g7"
  },
  {
    "id": 2,
    "key": "rook-net-ayna",
    "title": "Kale desteğiyle mat",
    "theme": "Hat kontrolü",
    "difficulty": "Orta",
    "rating": 1150,
    "fen": "k7/pp6/2Q5/8/8/8/8/KR6 w - - 0 1",
    "solution": "c6b7"
  },
  {
    "id": 3,
    "key": "rook-net-ters-renk",
    "title": "Kale desteğiyle mat",
    "theme": "Hat kontrolü",
    "difficulty": "Orta",
    "rating": 1150,
    "fen": "6rk/8/8/8/8/5q2/6PP/7K b - - 0 1",
    "solution": "f3g2"
  },
  {
    "id": 4,
    "key": "rook-net-donus",
    "title": "Kale desteğiyle mat",
    "theme": "Hat kontrolü",
    "difficulty": "Orta",
    "rating": 1150,
    "fen": "kr6/8/8/8/8/2q5/PP6/K7 b - - 0 1",
    "solution": "c3b2"
  },
  {
    "id": 5,
    "key": "king-support-normal",
    "title": "Şahın koruduğu kare",
    "theme": "Korunan mat karesi",
    "difficulty": "Kolay",
    "rating": 950,
    "fen": "k7/8/1QK5/8/8/8/8/8 w - - 0 1",
    "solution": "b6b7"
  },
  {
    "id": 6,
    "key": "king-support-ayna",
    "title": "Şahın koruduğu kare",
    "theme": "Korunan mat karesi",
    "difficulty": "Kolay",
    "rating": 950,
    "fen": "7k/8/5KQ1/8/8/8/8/8 w - - 0 1",
    "solution": "g6g7"
  },
  {
    "id": 7,
    "key": "king-support-ters-renk",
    "title": "Şahın koruduğu kare",
    "theme": "Korunan mat karesi",
    "difficulty": "Kolay",
    "rating": 950,
    "fen": "8/8/8/8/8/1qk5/8/K7 b - - 0 1",
    "solution": "b3b2"
  },
  {
    "id": 8,
    "key": "king-support-donus",
    "title": "Şahın koruduğu kare",
    "theme": "Korunan mat karesi",
    "difficulty": "Kolay",
    "rating": 950,
    "fen": "8/8/8/8/8/5kq1/8/7K b - - 0 1",
    "solution": "g3g2"
  },
  {
    "id": 9,
    "key": "queen-net-normal",
    "title": "Vezir ağı",
    "theme": "Şah kaçış kareleri",
    "difficulty": "Kolay",
    "rating": 850,
    "fen": "7k/8/5KQ1/8/8/8/8/8 w - - 0 1",
    "solution": "g6g7"
  },
  {
    "id": 10,
    "key": "queen-net-ayna",
    "title": "Vezir ağı",
    "theme": "Şah kaçış kareleri",
    "difficulty": "Kolay",
    "rating": 850,
    "fen": "k7/8/1QK5/8/8/8/8/8 w - - 0 1",
    "solution": "b6b7"
  },
  {
    "id": 11,
    "key": "queen-net-ters-renk",
    "title": "Vezir ağı",
    "theme": "Şah kaçış kareleri",
    "difficulty": "Kolay",
    "rating": 850,
    "fen": "8/8/8/8/8/5kq1/8/7K b - - 0 1",
    "solution": "g3g2"
  },
  {
    "id": 12,
    "key": "queen-net-donus",
    "title": "Vezir ağı",
    "theme": "Şah kaçış kareleri",
    "difficulty": "Kolay",
    "rating": 850,
    "fen": "8/8/8/8/8/1qk5/8/K7 b - - 0 1",
    "solution": "b3b2"
  },
  {
    "id": 13,
    "key": "queen-finish-normal",
    "title": "Son kare",
    "theme": "Korunan vezir fedası",
    "difficulty": "Orta",
    "rating": 1050,
    "fen": "7k/5Q2/5K2/8/8/8/8/8 w - - 0 1",
    "solution": "f7g7"
  },
  {
    "id": 14,
    "key": "queen-finish-ayna",
    "title": "Son kare",
    "theme": "Korunan vezir fedası",
    "difficulty": "Orta",
    "rating": 1050,
    "fen": "k7/2Q5/2K5/8/8/8/8/8 w - - 0 1",
    "solution": "c7b7"
  },
  {
    "id": 15,
    "key": "queen-finish-ters-renk",
    "title": "Son kare",
    "theme": "Korunan vezir fedası",
    "difficulty": "Orta",
    "rating": 1050,
    "fen": "8/8/8/8/8/5k2/5q2/7K b - - 0 1",
    "solution": "f2g2"
  },
  {
    "id": 16,
    "key": "queen-finish-donus",
    "title": "Son kare",
    "theme": "Korunan vezir fedası",
    "difficulty": "Orta",
    "rating": 1050,
    "fen": "8/8/8/8/8/2k5/2q5/K7 b - - 0 1",
    "solution": "c2b2"
  }
];
export const DAILY_START='2026-01-01';
export const DAILY_END='2027-12-31';
export function dailyPuzzleFor(day:string){
 if(day<DAILY_START||day>DAILY_END)return null;
 const date=new Date(day+'T12:00:00');const start=new Date(DAILY_START+'T12:00:00');
 const offset=Math.round((date.getTime()-start.getTime())/86400000);
 return DAILY_PUZZLES[offset%DAILY_PUZZLES.length]??null;
}
export function localPuzzleDay(date=new Date()){
 return date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0')+'-'+String(date.getDate()).padStart(2,'0');
}
