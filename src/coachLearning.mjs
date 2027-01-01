const CATEGORY_PLANS = {
  'missed-check': {
    title: 'Şah çekişlerini sistematik tara',
    description: 'Kritik konumlarda önce bütün yasal şah çekişlerini sırala; her birinin ardından rakibin kaçışlarını ve zorlayıcı savunmalarını hesapla.',
    task: 'Şah çekişi, mat tehdidi ve kaçış kareleri üzerine 10 dakika çalış.',
  },
  'missed-capture': {
    title: 'Alış-veriş hesabını derinleştir',
    description: 'Bir taşı almadan önce rakibin en güçlü karşı alışını, ara hamlelerini ve alışveriş sonunda kalan materyali hesapla.',
    task: 'Her aday alıştan sonra rakibin en güçlü karşı alışını ve en az iki yarım hamlelik zorlayıcı devamı hesapla.',
  },
  'missed-castle': {
    title: 'Şah güvenliği ve rok kararlarını incele',
    description: 'Rok hakkını tek başına otomatik bir hedef sayma; merkez açıklığı, gelişim, şahın güvenliği ve rakibin tehditleriyle birlikte değerlendir.',
    task: 'Rok, merkezde kalma ve şah güvenliği arasındaki dengeyi 3 konumda karşılaştır.',
  },
  'missed-promotion': {
    title: 'Geçer piyon ve terfi hesapla',
    description: 'Piyon yarışlarında kare kuralını, şah desteğini, tempo hamlelerini ve terfi sonrası taktikleri birlikte kontrol et.',
    task: 'Geçer piyon, tempo ve terfi taktikleri üzerine 5 örnek çöz.',
  },
  positional: {
    title: 'Konumsal aday hamle üretimini geliştir',
    description: 'En kötü taşını iyileştirme, zayıf kare, piyon yapısı ve rakibin planı üzerinden en az üç aday hamle oluştur.',
    task: 'Bir konumda üç aday hamle yaz ve her birinin stratejik amacını açıkla.',
  },
};
const GENERAL_TASKS = [
  ['Isınma · 5 dakika', 'Taktiklerde şah çekişi, taş alışları ve doğrudan tehditleri sırayla tara.'],
  ['Ana çalışma · 10 dakika', 'Son oyunlarından bir kritik konumu seç; üç aday hamle ve rakibin en güçlü cevabını hesapla.'],
  ['Kapanış · 5 dakika', 'Bugünkü tek öğrenme noktanı yaz ve bir sonraki çalışmada tekrar kontrol et.'],
];

export function buildAdaptiveStudyPlan(snapshot = {}) {
  const categories = Array.isArray(snapshot.categories) ? snapshot.categories : [];
  const total = Number.isFinite(snapshot.mistakes) ? Math.max(0, snapshot.mistakes) : 0;
  const top = [...categories].filter(item => Number.isFinite(item?.count) && item.count > 0)
    .sort((a, b) => b.count - a.count)[0];
  const supported = Boolean(top && total >= 3 && top.count >= 2 && top.count / total >= 0.4 && CATEGORY_PLANS[top.id]);
  if (!supported) {
    const hasEarlySignal = Boolean(top && top.count > 0);
    return {
      tasks: GENERAL_TASKS,
      sourceLabel: hasEarlySignal
        ? 'Genel plan · Kişisel veri henüz güçlü bir odak seçmek için yetersiz'
        : 'Genel plan · Kişisel hata verisi henüz oluşmadı',
      focusTitle: hasEarlySignal ? 'Erken sinyal: ' + top.label : 'Önce birkaç oyunu Game Review ile analiz et',
      focusDescription: hasEarlySignal
        ? 'Bu tema ' + top.count + ' kayıtta göründü. Şimdilik kesin bir kişisel eğilim saymıyoruz; daha fazla analizle doğrulayacağız.'
        : 'Game Review analizlerinden kaydedilen hamle kayıpları geldikçe çalışma planı kişisel verilere göre güncellenecek.',
      focusCategory: null,
      sampleCount: total,
    };
  }
  const plan = CATEGORY_PLANS[top.id];
  return {
    tasks: [
      ['Isınma · 5 dakika', 'Kısa bir taktik setiyle hesaplama disiplinini etkinleştir.'],
      ['Kişisel odak · 10 dakika', plan.task],
      ['Kapanış · 5 dakika', 'Bugünkü örnekte aday hamlelerini ve rakibin en güçlü cevabını not et.'],
    ],
    sourceLabel: 'Kişisel plan · ' + top.count + '/' + total + ' kayıtlı hata sinyali bu temada',
    focusTitle: plan.title,
    focusDescription: plan.description + ' Bu, kayıtlı motor bulgularından türetilmiş bir çalışma önerisidir; tek başına oyun tarzının veya hatanın nedeninin teşhisi değildir.',
    focusCategory: top.id,
    sampleCount: total,
  };
}

export function formatMistakeLearningReport(snapshot = {}) {
  const plan = buildAdaptiveStudyPlan(snapshot);
  const categories = Array.isArray(snapshot.categories) ? snapshot.categories.filter(item => Number.isFinite(item?.count) && item.count > 0) : [];
  if (!snapshot.mistakes) return plan.focusTitle + '. ' + plan.focusDescription;
  const lines = [
    'Kişisel hata hafızası:',
    '• İncelenen oyun: ' + (snapshot.games ?? 0) + '.',
    '• Kaydedilen 60 cp üzeri hamle kaybı: ' + snapshot.mistakes + '.',
    '• Ortalama kayıp: ' + snapshot.averageLoss + ' cp.',
    '• Öne çıkan tema: ' + plan.focusTitle + '.',
    '• Çalışma önerisi: ' + plan.focusDescription,
  ];
  if (categories.length) lines.push('• Kategoriler: ' + categories.map(item => item.label + ' (' + item.count + ')').join('; ') + '.');
  lines.push('Sınır: Kategoriler motorun önerdiği en iyi hamlenin biçimine dayanır; oyuncunun niyetini veya hatanın psikolojik nedenini göstermez. Küçük örneklemde bu sonuçları kesin eğilim olarak yorumlama.');
  return lines.join('\n');
}
