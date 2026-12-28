import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';
import './clubs.css';

type Club = {
  id: string; name: string; description: string; join_mode: 'open' | 'approval';
  created_at: string; member_count: number;
  my_status: 'active' | 'pending' | 'declined' | null;
  my_role: 'owner' | 'admin' | 'member' | null;
};
type Member = { user_id: string; role: 'owner' | 'admin' | 'member'; status: 'active' | 'pending'; joined_at: string; is_me: boolean };
const errorText = (error: unknown) => error instanceof Error ? error.message : 'İşlem tamamlanamadı.';

export default function ClubsCenter({ onBack }: { onBack: () => void }) {
  const [session, setSession] = useState<Session | null>(null);
  const [clubs, setClubs] = useState<Club[]>([]);
  const [selected, setSelected] = useState<Club | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [joinMode, setJoinMode] = useState<'open' | 'approval'>('open');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const call = useCallback(async <T,>(fn: string, args: Record<string, unknown> = {}): Promise<T> => {
    const { data, error: rpcError } = await supabase.rpc(fn as never, args as never);
    if (rpcError) throw rpcError;
    return data as T;
  }, []);

  const refresh = useCallback(async () => {
    const data = await call<{ clubs?: Club[] }>('veyra_club_snapshot');
    const next = data.clubs ?? [];
    setClubs(next);
    if (selected) {
      const updated = next.find(club => club.id === selected.id) ?? null;
      setSelected(updated);
      if (!updated) setMembers([]);
    }
  }, [call, selected]);

  const loadMembers = useCallback(async (club: Club) => {
    setSelected(club); setError('');
    try {
      const data = await call<Member[]>('veyra_club_members', { p_club_id: club.id });
      setMembers(Array.isArray(data) ? data : []);
    } catch (e) { setMembers([]); setError(errorText(e)); }
  }, [call]);

  useEffect(() => {
    let alive = true;
    const initialize = async () => {
      const { data, error: sessionError } = await supabase.auth.getSession();
      if (!alive) return;
      if (sessionError) { setError(sessionError.message); setLoading(false); return; }
      let activeSession = data.session;
      if (!activeSession) {
        const { data: guest, error: guestError } = await supabase.auth.signInAnonymously();
        if (!alive) return;
        if (guestError) { setError('Kulüpleri açmak için geçici misafir oturumu başlatılamadı.'); setLoading(false); return; }
        activeSession = guest.session;
      }
      if (alive) { setSession(activeSession); setLoading(false); }
    };
    void initialize();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => { alive = false; subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (!session) return;
    let alive = true;
    const load = async () => {
      try { await refresh(); } catch (e) { if (alive) setError(errorText(e)); }
      finally { if (alive) setLoading(false); }
    };
    void load();
    const timer = window.setInterval(() => { void refresh().catch(e => { if (alive) setError(errorText(e)); }); }, 25000);
    return () => { alive = false; window.clearInterval(timer); };
  }, [session?.user.id, refresh]);

  const visibleClubs = useMemo(() => {
    const term = query.trim().toLocaleLowerCase('tr-TR');
    return clubs.filter(club => !term || club.name.toLocaleLowerCase('tr-TR').includes(term) || club.description.toLocaleLowerCase('tr-TR').includes(term));
  }, [clubs, query]);
  const myClubs = clubs.filter(club => club.my_status === 'active');
  const pending = clubs.filter(club => club.my_status === 'pending');

  async function run(action: () => Promise<void>, success: string) {
    setBusy(true); setError(''); setNotice('');
    try { await action(); setNotice(success); await refresh(); }
    catch (e) { setError(errorText(e)); }
    finally { setBusy(false); }
  }

  async function create(event: FormEvent) {
    event.preventDefault();
    const clubName = name.trim();
    if (clubName.length < 3) { setError('Kulüp adı en az 3 karakter olmalı.'); return; }
    await run(async () => {
      const result = await call<{ club_id: string }>('veyra_club_create', { p_name: clubName, p_description: description.trim(), p_join_mode: joinMode });
      setName(''); setDescription('');
      const snapshot = await call<{ clubs?: Club[] }>('veyra_club_snapshot');
      const created = (snapshot.clubs ?? []).find(club => club.id === result.club_id);
      setClubs(snapshot.clubs ?? []);
      if (created) await loadMembers(created);
    }, 'Kulübün oluşturuldu.');
  }

  async function join(club: Club) {
    await run(async () => {
      await call('veyra_club_join', { p_club_id: club.id });
      const snapshot = await call<{ clubs?: Club[] }>('veyra_club_snapshot');
      const updated = (snapshot.clubs ?? []).find(item => item.id === club.id);
      setClubs(snapshot.clubs ?? []);
      if (updated?.my_status === 'active') await loadMembers(updated);
    }, club.join_mode === 'open' ? 'Kulübe katıldın.' : 'Katılma isteğin kulüp yöneticilerine gönderildi.');
  }

  async function decide(member: Member, accept: boolean) {
    if (!selected) return;
    await run(async () => {
      await call('veyra_club_decide_member', { p_club_id: selected.id, p_user_id: member.user_id, p_accept: accept });
      const data = await call<Member[]>('veyra_club_members', { p_club_id: selected.id });
      setMembers(Array.isArray(data) ? data : []);
    }, accept ? 'Üyelik isteği kabul edildi.' : 'Üyelik isteği reddedildi.');
  }

  async function setAdmin(member: Member, makeAdmin: boolean) {
    if (!selected) return;
    await run(async () => {
      await call('veyra_club_set_admin', { p_club_id: selected.id, p_user_id: member.user_id, p_make_admin: makeAdmin });
      const data = await call<Member[]>('veyra_club_members', { p_club_id: selected.id });
      setMembers(Array.isArray(data) ? data : []);
    }, makeAdmin ? 'Üye yönetici yapıldı.' : 'Yönetici yetkisi kaldırıldı.');
  }

  async function closeClub(club: Club) {
    if (!window.confirm('Kulüp ve üyelikleri kalıcı olarak kapatılsın mı? Bu işlem geri alınamaz.')) return;
    await run(async () => {
      await call('veyra_club_close', { p_club_id: club.id });
      setSelected(null); setMembers([]);
    }, 'Kulüp kapatıldı.');
  }

  async function leave(club: Club) {
    if (!window.confirm('Bu kulüpten ayrılmak istediğine emin misin?')) return;
    await run(async () => {
      await call('veyra_club_leave', { p_club_id: club.id });
      if (selected?.id === club.id) { setSelected(null); setMembers([]); }
    }, 'Kulüpten ayrıldın.');
  }

  return <main className="clubs-shell">
    <header className="clubs-header">
      <div><p className="clubs-kicker">VEYRA CHESS · TOPLULUK</p><h1>Kulüpler</h1><p>Bir satranç topluluğu kur, aynı hedefteki oyuncularla buluş ve birlikte geliş.</p></div>
      <button type="button" onClick={onBack}>← Geri</button>
    </header>
    {error && <div className="clubs-alert error" role="alert">{error}</div>}
    {notice && <div className="clubs-alert" role="status">{notice}</div>}
    {loading ? <section className="clubs-panel">Kulüpler yükleniyor…</section> : !session ? <section className="clubs-panel"><h2>Oturum açılamadı</h2><p>Kulüpleri kullanmak için geçici bir misafir oturumu gerekiyor.</p></section> : <>
      <section className="clubs-overview">
        <article><span>♜</span><div><small>KATILDIĞIN KULÜPLER</small><b>{myClubs.length}</b></div></article>
        <article><span>⌛</span><div><small>BEKLEYEN İSTEKLERİN</small><b>{pending.length}</b></div></article>
        <article><span>♟</span><div><small>KEŞFEDİLEBİLİR KULÜP</small><b>{clubs.length}</b></div></article>
      </section>
      <section className="clubs-create-panel">
        <div><small>YENİ TOPLULUK</small><h2>Kendi kulübünü oluştur</h2><p>Bir isim ve kısa açıklama belirle. Katılımı otomatik veya yönetici onaylı yapabilirsin.</p></div>
        <form onSubmit={create}>
          <label>Kulüp adı<input value={name} onChange={e => setName(e.target.value)} minLength={3} maxLength={32} placeholder="Örn. Eskişehir Satranç Kulübü" required /></label>
          <label>Açıklama<textarea value={description} onChange={e => setDescription(e.target.value)} maxLength={240} rows={3} placeholder="Kulübün amacı, seviyesi ve etkinlikleri…" /></label>
          <label>Katılım yöntemi<select value={joinMode} onChange={e => setJoinMode(e.target.value as 'open' | 'approval')}><option value="open">Herkes katılabilir</option><option value="approval">Yönetici onayı gerekli</option></select></label>
          <button type="submit" disabled={busy || name.trim().length < 3}>{busy ? 'Oluşturuluyor…' : '＋ Kulüp oluştur'}</button>
        </form>
      </section>
      <section className="clubs-discover">
        <div className="clubs-section-heading"><div><small>TOPLULUK AĞI</small><h2>Kulüpleri keşfet</h2></div><input aria-label="Kulüp ara" value={query} onChange={e => setQuery(e.target.value)} placeholder="Kulüp adı veya açıklama ara…" /></div>
        <div className="clubs-grid">
          {visibleClubs.length ? visibleClubs.map(club => <article className="club-card" key={club.id}>
            <div className="club-card-top"><span>♜</span><small>{club.join_mode === 'open' ? 'AÇIK KATILIM' : 'ONAYLI KATILIM'}</small></div>
            <h3>{club.name}</h3><p>{club.description || 'Bu kulüp henüz açıklama eklemedi.'}</p>
            <div className="club-card-meta"><b>{club.member_count} üye</b><span>{club.my_role ? club.my_role === 'owner' ? 'Kurucusun' : 'Üyesin' : club.my_status === 'pending' ? 'İstek bekliyor' : 'Topluluğa açık'}</span></div>
            <div className="club-card-actions">
              <button className="quiet" type="button" onClick={() => void loadMembers(club)} disabled={club.my_status !== 'active'}>Kulübü aç</button>
              {club.my_status === 'active' ? <button type="button" onClick={() => void leave(club)} disabled={busy || club.my_role === 'owner'}>{club.my_role === 'owner' ? 'Kurucu' : 'Ayrıl'}</button>
                : club.my_status === 'pending' ? <button type="button" disabled>Onay bekliyor</button>
                : <button type="button" onClick={() => void join(club)} disabled={busy}>{club.join_mode === 'open' ? 'Katıl' : 'İstek gönder'}</button>}
            </div>
          </article>) : <p className="clubs-empty">Aramana uygun kulüp bulunamadı.</p>}
        </div>
      </section>
      {selected && selected.my_status === 'active' && <section className="clubs-panel clubs-members">
        <div className="clubs-section-heading"><div><small>KULÜP MERKEZİ</small><h2>{selected.name}</h2><p>{selected.description || 'Kulüp açıklaması yok.'}</p></div>{selected.my_role === 'owner' && <button type="button" onClick={() => void closeClub(selected)} disabled={busy}>Kulübü kapat</button>}<button className="quiet" onClick={() => { setSelected(null); setMembers([]); }}>Kapat</button></div>
        <div className="clubs-member-list">
          {members.map(member => <div className="clubs-member-row" key={member.user_id}>
            <span className="clubs-member-avatar">{member.role === 'owner' ? '♛' : member.role === 'admin' ? '♜' : '♟'}</span>
            <div><b>{member.is_me ? 'Sen' : 'Veyra oyuncusu'}</b><small>{member.role === 'owner' ? 'Kulüp kurucusu' : member.role === 'admin' ? 'Yönetici' : member.status === 'pending' ? 'Katılım isteği' : 'Üye'} · {new Date(member.joined_at).toLocaleDateString('tr-TR')}</small></div>
            {member.status === 'pending' && (selected.my_role === 'owner' || selected.my_role === 'admin') && <><button onClick={() => void decide(member, true)} disabled={busy}>Kabul et</button><button className="quiet" onClick={() => void decide(member, false)} disabled={busy}>Reddet</button></>}
            {member.status === 'active' && selected.my_role === 'owner' && !member.is_me && <button className="quiet" onClick={() => void setAdmin(member, member.role !== 'admin')} disabled={busy}>{member.role === 'admin' ? 'Yönetici yetkisini kaldır' : 'Yönetici yap'}</button>}
          </div>)}
          {!members.length && <p className="clubs-empty">Henüz üye kaydı yok.</p>}
        </div>
      </section>}
      <p className="clubs-footnote">Kulüp üyeliği mevcut Veyra oturumuna bağlıdır. Misafir oturumunda tarayıcı verilerini temizlemek erişimi kaybettirebilir; hesabını kalıcı bir giriş yöntemiyle bağlamak üyeliğini korumana yardımcı olur.</p>
    </>}
  </main>;
}
