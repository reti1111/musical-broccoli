export type AppPage = 'home' | 'play' | 'online' | 'variants' | 'academy' | 'openings' | 'coach' | 'analysis' | 'records' | 'awards' | 'friends' | 'accounts' | 'settings';

const PAGE_ITEMS: { id: AppPage; label: string; icon: string }[] = [
  { id: 'home', label: 'Ana sayfa', icon: '⌂' },
  { id: 'play', label: 'Oyna', icon: '♟' },
  { id: 'online', label: 'Çevrim içi', icon: '↔' },
  { id: 'variants', label: 'Varyantlar', icon: '♜' },
  { id: 'academy', label: 'Akademi', icon: '▤' },
  { id: 'openings', label: 'Açılışlar', icon: '♘' },
  { id: 'coach', label: 'Çalışma rehberi', icon: '✦' },
  { id: 'analysis', label: 'Analiz masası', icon: '⌕' },
  { id: 'records', label: 'Oyun arşivi', icon: '◷' },
  { id: 'awards', label: 'Ödüller', icon: '🏆' },
  { id: 'friends', label: 'Arkadaşlar', icon: '♧' },
  { id: 'accounts', label: 'Hesaplar', icon: '◎' },
  { id: 'settings', label: 'Ayarlar', icon: '⚙' },
];

export default function PageTabs({ activePage, onNavigate }: { activePage: AppPage; onNavigate: (page: AppPage) => void }) {
  return <nav className="app-page-tabs" aria-label="VEYRA CHESS sayfaları">
    <div className="app-page-tabs-brand"><span>♞</span><b>VEYRA</b></div>
    <div className="app-page-tabs-list">
      {PAGE_ITEMS.map(item => <button
        type="button"
        key={item.id}
        className={activePage === item.id ? 'app-page-tab active' : 'app-page-tab'}
        aria-current={activePage === item.id ? 'page' : undefined}
        onClick={() => onNavigate(item.id)}
      ><span aria-hidden="true">{item.icon}</span>{item.label}</button>)}
    </div>
    <div className="app-page-tabs-meta"><a href="./privacy.html">Gizlilik</a><a href="./terms.html">Koşullar</a></div>
  </nav>;
}
