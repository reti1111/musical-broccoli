# CHECKMATE ARENA

**Current version: 0.18.0**

CHECKMATE ARENA is a responsive chess web app built with React, TypeScript, Vite and chess.js.

## Current features

- Full-game local review: per-move comparison against the local engine, approximate move-quality labels, evaluation trend chart and a clearly marked local quality indicator

- Analysis board with iterative deepening, transposition table, quiescence search, Principal Variation Search, Late Move Reductions, killer/history move ordering and up to three candidate lines (local engine; not Stockfish)
- Position evaluation, principal variation display, search depth and node count

- Legal chess moves with click/tap and drag-and-drop
- Check, checkmate, stalemate, draw detection and pawn promotion
- Move history, undo, new game and board rotation
- Archived-game review: click any move to jump to that position; navigate to first, previous, next and final move, then return to the full game
- Computer opponent powered by Stockfish 19 Lite single-threaded WebAssembly in a dedicated browser Worker, with three selectable strength presets
- Three computer difficulty levels: Beginner, Intermediate and Strong
- Choose to play as White or Black against the computer
- Time controls: unlimited, 1+0, 3+2, 5+3, 10+0 and 15+10
- Pause/resume and flag-fall detection
- Import games from PGN and positions from FEN
- Export games as PGN and copy current FEN
- Automatic local save and manual restore from this device
- Local archive of the latest 20 completed games, with replay for review
- Tactical training with two interactive checkmate-in-one puzzles
- Mini lessons covering forks, pins and open files
- Curated opening guide for the Italian Game, London System and Sicilian Defense
- Three board themes: Forest, Classic and Ocean, saved locally
- Stockfish-powered move hints with highlighted source and destination squares
- Captured-piece trays and live material advantage display during games
- Keyboard shortcut H to request a move hint
- Local performance dashboard showing completed games and recorded computer-game results
- Responsive dark interface for desktop and mobile

## Controls and accessibility

- Optional move sound effects can be switched on or off from the game panel.
- Keyboard shortcuts: `N` starts a new game, `U` undoes a move, `F` flips the board, and `Space` pauses/resumes a timed game. Shortcuts are ignored while typing in form fields.

## Computer opponent

The computer opponent now uses Stockfish 19 Lite single-threaded WebAssembly in a dedicated browser Worker. The three difficulty presets configure Stockfish skill level and search depth. The worker keeps engine computation off the main UI thread. Stockfish validates its own legal move search; the app applies the returned UCI move through `chess.js` before updating the board. The engine runs locally and does not send positions to a game server.

## Install on mobile / offline mode\n\nCHECKMATE ARENA is also configured as an installable Progressive Web App (PWA). Open the deployed site in a supported browser and use the browser menu's **Install app** or **Add to Home Screen** option. No account or Google Play listing is required. The service worker caches the app shell and same-origin assets after they have been visited; the first visit still requires an internet connection.\n\n## Run locally

```bash
npm install
npm run dev
```

Create a production build with `npm run build`.

## Release notes (0.14.0)

Archived games now support move-by-move review. Selecting a move reconstructs the exact board position, with navigation controls and a return-to-game action. The review mode prevents accidental moves while studying a saved game. The app remains account-free for local play.

See [the Chess.com feature audit and roadmap](docs/CHESSCOM_AUDIT_AND_ROADMAP.md) for the product comparison and planned milestones.

## Engine notes (0.10.0)\n\nThe local search now includes PVS, LMR, killer/history heuristics and a deeper five-ply analysis request. This improves search efficiency and move ordering, but the reported depth is still shallow compared with modern chess engines. Scores are approximate evaluations, not centipawn-accurate Stockfish output.\n\n## Future milestones

- Stockfish WASM integration with license notices and deeper engine analysis
- Move-by-move review with blunder, mistake, inaccuracy and brilliant-move classifications
- Evaluation graph, move navigation and opening database

- Stockfish-powered analysis and best-move suggestions
- Opening explorer and curated daily puzzles
- Move-quality review and annotations
- Online friend matches, requiring a secure real-time backend and matchmaking service

Online multiplayer is not included in this client-only build. Any future Stockfish integration must preserve its applicable open-source license and source notices.


## Review report limitations

The full-game report uses the lightweight local search engine at a deliberately fast depth. Its move labels and quality score are approximate and are not the same formula or accuracy output as Chess.com Game Review. For stronger conclusions, integrate a separately licensed, properly attributed Stockfish WebAssembly distribution and provide its corresponding source/license notices.


## Stockfish 19 Lite WASM analysis (0.14.0)

The **Analyze position** action now uses the Stockfish 19 Lite single-threaded WebAssembly engine in a local browser Worker. Only the two required Lite engine files and GPL notice are downloaded from the pinned Stockfish.js 19.0.2 release CDN into `public/stockfish`; the large full-engine binaries are not installed. Their SHA-256 hashes and file sizes are verified before use. The approximately 1.8 MB JS/WASM pair is prepared after dependency installation and loaded on demand, so it does not block the initial app shell. Single-threaded mode avoids requiring cross-origin isolation headers and works with ordinary static hosting.

