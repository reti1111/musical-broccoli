export const RIFT_TRIALS = [
  {
    id: 'queen-echo',
    chapter: '01 · ZÜMRÜT YANKISI',
    title: 'Vezirin Son Yankısı',
    subtitle: 'Bir hamle, sonsuz sessizlik.',
    story: 'Rakip şah köşeye sıkıştı. Bu zaman yarığında tek bir doğru hamle bütün kaçış yollarını kapatıyor.',
    objective: 'Tek hamlede şah mat et.',
    fen: '7k/8/5KQ1/8/8/8/8/8 w - - 0 1',
    solution: 'g6g7',
    solutionLabel: 'Qg7#',
    success: 'Şah mat! İlk zaman yarığını sabitledin.',
    shard: 'Mat Yankısı',
    difficulty: 'Kolay',
  },
  {
    id: 'queen-capture',
    chapter: '02 · KAYIP VEZİR',
    title: 'Vezirin Bedeli',
    subtitle: 'Bazen en güçlü savunma, cesur bir yakalamadır.',
    story: 'Şahın tehdit altında. Rakibin veziri çok yakında ama onu koruyan bir taş yok. Zamanı doğru oku.',
    objective: 'Şah çekini bitir ve veziri kazan.',
    fen: '4k3/8/8/8/8/8/4q3/4K3 w - - 0 1',
    solution: 'e1e2',
    solutionLabel: 'Kxe2',
    success: 'Vezir kazanıldı! Tehdidi fırsata çevirdin.',
    shard: 'Vezir Yankısı',
    difficulty: 'Orta',
  },
  {
    id: 'last-promotion',
    chapter: '03 · SON IŞIK',
    title: 'Son Işık',
    subtitle: 'Küçük bir piyon, yeni bir geleceğin anahtarı.',
    story: 'Piyonun son yataya bir adım uzakta. Terfiyi bul ve rakip şahı yeni vezirinle karşıla.',
    objective: 'Piyonunu vezire terfi ettir.',
    fen: '7k/P7/2K5/8/8/8/8/8 w - - 0 1',
    solution: 'a7a8q',
    solutionLabel: 'a8=Q+',
    success: 'Terfi tamamlandı! Son zaman yarığı da açıldı.',
    shard: 'Terfi Yankısı',
    difficulty: 'Orta',
  },
];

export function getRiftTrial(id) {
  return RIFT_TRIALS.find((trial) => trial.id === id) ?? RIFT_TRIALS[0];
}
