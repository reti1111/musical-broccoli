import { useEffect, useMemo, useRef, useState } from 'react';
import PlatformBridge from './PlatformBridge';
import { supabase } from './supabase';

type LichessAccount = { id: string; username: string; title?: string; perfs?: Record<string, { rating?: number; games?: number }> };
type ChessComProfile = { username: string; name?: string; title?: string; avatar?: string; url?: string; followers?: number };
type ChessComStats = Record<string, { last?: { rating?: number } }>;
type SavedLinks = {
  lichess?: { username: string; title?: string; linkedAt: string };
  chesscom?: { username: string; name?: string; originalName?: string; title?: string; verified: boolean; verifiedAt?: string; linkedAt: string };
  primary?: 'lichess' | 'chesscom';
};

const LINKS_KEY = 'checkmate-arena-linked-accounts-v1';
const TOKEN_KEY = 'checkmate-arena-lichess-session-token-v1';
const STATE_KEY = 'checkmate-arena-lichess-oauth-state-v1';
const VERIFIER_KEY = 'checkmate-arena-lichess-pkce-verifier-v1';
const CHALLENGE_KEY = 'checkmate-arena-chesscom-verification-v1';
const LICHESS = 'https://lichess.org';
const CLIENT_ID = 'checkmate-arena-reti1111';

function readLinks(): SavedLinks {
  try { return JSON.parse(localStorage.getItem(LINKS_KEY) || '{}') as SavedLinks; }
  catch { return {}; }
}
function readPendingChallenge(): string {
  try {
    const saved = readLinks();
    const pending = JSON.parse(localStorage.getItem(CHALLENGE_KEY) || 'null') as { username?: string; code?: string; createdAt?: number } | null;
    if (!pending?.code || !pending.username || !saved.chesscom?.username) return '';
    if (pending.username.toLowerCase() !== saved.chesscom.username.toLowerCase()) return '';
    if (!pending.createdAt || Date.now() - pending.createdAt > 24 * 60 * 60 * 1000) return '';
    return pending.code;
  } catch { return ''; }
}
function writeLinks(value: SavedLinks) {
  try { localStorage.setItem(LINKS_KEY, JSON.stringify(value)); } catch { /* storage may be disabled */ }
}
function updateLinks(update: (current: SavedLinks) => SavedLinks) {
  const next = update(readLinks());
  writeLinks(next);
  return next;
}
function randomToken(size = 32) {
  const bytes = crypto.getRandomValues(new Uint8Array(size));
  let binary = '';
  bytes.forEach(byte => { binary += String.fromCharCode(byte); });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}
async function digestToken(value: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  let binary = '';
  new Uint8Array(digest).forEach(byte => { binary += String.fromCharCode(byte); });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}
function clearOAuthCallback() {
  window.history.replaceState({}, document.title, window.location.pathname + '#/accounts');
}
function profileUrl(username: string) {
  return 'https://www.chess.com/member/' + encodeURIComponent(username);
}
async function chessComJson<T>(url: string): Promise<T> {
  try {
    const response = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error(response.status === 404 ? 'Bu kullanıcı adıyla herkese açık profil bulunamadı.' : 'Chess.com API yanıtı: ' + response.status);
    return await response.json() as T;
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    // PubAPI JSONP fallback for browsers that block cross-origin JSON requests.
    return await new Promise<T>((resolve, reject) => {
      const callback = '__checkmateChessCom_' + randomToken(8).replace(/[-_]/g, '');
      const target = new URL(url);
      target.searchParams.set('callback', callback);
      const script = document.createElement('script');
      const globals = window as unknown as Record<string, ((payload: T) => void) | undefined>;
      const timer = window.setTimeout(() => finish(new Error('Chess.com profil isteği zaman aşımına uğradı.')), 12000);
      const finish = (failure?: Error, payload?: T) => {
        window.clearTimeout(timer);
        delete globals[callback];
        script.remove();
        if (failure) reject(failure);
        else resolve(payload as T);
      };
      globals[callback] = payload => finish(undefined, payload);
      script.onerror = () => finish(new Error('Chess.com profili şu anda okunamadı. Biraz sonra tekrar dene.'));
      script.src = target.toString();
      document.head.appendChild(script);
    });
  }
}
function chessRating(stats: ChessComStats | null, key: string) {
  const rating = stats?.[key]?.last?.rating;
  return typeof rating === 'number' ? rating.toLocaleString('tr-TR') : '—';
}

