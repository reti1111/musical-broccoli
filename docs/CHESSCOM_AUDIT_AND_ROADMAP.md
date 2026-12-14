# CHECKMATE ARENA — Chess.com özellik denetimi ve geliştirme planı

Denetim tarihi: 2026-12-14  
İncelenen uygulama: React + TypeScript + Vite + chess.js, istemci tarafında çalışan CHECKMATE ARENA.

Bu belge Chess.com'un ürün deneyimini ve herkese açık yardım belgelerinde açıklanan özelliklerini referans alır. Amaç Chess.com'un marka kimliğini, görsellerini veya özel uygulama kodunu kopyalamak değil; benzer satranç iş akışlarını özgün bir arayüzle sunmaktır.

## 1. Referans alınan Chess.com deneyimleri

- **Oyun ve rakipler:** canlı oyun akışı, bilgisayar rakipleri, farklı süre kontrolleri ve oyun geçmişi.
- **Game Review:** oyun grafiği, doğruluk göstergesi, hamle sınıflandırmaları, kritik anlar ve hamleyi yeniden deneme.
- **Analysis Board:** konum inceleme, varyantları deneme, motor çizgileri ve tahtada hamle yapma.
- **Game Explorer / Opening Explorer:** açılış konumuna göre hamle sıklığı, sonuç dağılımı ve örnek oyunlar.
- **Puzzles:** taktik problemleri, ipuçları ve çözüm geri bildirimi.
- **Lessons / Openings:** konuya göre öğrenme içerikleri ve açılış eğitimi.
- **Stats / Insights:** oyun performansı, renk ve zaman kontrolüne göre istatistikler.
- **Topluluk:** arkadaşlar, kulüpler, turnuvalar, izleyiciler ve çevrimiçi oyunlar.

Kaynaklar:
- https://support.chess.com/en/articles/8584089-how-does-game-review-work
- https://support.chess.com/en/articles/8572705-how-are-moves-classified-what-is-a-blunder-or-brilliant-etc
- https://support.chess.com/en/articles/8583825-how-do-i-use-the-analysis-board
- https://support.chess.com/en/articles/8615183-what-is-the-game-explorer
- https://www.chess.com/article/view/chesscom-features

## 2. CHECKMATE ARENA'da mevcut olanlar

- Yasal hamle doğrulaması, şah, mat, pat, beraberlik ve terfi.
- Tıklama ve sürükle-bırak ile taş hareketi.
- Aynı cihazda iki oyuncu veya yerel bilgisayar rakibi.
- Üç bilgisayar zorluk seviyesi; Web Worker üzerinde çalışan özel alpha-beta motoru.
- Süre kontrolleri, saat duraklatma ve süre bitişi.
- Hamle geçmişi, geri alma, tahta çevirme.
- PGN içe/dışa aktarma ve FEN yükleme/kopyalama.
- Cihazda otomatik kayıt ve son tamamlanan oyunların yerel arşivi.
- İki adet matta-bir bulmacası ve üç temel mini ders.
- Üç açılış rehberi: İtalyan, Londra ve Sicilya.
- Üç tahta teması, hamle sesi, klavye kısayolları.
- Yerel motor ipucu ve mevcut konum için üç aday çizgiye kadar analiz.
- Alınan taşlar ve materyal farkı.
- PWA kurulumu ve temel çevrimdışı uygulama kabuğu.

## 3. Denetimde bulunan boşluklar

| Alan | Mevcut durum | Hedef |
|---|---|---|
| Oyun inceleme | Arşivden oyun açılabiliyor; hamleye göre gezinme yoktu | Hamleye tıklama ve önceki/sonraki konum gezinmesi eklendi |
| Game Review | Tam oyun motor incelemesi yok | Her hamle için motor değerlendirmesi, grafik, kalite sınıfları ve açıklama |
| Motor | Özel yerel motor; Stockfish değil | Lisans bildirimleriyle Stockfish WASM seçeneği |
| Açılış gezgini | Üç kısa rehber | ECO tanıma, hamle ağacı ve güvenilir oyun verisi |
| Bulmacalar | İki sabit pozisyon | Doğrulanmış, temalı ve derecelendirilmiş bulmaca havuzu |
| Öğrenme | Üç mini ders | Etkileşimli dersler, alıştırmalar ve ilerleme |
| İstatistikler | Yerel maç sayıları ve sonuçlar | Renk, süre, açılış, taktik ve oyun evresi kırılımları |
| Sosyal/çevrimiçi | Yok | Güvenli sunucu, gerçek zamanlı maç ve moderasyon |
| Kişisel veri | Hesapsız, cihaz içi kayıt | İsteğe bağlı eşitleme; yerel oyun için hesap zorunlu değil |

