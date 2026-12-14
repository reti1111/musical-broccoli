# CHECKMATE ARENA — 100 maddelik özellik denetimi

Bu belge, mevcut v0.9.0 istemci uygulamasında henüz bulunmayan veya gerçek bir çevrimiçi satranç platformu seviyesine ulaşmak için geliştirilmesi gereken özellikleri listeler. Liste bir geliştirme envanteridir; maddelerin tamamı şu anda uygulanmış değildir.

## 1. Satranç motoru ve analiz
1. Stockfish WebAssembly motor entegrasyonu.
2. Kullanıcı tarafından ayarlanabilir motor düşünme süresi.
3. Kullanıcı tarafından ayarlanabilir analiz derinliği ve hash belleği.
4. Multi-PV sayısının kullanıcı tarafından seçilebilmesi.
5. Hamle başına centipawn kaybı hesaplaması.
6. Hata, büyük hata, yanlışlık ve iyi hamle sınıflandırması.
7. Parlak hamle sınıflandırması için güvenilir kriterler.
8. Oyun boyunca değerlendirme grafiği.
9. Analiz sırasında canlı en iyi varyant güncellemesi.
10. Analiz raporunu PGN açıklamalarıyla dışa aktarma.

## 2. Analiz tahtası ve oyun inceleme
11. Hamle listesinde herhangi bir hamleye tıklayarak konuma gitme.
12. Önceki/sonraki hamle gezinme düğmeleri.
13. Klavye oklarıyla hamleler arasında gezinme.
14. Varyant ekleme ve varyantları ana oyundan ayırma.
15. Birden fazla varyantı karşılaştırma.
16. Analiz tahtasında hamle deneme modu.
17. Ana oyuna dönme ve denemeyi sıfırlama.
18. Ok ve kare işaretleriyle konum açıklama.
19. Analiz notlarını kullanıcı hesabında saklama.
20. Oyunun tamamı için otomatik inceleme raporu.

## 3. Açılış veritabanı
21. ECO kodu ve açılış adı tanıma.
22. Açılış hamle ağacı.
23. Açılış hamlesi oynanma sıklığı.
24. Açılışlara göre kazanma/beraberlik/kaybetme istatistikleri.
25. Usta oyunlarından örnekler.
26. Açılış repertuvarı oluşturma.
27. Beyaz ve siyah repertuvarlarını ayrı tutma.
28. Repertuvar içinden çalışma seansları.
29. Açılış hatırlama testi.
30. Açılış veritabanını filtreleme ve arama.

## 4. Bulmaca ve taktik antrenmanı
31. Büyük ve doğrulanmış bulmaca havuzu.
32. Günün bulmacası.
33. Bulmaca derecelendirmesi.
34. Kademeli ipucu sistemi.
35. Yanlış hamlede açıklayıcı geri bildirim.
36. Taktik temaya göre filtreleme.
37. Mat, çatal, açmaz, şiş, saptırma ve benzeri temalar.
38. Bulmaca serisi ve günlük devam takibi.
39. Çözüm süresi ve başarı istatistikleri.
40. Kişisel zayıflıklara göre uyarlanmış bulmaca seçimi.

## 5. Oyun modları ve rakipler
41. Çevrimiçi arkadaş maçı.
42. Davet bağlantısı ve oda kodu.
43. Eşleştirme sistemi.
44. Dereceli ve derecesiz maçlar.
45. Sunucu tarafında hamle doğrulama.
46. Sunucu tarafında saat yönetimi.
47. Bağlantı kopunca yeniden bağlanma.
48. Bilgisayara karşı farklı motor profilleri.
49. Açılış veya taktik odaklı antrenman maçları.
50. Beraberlik teklifi ve terk etme akışı.

## 6. Profil ve sosyal özellikler
51. Güvenli kullanıcı kaydı ve oturum açma.
52. Oyuncu profili ve avatar.
53. Klasik, rapid, blitz ve bullet için ayrı dereceler.
54. Derece geçmişi grafiği.
55. Oyun geçmişini hesaplar arasında eşitleme.
56. Arkadaş ekleme ve arkadaş listesi.
57. Oyuncu arama.
58. Profil üzerinden oyun geçmişi görüntüleme.
59. İzleyici modu.
60. Oyuncu engelleme ve raporlama.

## 7. Turnuva ve topluluk
61. Arena turnuvaları.
62. İsviçre sistemi turnuvaları.
63. Turnuva kayıt ve katılım ekranı.
64. Otomatik tur eşleştirmesi.
65. Canlı turnuva tablosu.
66. Kulüp oluşturma.
67. Kulüp üyelikleri ve davetler.
68. Kulüp turnuvaları.
69. Canlı oyun izleme.
70. İzleyici sohbeti için güvenlik ve moderasyon araçları.

## 8. Kullanıcı deneyimi ve erişilebilirlik
71. Birden fazla taş seti.
72. Daha fazla tahta teması.
73. Tahta ve taş boyutu ayarı.
74. Sürükle-bırak hassasiyet ayarı.
75. Yasal hamle vurgusunu açma/kapatma.
76. Son hamle, şah tehdidi ve hedef kare vurgusu ayarları.
77. Renk körlüğü dostu paletler.
78. Ekran okuyucu için daha kapsamlı kare/hamle açıklamaları.
79. Mobil dokunma ve yatay ekran iyileştirmeleri.
80. Uygulama içi bildirim tercihleri.

## 9. İstatistik ve kişisel gelişim
81. Renk bazında performans analizi.
82. Zaman kontrolüne göre performans analizi.
83. Açılışlara göre performans.
84. Oyun evrelerine göre hata analizi.
85. Ortalama hamle süresi.
86. Zaman sıkışması istatistikleri.
87. Taktik başarı oranı.
88. Rakip seviyesine göre performans.
89. Haftalık ve aylık gelişim raporları.
90. İstatistikleri CSV/PGN olarak dışa aktarma.

## 10. Platform, güvenlik ve kalite
91. Sunucu destekli bulut kayıtları.
92. Hesap ve veri dışa aktarma/silme akışı.
93. Çevrimiçi oyunlarda hile tespit sinyalleri.
94. API hız sınırlaması ve kötüye kullanım koruması.
95. Otomatik uçtan uca oyun akışı testleri.
96. Satranç kuralları için kapsamlı birim testleri.
97. Motor doğruluk ve performans test pozisyonları.
98. Hata raporlama ve tanılama ekranı.
99. Çevrimdışı çalışma ve güvenilir önbellekleme.
100. Sürüm notları, değişiklik günlüğü ve özellik bayrakları.

## Uygulama sırası önerisi

- **Öncelik A:** Stockfish, hamle gezinme, değerlendirme grafiği, oyun inceleme raporu.
- **Öncelik B:** Açılış veritabanı, bulmaca havuzu ve kişisel antrenman.
- **Öncelik C:** Kimlik doğrulama, gerçek zamanlı çevrimiçi maç ve dereceli eşleştirme.
- **Öncelik D:** Kulüpler, turnuvalar, izleyici ve topluluk araçları.

Çevrimiçi oyun, profil, derecelendirme ve turnuva özellikleri yalnızca tarayıcı tarafında güvenilir biçimde tamamlanamaz; güvenli bir sunucu ve gerçek zamanlı altyapı gerektirir.
