export type AppPage = 'home' | 'play' | 'online' | 'variants' | 'adventure' | 'rift' | 'rivals' | 'academy' | 'openings' | 'coach' | 'analysis' | 'records' | 'awards' | 'friends' | 'clubs' | 'settings' | 'profile' | 'statistics' | 'messages' | 'support' | 'explorer' | 'leaderboard' | 'tv' | 'vision' | 'training' | 'game-review' | 'tournaments' | 'accounts';

type PageItem = { id: AppPage; label: string; icon: string };
const PAGE_GROUPS: { label: string; items: PageItem[] }[] = [
  { label: 'OYNA', items: [
    { id: 'home', label: 'Ana sayfa', icon: '⌂' },
    { id: 'play', label: 'Oyna & botlar', icon: '♟' },
    { id: 'online', label: 'Çevrim içi', icon: '↔' },
    { id: 'tournaments', label: 'Turnuvalar', icon: '🏆' },
    { id: 'variants', label: 'Varyantlar', icon: '♜' },
    { id: 'adventure', label: 'Macera Kulesi', icon: '🏰' },
    { id: 'rift', label: 'Zaman Yarıkları', icon: '✧' },
    { id: 'rivals', label: 'Rakipler Ligi', icon: '🏆' },
  ]},
  { label: 'ÖĞREN', items: [
    { id: 'training', label: 'Antrenman', icon: '✦' },
    { id: 'academy', label: 'Akademi', icon: '▤' },
    { id: 'openings', label: 'Açılışlar', icon: '♘' },
    { id: 'coach', label: 'Veyra Coach', icon: '✧' },
  ]},
  { label: 'ANALİZ', items: [
    { id: 'game-review', label: 'Oyun inceleme', icon: '⌁' },
    { id: 'analysis', label: 'Analiz masası', icon: '⌕' },
    { id: 'explorer', label: 'Gezgin', icon: '⌖' },
    { id: 'records', label: 'Oyun arşivi', icon: '◷' },
  ]},
  { label: 'TOPLULUK', items: [
    { id: 'friends', label: 'Arkadaşlar', icon: '♧' },
    { id: 'clubs', label: 'Kulüpler', icon: '♜' },
    { id: 'messages', label: 'Mesajlar', icon: '✉' },
    { id: 'leaderboard', label: 'Liderlik', icon: '♜' },
    { id: 'tv', label: 'Veyra TV', icon: '▶' },
  ]},
  { label: 'HESAP', items: [
    { id: 'profile', label: 'Oyuncu merkezi', icon: '◉' },
    { id: 'accounts', label: 'Hesap bağlantıları', icon: '⛓' },
    { id: 'statistics', label: 'İstatistikler', icon: '▥' },
    { id: 'awards', label: 'Ödüller', icon: '🏅' },
    { id: 'vision', label: 'Görüş', icon: '◎' },
    { id: 'support', label: 'Destek', icon: '?' },
    { id: 'settings', label: 'Ayarlar', icon: '⚙' },
  ]},
];

export default function PageTabs({ activePage, onNavigate }: { activePage: AppPage; onNavigate: (page: AppPage) => void }) {
  return <nav className="app-page-tabs" aria-label="VEYRA CHESS ana menüsü">
    <a className="app-page-tabs-brand" href="#/home" onClick={event => { event.preventDefault(); onNavigate('home'); }}><span>♞</span><b>VEYRA CHESS</b></a>
    <div className="app-page-tabs-list">
      {PAGE_GROUPS.map(group => <section className="app-page-tabs-group" key={group.label} aria-label={group.label}>
        <small className="app-page-tabs-group-label">{group.label}</small>
        <div className="app-page-tabs-group-items">
          {group.items.map(item => <button
            type="button"
            key={item.id}
            className={activePage === item.id ? 'app-page-tab active' : 'app-page-tab'}
            aria-current={activePage === item.id ? 'page' : undefined}
            onClick={() => onNavigate(item.id)}
          ><span aria-hidden="true">{item.icon}</span>{item.label}</button>)}
        </div>
      </section>)}
    </div>
    <div className="app-page-tabs-meta"><a href="./privacy.html">Gizlilik</a><a href="./terms.html">Koşullar</a></div>
  </nav>;
}
