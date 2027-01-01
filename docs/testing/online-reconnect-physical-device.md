# Veyra Chess — Physical Device Online Acceptance

> At least one client must be a real Android phone. The second independent client can be a desktop browser on the PC running Vite; a second phone is optional. Pixel 7 Playwright emulation is useful regression coverage, but it is not evidence of physical-device behavior.

## Recommended test setup: local Wi-Fi preview (no Vercel or production deployment)

A separate hosted preview is not required. Vite already binds to `0.0.0.0`, so one Android phone and the PC's own browser can use the feature branch directly. Both are independent Guest clients.

### On the Windows PC

1. Install Node.js 22 or newer.
2. Open PowerShell and clone the feature branch:

   ```powershell
   git clone --branch feature/lichess-board-play-and-board-themes https://github.com/reti1111/musical-broccoli.git veyra-device-test
   cd veyra-device-test
   npm install
   npm run dev -- --host 0.0.0.0
   ```

3. Keep the PowerShell window open. Vite should report that it is listening on port 5173.
4. Run `ipconfig` in a second PowerShell window. Find the IPv4 address of the Wi-Fi adapter (for example, `192.168.1.24`). Do not use the loopback address `127.0.0.1`.
5. If Windows Firewall asks, allow Node.js on **Private networks only**. Do not expose the development server on public networks.
6. Connect the Android phone and PC to the same trusted Wi-Fi network. Avoid guest Wi-Fi or access-point isolation, which can prevent devices from reaching the PC.

### On the PC browser and Android phone

- On the PC, open `http://localhost:5173/#/online` in a normal browser window. This is Guest client B.
- On the Android phone, open `http://<PC-WI-FI-IP>:5173/#/online`, replacing the placeholder with the PC's IPv4 address. This is Guest client A.
- Use separate browser sessions so each client gets a separate Guest identity.
- Confirm both pages load and each shows a different Guest name.
- Start an unrated **3 + 2** match. Guest games should be unrated.
- Record the exact feature-branch commit being tested. The test is only valid for the commit currently checked out on the PC.

If the page does not load, first check that the PC and phones are on the same Wi-Fi, the Vite process is still running, the IPv4 address is correct, and Windows Firewall allows Node.js on the Private profile. Do not switch to a production deployment as a workaround.

## Test protocol

### 1. Baseline synchronization and clock health

- Confirm both devices show the same players, side to move, move list and position.
- Play at least six plies, alternating devices.
- Confirm each move appears exactly once on both screens.
- Record the displayed RTT and signed client/server clock offset on each phone.
- Compare the two displayed clocks at approximately the same moment. On stable Wi-Fi, they should remain close (target: within about one second); investigate persistent differences above 1.5 seconds or sudden multi-second jumps.
- Repeat after the devices have been idle for at least 30 seconds to exercise periodic clock resynchronization.

### 2. Focus mode and fullscreen

- Enter Focus Mode on both phones, one at a time.
- Confirm the board and both clocks remain visible and usable.
- Confirm draw and resign controls remain available.
- Exit Focus Mode and confirm the normal page layout returns.
- Test the Fullscreen control separately. Some mobile browsers, especially iOS Safari, do not expose the same Fullscreen API as desktop browsers; record unsupported behavior rather than treating it as a chess-game failure.
- Rotate each phone between portrait and landscape and confirm the board remains usable without horizontal page overflow.

### 3. Draw offer lifecycle

Use a fresh unrated match.

- On device A, offer a draw.
- Confirm device B receives the offer and can accept or decline it.
- Decline once; confirm the game remains active and both clients converge to the same position.
- Offer again and accept from device B.
- Confirm both clients show the same completed draw result and neither client remains stuck in an active-game state.

### 4. Resignation

Use a new unrated match.

- Resign from device A.
- Confirm device B sees the correct winner/result and both clients show the game as completed.
- Reload both phones and confirm the completed result remains consistent.

### 5. Network loss while it is your turn

Use a new unrated match.

- On device A, enable airplane mode.
- Confirm the offline notice appears and board squares become non-interactive.
- Attempt a move; confirm no move is submitted or shown optimistically.
- Confirm device B does not receive a phantom move from A.

### 6. Reconnect and authoritative state recovery

- Disable airplane mode and restore the original network.
- Confirm the reconnect notice appears, then clears or is replaced by the current game state.
- Confirm the server's FEN, PGN, move count, last move and clocks are reloaded.
- Make one legal move from A and confirm B receives it exactly once.

### 7. Background / foreground

- Put device A's browser in the background for 20–30 seconds while B makes a legal move.
- Return to A and confirm it refreshes the opponent's move and correct side-to-move state.
- Confirm the active clock is based on server time, not time spent with the app suspended.

### 8. Network handoff

If mobile data is available:

- Switch A from Wi-Fi to mobile data while the game is active.
- Confirm the game stays associated with the same Guest identity and game ID.
- Confirm no duplicate move or duplicate result is created.

### 9. Reload recovery

- Reload A while a game remains active.
- Confirm the active game is restored and the current server position appears.
- Play one final move and confirm both devices converge.

## Pass criteria

- No offline move is accepted or optimistically displayed.
- Exactly one authoritative move is recorded per submitted move.
- Both clients converge to the same FEN, PGN, result and clocks after reconnect.
- Clock displays remain close during stable network conditions; any persistent skew is recorded for investigation.
- Draw acceptance and resignation produce the same terminal result on both clients.
- Reconnect does not create a new game, change Guest identity, or duplicate result effects.
- Focus Mode retains the board, clocks, draw and resign controls.
- No unhandled error or permanently stuck reconnect banner remains.

## Evidence to record

| Field | Device A — Android | Device B — PC browser |
|---|---|---|
| Model | | |
| OS version | | |
| Browser + version | | |
| Wi-Fi / mobile network | | |
| Initial RTT | | |
| Initial clock offset | | |
| RTT after idle | | |
| Clock offset after idle | | |

Also record:

- PC OS, local IPv4 address (do not publish it), and the exact commit SHA tested.
- Approximate time and network transition for each interruption.
- Whether Focus Mode, fullscreen, portrait/landscape, draw and resign passed.
- Screenshots or short screen recordings of offline notice and successful resync.
- Test game IDs and final PGNs. Use only test games; do not include private user data.

## Current coverage boundary

- Automated Playwright coverage: desktop and Pixel 7 Chromium emulation, including clock drift, RTT, focus layout, pending-move reconciliation and near-zero timeout delegation.
- Physical-device coverage: **not yet executed**. It requires the user's Android phone and a PC running the feature branch on the same trusted Wi-Fi; a second phone is optional.
- No Vercel preview, GitHub Pages production deployment, or production Supabase change is required for the local Wi-Fi run.
