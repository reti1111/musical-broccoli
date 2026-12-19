# CHECKMATE ARENA — Çevrimiçi maç altyapısı

## Durum

Bu belge bir uygulama planıdır; çevrimiçi maç özelliği henüz etkin değildir. Uygulama yerel oyun ve analiz için hesapsız çalışmaya devam eder.

## Önerilen mimari

- **Kimlik:** İsteğe bağlı misafir oturumu; kalıcı hesap yalnızca arkadaş listesi/eşitleme gibi ek özellikler için.
- **Maç servisi:** Sunucu tarafından üretilen kısa ömürlü oda kodu, oyuncu rolleri ve saat başlangıç durumu.
- **Gerçek zamanlı taşıma:** WebSocket veya yönetilen gerçek zamanlı kanal; bağlantı kesilmesi ve yeniden bağlanma protokolü.
- **Otorite:** İstemci hamle önerir; sunucu chess.js ile FEN/hamle yasallığını doğrular ve artan sıra numarasıyla yayınlar. İstemcinin gönderdiği saat veya sonuç tek başına güvenilir kabul edilmez.
- **Saatler:** Sunucu monotonic zamanına dayalı saat otoritesi, artış ve bayrak düşmesi.
- **Bütünlük:** Her hamlede maç kimliği, sıra numarası ve önceki pozisyon hash'i; tekrar gönderilen mesajların idempotent işlenmesi.
- **Güvenlik:** Rate limit, oda erişim token'ı, origin kontrolü, mesaj boyutu sınırı, abuse raporlama ve gerektiğinde oda engelleme.
- **Gizlilik:** Minimum kişisel veri, açık kullanıcı onayı, veri saklama süresi ve hesap silme akışı.
- **Gözlemleme:** Hata telemetrisi, bağlantı kopma oranı, maç sonucu uyuşmazlığı ve servis sağlığı.

## Kabul ölçütleri

1. İki farklı tarayıcıdan aynı odaya güvenli katılım.
2. Sıra dışı, yasa dışı ve tekrar oynatılmış hamlelerin sunucu tarafından reddedilmesi.
3. Yeniden bağlanınca sunucunun son doğrulanmış FEN ve saatlerinin geri yüklenmesi.
4. Tarayıcı saatinin değiştirilmesinin maç sonucunu etkilememesi.
5. Oyuncu raporlama ve kötüye kullanım önleme akışlarının test edilmesi.
6. Servis kesildiğinde yerel oyun ve yerel arşivin çalışmaya devam etmesi.

## Yayın kararı

Sunucu dağıtımı, erişim anahtarları, güvenlik testleri ve moderasyon politikası olmadan çevrimiçi maç düğmesi açılmayacaktır. Bu, kullanıcıların oyunlarını korumak için bilinçli bir ürün sınırıdır.
