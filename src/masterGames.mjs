export const MASTER_GAMES = [
  {
    id: 'morphy-opera-1858',
    title: 'Opera Oyunu',
    white: 'Paul Morphy',
    black: 'Duke Karl / Count Isouard',
    event: 'Paris Opera House',
    year: 1858,
    result: '1-0',
    pgn: '[Event "Paris Opera House"]\n[Site "Paris FRA"]\n[Date "1858.??.??"]\n[White "Paul Morphy"]\n[Black "Duke Karl / Count Isouard"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0',
    annotations: [
      { ply: 5, title: 'Merkezi açmak', text: 'Morphy merkezi açıp taş gelişimini hızlandırıyor. Siyahın erken ...Bg4 hamlesi gelişim yarışında zaman kaybettiriyor.' },
      { ply: 9, title: 'Gelişim üstünlüğü', text: 'Beyaz taşlarını aktif karelere getirirken Siyahın şahı merkezde kalıyor. Materyal saymaktan önce taş aktivitesini değerlendir.' },
      { ply: 15, title: 'Zorlayıcı final', text: 'Beyazın ağır taşları açık hatlarda birleşiyor. Son kombinasyon, rakibin şahını ve savunma taşlarını aynı anda hedef alıyor.' }
    ]
  },
  {
    id: 'anderssen-immortal-1851',
    title: 'Ölümsüz Oyun',
    white: 'Adolf Anderssen',
    black: 'Lionel Kieseritzky',
    event: 'London casual game',
    year: 1851,
    result: '1-0',
    pgn: '[Event "London casual game"]\n[Site "London ENG"]\n[Date "1851.??.??"]\n[White "Adolf Anderssen"]\n[Black "Lionel Kieseritzky"]\n[Result "1-0"]\n\n1. e4 e5 2. f4 exf4 3. Bc4 Qh4+ 4. Kf1 b5 5. Bxb5 Nf6 6. Nf3 Qh6 7. d3 Nh5 8. Nh4 Qg5 9. Nf5 c6 10. g4 Nf6 11. Rg1 cxb5 12. h4 Qg6 13. h5 Qg5 14. Qf3 Ng8 15. Bxf4 Qf6 16. Nc3 Bc5 17. Nd5 Qxb2 18. Bd6 Bxg1 19. e5 Qxa1+ 20. Ke2 Na6 21. Nxg7+ Kd8 22. Qf6+ Nxf6 23. Be7# 1-0',
    annotations: [
      { ply: 3, title: 'Şah güvenliği bedeli', text: 'Siyah erken vezir çıkışıyla şah çekiyor ancak gelişim temposunu kaybediyor. Şahın güvenliği ve taşların gelişimi birlikte düşünülmeli.' },
      { ply: 17, title: 'Taş fedaları', text: 'Anderssen materyal yerine inisiyatif ve açık hatlar için taşlarını veriyor. Fedanın değeri, zorlayıcı devamların gerçekten var olmasına bağlı.' },
      { ply: 22, title: 'Son koordinasyon', text: 'Finalde kalan taşlar mat ağını tamamlıyor. Oyunun öğretici yanı, saldıran taşların birlikte çalışması.' }
    ]
  }
];

export function readMasterGame(id) {
  return MASTER_GAMES.find(game => game.id === id) ?? MASTER_GAMES[0];
}