- UCI protocol initialization and readiness handshake
- MultiPV output (up to three candidate lines)
- Depth, node count, principal variation and centipawn/mate display
- Engine runs locally in the browser; no account or analysis server is required
- Same-origin engine assets can be cached by the existing service worker after first load

**Scope:** Stockfish currently powers single-position analysis only. The computer opponent and full-game review still use CHECKMATE ARENA's separate lightweight local engine. Their results must not be described as Stockfish output.

Stockfish and the distributed Stockfish.js build are GPL-3.0 licensed. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) and the included engine license copied to `public/stockfish/Copying.txt`. The upstream source for the exact engine release is linked there. Keep the engine's license and source notices with redistributed builds.


## 0.15.0 — Açılış gezgini ve oyun evresi raporu

- ECO kodlarıyla 18 temel açılış için yerel tanıma ve kısa plan/öneri bilgisi.
- Oynanan hamle dizisine göre en uzun eşleşen açılış varyantını tanıma.
- Günlük bulmaca seçimi (günlük döngü) ve mevcut bulmacalarda zorluk/puan/tema etiketleri.
- Tam oyun raporunda açılış, oyun ortası ve oyun sonu için ayrı yaklaşık performans özeti.
- Açılış ve bulmaca verileri istemcide tutulur; bu sürümde çevrimiçi oyun verisi veya gerçek oyuncu istatistikleri taklit edilmez.

## Çevrimiçi maçların kapsamı

Arkadaş maçları, eşleştirme ve dereceli oyunlar ayrı bir güvenli sunucu gerektirir. Sunucu olmadan gerçek zamanlı maç varmış gibi davranılmayacaktır. Yerel oyun, analiz ve arşiv hesapsız çalışmaya devam eder.


## 0.16.0 — Stockfish bilgisayar rakibi

- Bilgisayara karşı oyunlarda özel alpha-beta rakibi yerine Stockfish 19 Lite WASM kullanılır.
- Başlangıç, Orta ve Güçlü seviyeleri Stockfish Skill Level ve arama derinliğini ayarlar.
- Hamle ipuçları da Stockfish 19 Lite üzerinden üretilir.
- Motor ayrı Web Worker içinde çalışır; arama sırasında ana arayüz iş parçacığını meşgul etmez.
- Tek konum analizi zaten Stockfish kullanıyordu; tam oyun incelemesi bu sürümde hâlâ hızlı yerel motordadır.
- Stockfish 19 Lite GPL lisans metni ve üçüncü taraf bildirimleri korunur.


## 0.16.1 — StackBlitz dependency installation

The full `stockfish` npm package contains several engine variants, including two approximately 94 MB full-engine WASM files. CHECKMATE ARENA uses only the 1.8 MB Lite single-threaded engine, so it now uses a small package containing only those required assets. The postinstall script copies the files locally and verifies their upstream SHA-256 hashes. This keeps StackBlitz dependency installation substantially smaller.


## 0.18.0 — Bot motoru, 50 rakip profili ve arayüz iyileştirmeleri

- Bot motoru için taban-yolunu dikkate alan Worker URL'si, UCI satır ayrıştırma, yasal hamle doğrulaması, hata mesajları ve zaman aşımı eklendi.
- Bot hamle süresi mobil cihazlarda daha dengeli olacak şekilde sınırlandı; bot arayüzü 50 özgün profile genişletildi.
- Ana sayfadaki Botlarla oyna kartı artık doğrudan bilgisayara karşı oyun modunu açar.

## 0.17.0 — Bot Arena, varyantlar ve ana sayfa

- 50 özgün bilgisayar rakibi profili; yeni başlayanlardan usta seviyesine kadar farklı yaklaşık güç ayarları ve tematik oyun tarzı etiketleri. Tüm profiller aynı Stockfish motorunu kullanır; etiketler ayrı eğitilmiş kişilik modelleri veya gerçek oyuncu taklitleri değildir.
- Botlar Stockfish 19 Lite WebAssembly motorunu kullanır. Profil puanları gerçek Elo değildir; motor beceri seviyesi ve arama derinliği için yaklaşık etiketlerdir.
- Chessops ile Chess960, Crazyhouse, King of the Hill, Three-check, Atomic, Antichess, Horde ve Racing Kings varyantlarında yerel iki kişilik oyun.
- Varyant tahtası için yasal hamle üretimi, hamle geçmişi, geri alma, yeni oyun ve Crazyhouse taş bırakma desteği.
- Ana sayfada bot arenası ve varyant merkezi için belirgin girişler; masaüstü ve mobil için yeni kart düzeni.
- Varyant kuralları chessops 0.15.2 tarafından sağlanır; GPL-3.0-or-later lisans bildirimi korunur.