## 4. Bu denetim kapsamında eklenen özellik

### Arşiv oyunlarında hamle gezinmesi
- Arşivden açılan oyunun başlangıç konumu ve hamle dizisi çıkarılır.
- Hamle listesinde beyaz veya siyah hamlesine tıklanınca tahta o konuma gider.
- İlk hamle, önceki hamle, sonraki hamle ve son hamle kontrolleri bulunur.
- İnceleme modundan tam oyun konumuna geri dönülebilir.
- İnceleme sırasında tahtada yanlışlıkla yeni hamle oynanması engellenir.

## 5. Geliştirme sırası

### A — Oyun inceleme ve analiz
1. Hamle gezinmesi (uygulandı).
2. Tahta üzerinde değerlendirme grafiği.
3. Tam oyun boyunca motor analizi.
4. Hamle kalite sınıflandırması ve açıklamaları.
5. Kritik anı yeniden deneme.
6. Varyantları inceleme ve PGN yorumları.

### B — Motor ve açılışlar
1. Stockfish WASM entegrasyonu için lisans ve paket değerlendirmesi.
2. Motor derinliği, süre ve Multi-PV ayarları.
3. Açılış/ECO tanıma.
4. Açılış gezgini ve güvenilir oyun verisi.
5. Kişisel açılış repertuvarı.

### C — Antrenman
1. Daha büyük ve doğrulanmış bulmaca seti.
2. Taktik temaları ve kademeli ipuçları.
3. Günlük çalışma akışı.
4. Açılış ve oyun sonu dersleri.
5. Yerel ilerleme raporu.

### D — İstatistik ve ürün kalitesi
1. Oyun kalitesi ve performans eğilimleri.
2. Mobil tahta, erişilebilirlik ve renk seçenekleri.
3. Otomatik kurallar ve motor testleri.
4. PWA çevrimdışı testleri ve hata raporlama.

### E — Çevrimiçi topluluk (ayrı altyapı projesi)
Arkadaş maçı, eşleştirme, dereceli oyun, kulüpler ve turnuvalar güvenli bir sunucu ve gerçek zamanlı iletişim gerektirir. Bu özellikler yalnızca tarayıcıda çalışan bir uygulamaya güvenli biçimde eklenemez. Yerel oyun ve analiz için hesap zorunluluğu getirilmemelidir.

## 6. 10.000 özellik hedefi nasıl ele alınacak?

10.000 yüzeysel düğme veya birbirinin kopyası seçenek eklemek kaliteyi artırmaz. Hedef; oyun, analiz, motor, açılış, bulmaca, öğrenme, istatistik, erişilebilirlik, platform ve topluluk alanlarında küçük ve test edilebilir teslimatlara bölünmüş büyük bir ürün envanteridir. Her teslimat için:
- kullanıcıya sağladığı somut değer,
- bağımlılıklar ve veri kaynağı,
- çevrimdışı/çevrimiçi gereksinimi,
- test ve kabul ölçütü,
- sürüm notu
tanımlanacaktır.

Bu belge bir denetim ve yol haritasıdır; gelecekteki maddeler uygulanmış özellikler olarak değerlendirilmemelidir.

## 7. Ürün ilkeleri

- Temel satranç oyunu hesapsız ve ücretsiz kalır.
- Oyun kayıtları varsayılan olarak cihazda tutulur.
- Motorun gerçek gücü ve sınırları doğru etiketlenir; özel motor Stockfish diye tanıtılmaz.
- Çevrimiçi özellikler sunucu güvenliği ve moderasyon tamamlanmadan yayımlanmaz.
- Tasarım özgün kalır; Chess.com'un markası veya özel görselleri kopyalanmaz.