export default function AccountsCenter({ onBack, onImportGames }: { onBack: () => void; onImportGames: (games: Array<{id:string;pgn:string;result:string;date:string;provider:'lichess'|'chesscom';outcome?:'win'|'loss'|'draw';userColor?:'w'|'b'}>) => {added:number;duplicates:number} }) {
  const [links, setLinks] = useState<SavedLinks>(() => readLinks());
  const [lichessAccount, setLichessAccount] = useState<LichessAccount | null>(null);
  const [chessUsername, setChessUsername] = useState(() => readLinks().chesscom?.username ?? '');
  const [chessProfile, setChessProfile] = useState<ChessComProfile | null>(null);
  const [chessStats, setChessStats] = useState<ChessComStats | null>(null);
  const [challenge, setChallenge] = useState(() => readPendingChallenge());
  const [serverVerifiedProviders, setServerVerifiedProviders] = useState<string[]>([]);
  const [busy, setBusy] = useState<'lichess' | 'chesscom' | 'verify' | ''>('');
  const [notice, setNotice] = useState('Hesaplarını güvenli şekilde bağla veya yalnızca herkese açık profillerini ekle.');
  const [error, setError] = useState('');
  const callbackHandled = useRef(false);
  const perfs = useMemo(() => lichessAccount?.perfs ?? {}, [lichessAccount]);

  const saveLichess = (account: LichessAccount) => {
    setLichessAccount(account);
    setLinks(updateLinks(current => ({
      ...current,
      lichess: { username: account.username, title: account.title, linkedAt: current.lichess?.linkedAt ?? new Date().toISOString() },
      primary: current.primary === 'chesscom' && current.chesscom?.verified ? 'chesscom' : 'lichess',
    })));
  };

  useEffect(() => {
    if (callbackHandled.current) return;
    callbackHandled.current = true;
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    const returnedState = params.get('state');
    const oauthError = params.get('error');

    const initialize = async () => {
      if (oauthError) {
        setError('Lichess yetkilendirmesi tamamlanmadı: ' + oauthError);
        clearOAuthCallback();
        return;
      }
      if (code) {
        const expectedState = sessionStorage.getItem(STATE_KEY);
        const verifier = sessionStorage.getItem(VERIFIER_KEY);
        sessionStorage.removeItem(STATE_KEY);
        sessionStorage.removeItem(VERIFIER_KEY);
        if (!expectedState || returnedState !== expectedState || !verifier) {
          setError('Güvenlik kontrolü başarısız oldu. Lichess bağlantısını yeniden başlat.');
          clearOAuthCallback();
          return;
        }
        setBusy('lichess');
        try {
          const redirectUri = window.location.origin + window.location.pathname;
          const body = new URLSearchParams({
            grant_type: 'authorization_code',
            code,
            redirect_uri: redirectUri,
            client_id: CLIENT_ID,
            code_verifier: verifier,
          });
          const tokenResponse = await fetch(LICHESS + '/api/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
            body,
          });
          if (!tokenResponse.ok) throw new Error('Lichess token yanıtı: ' + tokenResponse.status);
          const tokenData = await tokenResponse.json() as { access_token?: string };
          if (!tokenData.access_token) throw new Error('Lichess erişim anahtarı döndürmedi.');
          const accountResponse = await fetch(LICHESS + '/api/account', {
            headers: { Authorization: 'Bearer ' + tokenData.access_token, Accept: 'application/json' },
          });
          if (!accountResponse.ok) throw new Error('Lichess hesabı doğrulanamadı.');
          const account = await accountResponse.json() as LichessAccount;
          if (!account.username || !account.id) throw new Error('Lichess hesabından geçerli kimlik bilgisi alınamadı.');
          const { data: veyraSessionData } = await supabase.auth.getSession();
          if (veyraSessionData.session) {
            const { data: verified, error: verifyError } = await supabase.functions.invoke('veyra-game-api', { body: { action: 'verify_platform', provider: 'lichess', access_token: tokenData.access_token } });
            if (verifyError) throw verifyError;
            if (!verified?.verified) throw new Error('Lichess bağlantısı Veyra hesabına kaydedilemedi.');
          }
          sessionStorage.setItem(TOKEN_KEY, tokenData.access_token);
          saveLichess(account);
          setNotice('Lichess hesabı @' + account.username + ' OAuth ile doğrulandı.');
          clearOAuthCallback();
        } catch (cause) {
          setError(cause instanceof Error ? cause.message : 'Lichess bağlantısı tamamlanamadı.');
          clearOAuthCallback();
        } finally {
          setBusy('');
        }
        return;
      }

      const token = sessionStorage.getItem(TOKEN_KEY);
      if (token) {
        try {
          const response = await fetch(LICHESS + '/api/account', {
            headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
          });
          if (response.ok) saveLichess(await response.json() as LichessAccount);
          else sessionStorage.removeItem(TOKEN_KEY);
        } catch {
          setNotice('Lichess oturumu şu anda kontrol edilemiyor. Bağlantını yenileyebilirsin.');
        }
      }
    };
    void initialize();
  }, []);

  useEffect(() => {
    const saved = readLinks();
    if (saved.chesscom) {
      setChessUsername(saved.chesscom.username);
      void loadChessProfile(saved.chesscom.username, false);
    }
    void supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session) return;
      const { data: status } = await supabase.functions.invoke('veyra-game-api', { body: { action: 'get_linked_status' } });
      setServerVerifiedProviders((status?.accounts ?? []).map((item: { provider: string }) => item.provider));
    });
  }, []);

  async function connectLichess() {
    setError('');
    setBusy('lichess');
    try {
      if (!window.isSecureContext || !crypto.subtle) throw new Error('Güvenli bağlantı (HTTPS) gerekli. Siteyi HTTPS üzerinden aç.');
      const state = randomToken(24);
      const verifier = randomToken(48);
      const challengeValue = await digestToken(verifier);
      sessionStorage.setItem(STATE_KEY, state);
      sessionStorage.setItem(VERIFIER_KEY, verifier);
      const redirectUri = window.location.origin + window.location.pathname;
      const authorize = new URL(LICHESS + '/oauth');
      authorize.searchParams.set('response_type', 'code');
      authorize.searchParams.set('client_id', CLIENT_ID);
      authorize.searchParams.set('redirect_uri', redirectUri);
      authorize.searchParams.set('code_challenge_method', 'S256');
      authorize.searchParams.set('code_challenge', challengeValue);
      authorize.searchParams.set('state', state);
      window.location.assign(authorize.toString());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Lichess bağlantısı başlatılamadı.');
      setBusy('');
    }
  }

  function choosePrimary(provider: 'lichess' | 'chesscom') {
    const updated = updateLinks(current => ({ ...current, primary: provider }));
    setLinks(updated);
    setNotice((provider === 'lichess' ? 'Lichess' : 'Chess.com') + ' VEYRA ana hesabın olarak ayarlandı.');
  }

  function createChessChallenge() {
    if (!chessProfile) return;
    const code = 'CA-' + randomToken(7).replace(/[-_]/g, '').toUpperCase().slice(0, 8);
    setChallenge(code);
    try {
      localStorage.setItem(CHALLENGE_KEY, JSON.stringify({ username: chessProfile.username.toLowerCase(), code, createdAt: Date.now() }));
    } catch { setError('Doğrulama kodu bu cihazda saklanamadı. Tarayıcı depolama iznini kontrol et.'); }
  }

  async function syncLichessForVeyra() {
    const token = sessionStorage.getItem(TOKEN_KEY);
    if (!token) { setError('Lichess oturum anahtarı bulunamadı. Hesabı yeniden bağla.'); return; }
    setBusy('lichess'); setError('');
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) throw new Error('Önce Çevrim içi bölümünde Veyra hesabına giriş yap.');
      const { data, error: verifyError } = await supabase.functions.invoke('veyra-game-api', { body: { action: 'verify_platform', provider: 'lichess', access_token: token } });
      if (verifyError) throw verifyError;
      if (!data?.verified) throw new Error('Lichess hesabı Veyra sunucusunda doğrulanamadı.');
      setServerVerifiedProviders(current => current.includes('lichess') ? current : [...current, 'lichess']);
      setNotice('Lichess hesabın Veyra çevrim içi özellikleri için sunucuda doğrulandı.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Lichess Veyra doğrulaması tamamlanamadı.');
    } finally { setBusy(''); }
  }

  async function disconnectLichess() {
    const { data: sessionData } = await supabase.auth.getSession();
    if (sessionData.session) { const { error: unlinkError } = await supabase.functions.invoke('veyra-game-api', { body: { action: 'unlink_platform', provider: 'lichess' } }); if (unlinkError) setError('Veyra bağlantısı kaldırılamadı: ' + unlinkError.message); }
    const token = sessionStorage.getItem(TOKEN_KEY);
    if (token) {
      try { await fetch(LICHESS + '/api/token', { method: 'DELETE', headers: { Authorization: 'Bearer ' + token } }); }
      catch { /* local disconnect still removes this browser session */ }
    }
    sessionStorage.removeItem(TOKEN_KEY);
    setServerVerifiedProviders(current => current.filter(provider => provider !== 'lichess'));
    setLichessAccount(null);
    setLinks(updateLinks(current => {
      const next = { ...current };
      delete next.lichess;
      if (next.primary === 'lichess') {
        if (next.chesscom?.verified) next.primary = 'chesscom';
        else delete next.primary;
      }
      return next;
    }));
    setNotice('Lichess hesabının bu tarayıcıdaki bağlantısı kaldırıldı.');
  }

  async function loadChessProfile(rawUsername: string, createChallenge = true) {
    const username = rawUsername.trim().replace(/^@/, '');
    if (!/^[a-zA-Z0-9_-]{1,25}$/.test(username)) {
      setError('Chess.com kullanıcı adı 1–25 karakter olmalı; harf, rakam, alt çizgi veya tire kullan.');
      return;
    }
    setBusy('chesscom');
    setError('');
    try {
      const profile = await chessComJson<ChessComProfile>('https://api.chess.com/pub/player/' + encodeURIComponent(username.toLowerCase()));
      if (!profile.username) throw new Error('Chess.com geçerli bir profil döndürmedi.');
      let stats: ChessComStats | null = null;
      try {
        stats = await chessComJson<ChessComStats>('https://api.chess.com/pub/player/' + encodeURIComponent(profile.username.toLowerCase()) + '/stats');
      } catch { /* public profile still useful when ratings are unavailable */ }
      setChessProfile(profile);
      setChessStats(stats);
      const previous = readLinks().chesscom;
      const sameProfile = previous?.username.toLowerCase() === profile.username.toLowerCase();
      const linkedAt = sameProfile ? previous?.linkedAt ?? new Date().toISOString() : new Date().toISOString();
      const record = {
        username: profile.username,
        name: profile.name,
        originalName: sameProfile ? previous?.originalName ?? profile.name : profile.name,
        title: profile.title,
        verified: sameProfile ? previous?.verified ?? false : false,
        ...(sameProfile && previous?.verifiedAt ? { verifiedAt: previous.verifiedAt } : {}),
        linkedAt,
      };
      setLinks(updateLinks(current => ({ ...current, chesscom: record })));
      setChessUsername(profile.username);
      if (!sameProfile) {
        setChallenge('');
        localStorage.removeItem(CHALLENGE_KEY);
      }
      if (createChallenge && !record.verified) {
        const code = 'CA-' + randomToken(7).replace(/[-_]/g, '').toUpperCase().slice(0, 8);
        setChallenge(code);
        try { localStorage.setItem(CHALLENGE_KEY, JSON.stringify({ username: profile.username.toLowerCase(), code, createdAt: Date.now() })); } catch { /* Verification can still be completed in this visit. */ }
        setNotice('Herkese açık profil bulundu. Sahiplik doğrulaması henüz yapılmadı.');
      } else {
        setNotice(record.verified ? 'Chess.com profili @' + profile.username + ' daha önce doğrulanmış.' : 'Chess.com profili @' + profile.username + ' herkese açık profil olarak eklendi.');
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Chess.com profili okunamadı.');
    } finally {
      setBusy('');
    }
  }

  async function verifyChessCom() {
    if (!challenge || !chessProfile) return;
    setBusy('verify');
    setError('');
    try {
      const latest = await chessComJson<ChessComProfile>('https://api.chess.com/pub/player/' + encodeURIComponent(chessProfile.username.toLowerCase()));
      if ((latest.name ?? '').trim() !== challenge) {
        throw new Error('Doğrulama kodu profilin herkese açık Name alanında bulunamadı. PubAPI önbelleği nedeniyle değişiklik 12 saate kadar gecikebilir; sonra tekrar dene.');
      }
      const { data: veyraSessionData } = await supabase.auth.getSession();
      if (!veyraSessionData.session) throw new Error('Bu Chess.com doğrulamasını Veyra hesabına bağlamak için önce Çevrim içi bölümünde Veyra hesabına giriş yap. Sonra kodu yeniden kontrol et.');
      const { data: serverVerification, error: serverVerifyError } = await supabase.functions.invoke('veyra-game-api', { body: { action: 'verify_platform', provider: 'chesscom', username: latest.username, challenge } });
      if (serverVerifyError) throw serverVerifyError;
      if (!serverVerification?.verified) throw new Error('Chess.com sahipliği Veyra hesabına kaydedilemedi.');
      const verifiedAt = new Date().toISOString();
      setLinks(updateLinks(current => ({
        ...current,
        chesscom: { username: latest.username, name: latest.name, originalName: current.chesscom?.originalName, title: latest.title, verified: true, verifiedAt, linkedAt: current.chesscom?.linkedAt ?? verifiedAt },
        primary: current.primary ?? (current.lichess ? 'lichess' : 'chesscom'),
      })));
      setChessProfile(latest);
      setServerVerifiedProviders(current => current.includes('chesscom') ? current : [...current, 'chesscom']);
      setChallenge('');
      localStorage.removeItem(CHALLENGE_KEY);
      setNotice('Chess.com hesap sahipliği doğrulandı. Şimdi Chess.com profilindeki görünen adını eski hâline geri alabilirsin.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Chess.com doğrulaması tamamlanamadı.');
    } finally {
      setBusy('');
    }
  }

  async function disconnectChessCom() {
    const { data: sessionData } = await supabase.auth.getSession();
    if (sessionData.session) { const { error: unlinkError } = await supabase.functions.invoke('veyra-game-api', { body: { action: 'unlink_platform', provider: 'chesscom' } }); if (unlinkError) setError('Veyra bağlantısı kaldırılamadı: ' + unlinkError.message); }
    setServerVerifiedProviders(current => current.filter(provider => provider !== 'chesscom'));
    setChessProfile(null);
    setChessStats(null);
    setChallenge('');
    localStorage.removeItem(CHALLENGE_KEY);
    setLinks(updateLinks(current => {
      const next = { ...current };
      delete next.chesscom;
      if (next.primary === 'chesscom') {
        if (next.lichess) next.primary = 'lichess';
        else delete next.primary;
      }
      return next;
    }));
    setNotice('Chess.com profil bağlantısı kaldırıldı.');
  }

  const lichessRating = (key: string) => typeof perfs[key]?.rating === 'number' ? Math.round(perfs[key].rating!).toLocaleString('tr-TR') : '—';
  const chessVerified = Boolean(links.chesscom?.verified);
  const primaryProvider = links.primary === 'chesscom' && chessVerified ? 'chesscom' : links.primary === 'lichess' && links.lichess ? 'lichess' : links.lichess ? 'lichess' : chessVerified ? 'chesscom' : null;
  const primaryUsername = primaryProvider === 'lichess' ? links.lichess?.username : primaryProvider === 'chesscom' ? links.chesscom?.username : null;
  const syncAccounts = useMemo(() => [
    ...(links.lichess?.username ? [{ provider: 'lichess' as const, username: links.lichess.username }] : []),
    ...(chessVerified && links.chesscom?.username ? [{ provider: 'chesscom' as const, username: links.chesscom.username }] : []),
  ], [links.lichess?.username, links.chesscom?.username, chessVerified]);

  return <main className="app-shell accounts-shell">
    <header className="study-topbar">
      <button className="study-back" onClick={onBack}>← Ana sayfa</button>
      <a className="brand" href="#/accounts" onClick={event => event.preventDefault()}><span className="brand-mark">♞</span><span>VEYRA<span className="brand-accent"> ACCOUNTS</span></span></a>
      <span className="study-version">HESAP MERKEZİ</span>
    </header>
    <section className="study-hero accounts-hero">
      <div><p className="eyebrow">DIŞ HESAP BAĞLANTILARI</p><h1>Hesaplarını <em>bağla.</em></h1><p>Lichess'i resmî yetkilendirmeyle bağla; Chess.com hesabının sahipliğini kısa ve adım adım bir profil kontrolüyle doğrula.</p></div>
      <div className="account-shield" aria-hidden="true">♙</div>
    </section>
    <div className="account-security-note"><b>Güvenlik çizgimiz</b><span>Hiçbir zaman Lichess veya Chess.com parolanı istemeyiz. Lichess erişim belirteci yalnızca bu sekmenin oturumunda tutulur. Chess.com bağlantısı herkese açık PubAPI verileriyle sınırlıdır.</span></div>

    <div className="account-provider-grid">
      <section className="account-provider-card lichess-card">
        <div className="account-provider-heading"><span className="provider-logo lichess-mark">♞</span><div><small>RESMÎ OAUTH</small><h2>Lichess</h2></div><span className={lichessAccount ? 'account-status connected' : 'account-status'}>{lichessAccount ? (serverVerifiedProviders.includes('lichess') ? 'VEYRA ONAYLI' : 'OAUTH DOĞRULANDI') : 'BAĞLI DEĞİL'}</span></div>
        {lichessAccount ? <>
          <div className="connected-profile"><div className="profile-avatar lichess-avatar">♞</div><div><b>@{lichessAccount.username}</b><small>{lichessAccount.title || 'Lichess oyuncusu'} · OAuth onayı tamamlandı</small></div></div>
          <div className="account-ratings"><div><small>BLITZ</small><b>{lichessRating('blitz')}</b></div><div><small>RAPID</small><b>{lichessRating('rapid')}</b></div><div><small>BULLET</small><b>{lichessRating('bullet')}</b></div><div><small>KLASİK</small><b>{lichessRating('classical')}</b></div></div>
          <div className="account-actions"><a href={'https://lichess.org/@/' + encodeURIComponent(lichessAccount.username)} target="_blank" rel="noreferrer">Profili aç ↗</a>{!serverVerifiedProviders.includes('lichess')&&<button className="account-quiet" onClick={() => void syncLichessForVeyra()} disabled={busy !== ''}>Veyra için doğrula</button>}<button className="account-danger" onClick={() => void disconnectLichess()}>Bağlantıyı kaldır</button></div>
        </> : <>
          <p className="account-description">Lichess'e yönlendirilirsin. İzin verdikten sonra kimliğin Lichess API üzerinden kontrol edilir; şifren bu uygulamaya gelmez.</p>
          <ul className="account-benefits"><li>Hesap adı ve oyuncu kimliği doğrulanır</li><li>Herkese açık performans puanları gösterilir</li><li>İzni Lichess tarafında iptal edebilirsin</li></ul>
          <button className="account-primary" onClick={() => void connectLichess()} disabled={busy !== ''}>{busy === 'lichess' ? 'Lichess açılıyor…' : 'Lichess hesabını bağla'}</button>
        </>}
      </section>

      <section className="account-provider-card chesscom-card">
        <div className="account-provider-heading"><span className="provider-logo chesscom-mark">♟</span><div><small>PUBLIC DATA API</small><h2>Chess.com</h2></div><span className={chessVerified ? 'account-status connected' : links.chesscom ? 'account-status pending' : 'account-status'}>{chessVerified ? 'SAHİPLİK DOĞRULANDI' : links.chesscom ? 'PROFİL EKLENDİ' : 'BAĞLI DEĞİL'}</span></div>
        {chessProfile ? <>
          <div className="connected-profile">{chessProfile.avatar ? <img className="profile-avatar" src={chessProfile.avatar} alt="" /> : <div className="profile-avatar chess-avatar">♟</div>}<div><b>@{chessProfile.username}</b><small>{chessProfile.title || chessProfile.name || 'Chess.com oyuncusu'} · {chessVerified ? 'Sahiplik doğrulandı' : 'Sahiplik henüz doğrulanmadı'}</small></div></div>
          <div className="account-ratings chess-ratings"><div><small>BLITZ</small><b>{chessRating(chessStats, 'chess_blitz')}</b></div><div><small>RAPID</small><b>{chessRating(chessStats, 'chess_rapid')}</b></div><div><small>BULLET</small><b>{chessRating(chessStats, 'chess_bullet')}</b></div><div><small>GÜNLÜK</small><b>{chessRating(chessStats, 'chess_daily')}</b></div></div>
          {!chessVerified && <div className="chess-verification">
            <b>Hesap sahibi olduğunu doğrula</b>
            <p>Chess.com OAuth sunmadığı için sahipliği herkese açık profil alanından doğruluyoruz. Bu kodu yalnızca geçici olarak <strong>Ad ve Soyad</strong> alanına yazman yeterli; kullanıcı adını, konumunu veya başka bilgini değiştirme.</p>
            <div className="chess-verify-steps">
              <div><b>1</b><span>Bu kodu kopyala</span></div>
              <code>{challenge || 'Yeni doğrulama kodu oluştur'}</code>
              <div><b>2</b><span>Chess.com'da Ayarlar → Profil → Details bölümünü aç.</span></div>
              <div><b>3</b><span>Ad ve Soyad alanına kodu yapıştırıp Kaydet'e bas.</span></div>
              <div><b>4</b><span>Veyra'ya dönüp doğrulamayı tamamla. Onaydan sonra adını eski hâline çevirebilirsin.</span></div>
            </div>
            <div className="account-actions"><button onClick={createChessChallenge}>Yeni kod</button><button onClick={() => { if (challenge && navigator.clipboard) void navigator.clipboard.writeText(challenge); }} disabled={!challenge}>Kodu kopyala</button></div>
            <a href="https://support.chess.com/en/articles/8648433-how-do-i-fill-out-my-profile" target="_blank" rel="noreferrer">Chess.com profil düzenleme rehberi ↗</a>
            <a href={profileUrl(chessProfile.username)} target="_blank" rel="noreferrer">Chess.com profilini aç ↗</a>
            <button className="account-verify-button" onClick={() => void verifyChessCom()} disabled={!challenge || busy !== ''}>{busy === 'verify' ? 'Kontrol ediliyor…' : "Veyra’da sahipliği doğrula"}</button>
            <small>Profil değişikliği Chess.com herkese açık API'sine hemen yansımayabilir. Bir süre sonra yeniden dene. Veyra hiçbir zaman Chess.com parolanı istemez.</small>
          </div>}
          {chessVerified && <div className="verified-note">✓ Chess.com sahipliği doğrulandı. {serverVerifiedProviders.includes('chesscom') ? 'Veyra çevrim içi özellikleri açık.' : 'Veyra çevrim içi özellikleri için sunucu doğrulaması da gerekli.'} {links.chesscom?.verifiedAt ? new Date(links.chesscom.verifiedAt).toLocaleString('tr-TR') : ''}. <button className="account-quiet" onClick={createChessChallenge}>Veyra için yeni doğrulama kodu oluştur</button>{challenge&&<div className="chess-verification"><code>{challenge}</code><div className="account-actions"><button onClick={() => { if (navigator.clipboard) void navigator.clipboard.writeText(challenge); }}>Kodu kopyala</button><button className="account-verify-button" onClick={() => void verifyChessCom()} disabled={busy !== ''}>Veyra'da doğrula</button></div><small>Kodu Chess.com profilindeki Name alanına geçici olarak yazıp sonra tekrar doğrula.</small></div>}</div>}
          <div className="account-actions"><a href={profileUrl(chessProfile.username)} target="_blank" rel="noreferrer">Profili aç ↗</a><button className="account-quiet" onClick={() => void loadChessProfile(chessProfile.username, false)} disabled={busy !== ''}>Profili yenile</button><button className="account-danger" onClick={disconnectChessCom}>Bağlantıyı kaldır</button></div>
        </> : <>
          <p className="account-description">Kullanıcı adını girerek herkese açık profili ve mevcut derecelerini görüntüle. Bu API ile Chess.com hesabına giriş yapılamaz veya hamle gönderilemez.</p>
          <form className="account-connect-form" onSubmit={event => { event.preventDefault(); void loadChessProfile(chessUsername); }}>
            <label htmlFor="chesscom-username">Chess.com kullanıcı adı</label>
            <div><span>@</span><input id="chesscom-username" value={chessUsername} onChange={event => setChessUsername(event.target.value)} placeholder="kullaniciadi" autoComplete="off" maxLength={25} /></div>
            <button className="account-primary" type="submit" disabled={!chessUsername.trim() || busy !== ''}>{busy === 'chesscom' ? 'Profil aranıyor…' : 'Herkese açık profili ekle'}</button>
          </form>
          <p className="account-footnote">Profilin bulunması tek başına sahiplik kanıtı değildir. Profil ekledikten sonra doğrulama kodu alabilirsin.</p>
        </>}
      </section>
    </div>

    {error && <div className="account-error" role="alert">{error}</div>}
    <div className="account-notice" role="status">{notice}</div>
    {(links.lichess || links.chesscom) && <section className="account-primary-card">
      <div><p className="eyebrow">VEYRA PLAYER IDENTITY</p><h2>Ana hesabın</h2><p>Bağlı ve doğrulanmış platformlardan hangisinin Veyra profilinde ana kimliğin olacağını seç. Lichess ve Chess.com hesaplarını birleştirmez; yalnızca Veyra içindeki profil önceliğini belirler.</p></div>
      {primaryProvider ? <div className="account-primary-current"><span className="account-primary-symbol">{primaryProvider === 'lichess' ? '♞' : '♟'}</span><div><small>ŞU ANKİ ANA HESAP</small><b>@{primaryUsername}</b><strong>{primaryProvider === 'lichess' ? 'Lichess · OAuth doğrulandı' : 'Chess.com · Sahiplik doğrulandı'}</strong></div></div> : <p className="account-primary-warning">Ana hesap seçmek için önce Lichess’i OAuth ile bağla veya Chess.com sahipliğini doğrula.</p>}
      {links.lichess && chessVerified ? <div className="account-primary-options"><label htmlFor="primary-account-select">Ana hesap sağlayıcısı</label><select id="primary-account-select" value={primaryProvider ?? 'lichess'} onChange={event => choosePrimary(event.target.value as 'lichess' | 'chesscom')}><option value="lichess">Lichess · @{links.lichess.username}</option><option value="chesscom">Chess.com · @{links.chesscom?.username}</option></select></div> : links.lichess && links.chesscom && !chessVerified ? <p className="account-primary-hint">İki profil de eklendi. Chess.com sahipliği doğrulanınca ana hesap seçimi açılacak.</p> : null}
    </section>}
    {syncAccounts.length > 0 && <PlatformBridge accounts={syncAccounts} onImportGames={onImportGames} />}
    <section className="account-explainer">
      <h2>Bağlantıların sınırları</h2>
      <div><b>Lichess</b><p>OAuth ile kimlik doğrulanır. Bu sürüm hesabı tanır ve performans özetini okur; canlı oyunlara hamle göndermez.</p></div>
      <div><b>Chess.com</b><p>PubAPI salt okunurdur. Profil ve istatistik sunar; platform adına işlem yapma izni vermez. Sahiplik doğrulaması, profil koduyla isteğe bağlı olarak yapılır. PubAPI önbelleği nedeniyle doğrulama kodunun görünmesi 12 saate kadar gecikebilir.</p></div>
      <small>Bağlantı kayıtları bu cihazda saklanır; Veyra bulut hesabı ve cihazlar arası senkronizasyon henüz etkin değildir. Chess.com ile resmî ortaklık veya bağlılık bulunmaz.</small>
    </section>
    <footer className="study-footer"><span>CHECKMATE ARENA · HESAPLAR</span><span>Verilerin ve izinlerin kontrolü sende.</span></footer>
  </main>;
}
