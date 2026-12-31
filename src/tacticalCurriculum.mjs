export const TACTICAL_CURRICULUM = [
  {
    id: 'knight-fork',
    title: 'At çatalı: kaleyi kazan',
    theme: 'Çatal',
    level: 'Orta',
    rating: 1250,
    fen: 'r3k3/8/8/1N6/8/8/8/6K1 w - - 0 1',
    line: ['Nc7+', 'Ke7', 'Nxa8'],
    explanation: 'At c7’den şah çekerek aynı anda köşedeki kaleyi hedefler. Önce şah çekişinin rakibi nasıl zorladığını, sonra kaleyi nasıl kazandığını gör.'
  },
  {
    id: 'absolute-pin',
    title: 'Mutlak açmaz: veziri kazan',
    theme: 'Açmaz',
    level: 'Orta',
    rating: 1350,
    fen: '4k3/4q3/8/8/1B6/8/8/4R1K1 w - - 0 1',
    line: ['Rxe7+', 'Kd8'],
    explanation: 'Kale e7’deki veziri alırken şah çekiyor. Rakip şahın yasal cevabını hesapla; taşın arkasındaki şah nedeniyle vezir kaçamıyor.'
  },
  {
    id: 'rook-file-pin',
    title: 'Açık hatta taktik baskı',
    theme: 'Açmaz ve şah',
    level: 'İleri',
    rating: 1500,
    fen: 'k7/q7/8/8/3B4/2K5/8/R7 w - - 0 1',
    line: ['Rxa7+', 'Kb8'],
    explanation: 'Birinci yataydaki kale veziri alırken şah çekiyor. Rakibin şahını güvenli kareye zorladıktan sonra kazanılan materyali kontrol et.'
  },
  {
    id: 'bishop-skewer',
    title: 'Fil şişi: veziri kazan',
    theme: 'Şiş',
    level: 'İleri',
    rating: 1650,
    fen: '4q3/3k4/8/8/2B5/8/8/7K w - - 0 1',
    line: ['Bb5+', 'Kc8', 'Bxe8'],
    explanation: 'Fil şahı öne alarak aynı çaprazdaki veziri arkada bırakır. Şah güvenli kareye çekilince vezir artık korunmasız kalır.'
  },
  {
    id: 'back-rank-mate',
    title: 'Arka sıra matı',
    theme: 'Mat ağı',
    level: 'Orta',
    rating: 1400,
    fen: '6k1/5ppp/8/8/8/8/4Q3/7K w - - 0 1',
    line: ['Qe8#'],
    explanation: 'Vezir sekizinci yatayda şahı mat eder. Kendi piyonları şahın kaçış karelerini kapattığı için savunma hamlesi kalmaz.'
  },
];

export function getTacticalPuzzle(id) {
  return TACTICAL_CURRICULUM.find(puzzle => puzzle.id === id) ?? TACTICAL_CURRICULUM[0];
}
