# CHECKMATE ARENA — Chess.com özellik denetimi ve geliştirme planı

Denetim tarihi: 2026-12-19 · güncelleme: CHECKMATE ARENA 0.20.0  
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
| Motor | Özel yerel rakip ve oyun inceleme motoru; tek konum analizi artık Stockfish 19 Lite WASM | Daha derin analiz, oyun incelemesine Stockfish entegrasyonu ve isteğe bağlı güç ayarı |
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
1. Stockfish 19 Lite WASM ile tek konum analizi (0.14.0 uygulandı).
2. Stockfish'i tam oyun incelemesine ve bilgisayar rakibine entegre etme.
3. Motor derinliği, süre ve Multi-PV ayarlarını kullanıcıya açma.
4. Açılış/ECO tanıma.
5. Açılış gezgini ve lisansı/veri kaynağı doğrulanmış oyun verisi.
6. Kişisel açılış repertuvarı.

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


## 8. Stockfish WASM teslimatı (0.14.0)

- `stockfish@19.0.1` sabit sürüm olarak eklenir; build aşamasında Lite single-threaded JS/WASM ve GPL lisans metni `public/stockfish/` klasörüne kopyalanır.
- Tek konum analizi UCI Worker ile Stockfish kullanır; üç adaya kadar MultiPV varyantı, derinlik, düğüm sayısı, değerlendirme ve SAN ana varyantı gösterilir.
- Bilgisayar rakibi ve tam oyun raporu henüz Stockfish kullanmaz. Bu kapsam ayrımı arayüzde ve README'de açıkça belirtilir.
- Çok iş parçacıklı motor yerine single-threaded Lite seçilmiştir: COOP/COEP başlıklarına ihtiyaç duymaz, statik hostlarda daha kolay çalışır ve yaklaşık 1.8 MB boyutundadır.
- Motorun GPL-3.0 yükümlülükleri için kaynak ve lisans bağlantıları `THIRD_PARTY_NOTICES.md` içinde tutulur.


## 9. 0.15.0 teslimatı

- 18 temel açılışın ECO kodu, tanınan SAN dizisi, kısa planı ve devam önerileriyle yerel açılış gezgini.
- Günlük döngüyle seçilen bulmaca ve mevcut bulmacalarda zorluk/puan/tema etiketleri. Bulmaca havuzu hâlen küçük; daha geniş ve doğrulanmış bir havuz sonraki teslimattır.
- Tam oyun raporunda açılış, oyun ortası ve oyun sonu için ayrı yaklaşık performans özeti. Sınıflandırma hızlı yerel motorun kayıp tahminine dayanır; resmî doğruluk değildir.
- Gerçek zamanlı arkadaş maçları bu istemci-only mimaride etkinleştirilmedi. Güvenli sunucu, oturum yönetimi, hamle doğrulama, yeniden bağlanma ve moderasyon gereksinimleri ayrı mimari belgede tanımlanır.


## 11. 0.18.0 — Bot motoru ve arena iyileştirmesi

- Stockfish Worker URL'si Vite modülünün URL'sine göre çözülür; farklı yayın yollarında sabit kök yoluna bağımlılık kaldırılır.
- UCI yanıtları satır satır işlenir; motor başlatma, hazır olma, arama, en iyi hamle, hata ve zaman aşımı durumları yönetilir.
- Bot hamlesi chess.js ile tekrar doğrulanır; geçersiz veya eski konumdan gelen hamle uygulanmaz.
- Bot araması mobil performans için sınırlı `movetime` kullanır.
- Bot kataloğu 24 profilden 50 özgün profile çıkarıldı. Güç etiketleri tahminidir, Elo ölçümü değildir.
- Ana sayfadaki Botlarla oyna kartı bilgisayara karşı oyun modunu doğrudan etkinleştirir.

## 10. 0.17.0 — Bot Arena ve varyant teslimatı

- 50 özgün bot profili, Stockfish Skill Level ve arama derinliği ile yapılandırılır. Güç etiketleri yaklaşık seviyelerdir; Chess.com kişiliklerinin veya gerçek oyuncuların kopyası değildir.
- chessops 0.15.2 ile sekiz varyantta yerel iki kişilik oyun: Chess960, Crazyhouse, King of the Hill, 3-Check, Atomic, Antichess, Horde ve Racing Kings.
- Varyant oyunları için motor bot desteği bu sürümde yoktur; standart satranç botları Stockfish kullanır.
- Ana sayfada bot arenası ve varyantlar için doğrudan giriş kartları.
- chessops GPL-3.0-or-later yükümlülükleri üçüncü taraf bildirimlerine eklendi.


## 12. 0.20.0 — PWA dağıtım ve önbellek güvenliği

- Service worker kaydı Vite'ın BASE_URL değerinden çözülür; uygulama kök dizinde veya bir proje alt dizininde yayınlanabilir.
- HTML içindeki manifest ve ikon yolları BASE_URL ile üretilir; web manifest içindeki başlangıç, kapsam ve ikon yolları görecelidir.
- Service worker yalnızca kendi kayıt kapsamındaki istekleri yönetir.
- Eski önbellek temizliği yalnızca CHECKMATE ARENA ön eki taşıyan önbelleklerle sınırlıdır; aynı origin üzerindeki diğer uygulamaların önbellekleri silinmez.
- App shell önbelleğinin adı sürüm numarası içerir; yeni sürüm kurulduğunda eski uygulama kabuğu kontrollü biçimde yenilenir.
- Paket sürümü, README ve değişiklik günlüğü 0.20.0 olarak eşitlendi.
- Stockfish.js Lite sürüm notu, kopyalama betiğindeki dosya boyutu ve SHA-256 kontrolleriyle eşleşecek biçimde 19.0.1 olarak düzeltildi.

Bu sürümde yeni çevrimiçi maç altyapısı eklenmedi. Arkadaş maçları, eşleştirme ve dereceli oyunlar için ayrı sunucu, güvenli oturum yönetimi, sunucu tarafı hamle doğrulaması ve moderasyon tasarımı hâlâ ayrı bir aşamadır.
