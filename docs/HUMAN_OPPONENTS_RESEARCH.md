# Veyra Human Opponents — model options and integration gate

## Current implementation

The optional experimental “human-style move variety” setting samples among legal Stockfish MultiPV candidates. It uses the selected bot's skill level to constrain the centipawn-loss window and apply a weighted choice. This gives games more move-to-move variety without loading another model.

It is **not** a trained human move predictor, not a Maia implementation, and not an Elo calibration. The UI must disclose this clearly.

## Candidate A: Maia-2 — preferred first licensing prototype

- Official project: https://github.com/CSSLab/maia2
- Repository and released rapid/blitz weights: MIT.
- Supports Python 3.10–3.12 and CUDA, Apple MPS, or CPU.
- Official project describes it as a unified, skill-aware model for human move and outcome prediction across Elo levels.
- The published package depends on PyTorch 2.8.x, NumPy, pandas, and other Python packages. It is not a browser-native WebAssembly engine.
- The released checkpoints are rapid and blitz models; do not assume they represent every time control equally.

**Assessment:** best first candidate for a contained prototype because the code and released weights are MIT-licensed and CPU inference is supported. MIT does not make the runtime lightweight: PyTorch and its dependencies can be too heavy for an older 4 GB desktop if loaded beside the app and Stockfish. Keep it outside the main browser bundle, and benchmark a separate optional UCI/service process before considering deployment.

## Candidate B: Maia-3

- Official project: https://github.com/CSSLab/maia3
- Model collection: https://huggingface.co/collections/MaiaChess/maia3
- Repository and released model weights: AGPL-3.0.
- Available model families include 5M, 23M and 79M parameter variants; the official project identifies 5M as the first-try / CPU / chess-GUI option.
- Maia-3 predicts human moves across skill levels and is supplied with Python-based UCI inference code, not a browser-native low-memory WebAssembly module.

**Assessment:** technically promising, especially the 5M option, but AGPL-3.0 obligations apply to the published project and weights. Do not copy its code or weights into Veyra's distribution until the exact obligations and deployment model have been reviewed. The 5M label does not guarantee low memory or acceptable latency on the target PC; measure it.

## Candidate C: ChessDS DSC-79M

- Model card: https://huggingface.co/ChessDS/DSC-79M
- Inference project: https://github.com/ChessDS/chessds-dsc
- Model weights are CC BY 4.0 and require attribution to Albert W. Hamood / ChessDS.
- The 77M-parameter FP32 weights are 308,231,280 bytes (about 294 MiB).
- The published evaluation focuses on classical games with both players rated 2400+. The model card says performance below that level and on rapid, blitz or bullet is unmeasured.
- The inference code is GPL-3.0-or-later. The weights' CC BY licence does not relicense the inference code.
- A Windows x64 standalone UCI download is offered, but a published low-end CPU/RAM benchmark for this model was not found.

**Assessment:** not a suitable default for Veyra's broad player-rating range. Its weight file alone is about 294 MiB; runtime adds further memory use. Treat it as a later isolated experiment, not a default for a 4 GB machine.

## Decision and integration sequence

1. Keep Stockfish as the default opponent and preserve the lightweight experimental sampler as an explicitly labelled option.
2. Prototype Maia-2 first in an isolated process or optional service; retain MIT notices for code and weights and audit dependency licences.
3. Compare Maia-2 against Maia-3 5M only after documenting AGPL implications. Do not bundle either model into the browser app at this stage.
4. Keep the adapter independently loadable, cancellable, and able to fall back to Stockfish without blocking the UI.
5. Benchmark cold start, resident memory, move latency and stability on the actual 4 GB desktop and Android devices before enabling any model by default.
6. Calibrate difficulty using held-out games across rating bands and time controls. Do not advertise an Elo until Veyra has its own rating calibration data.

## Licensing note

This is an engineering assessment, not legal advice. Before distributing a model, review the exact code licence, weight licence, model card, dependency licences, attribution requirements, and whether Veyra's deployment/distribution model can comply. Keep model weights and inference code as separate licence entries in the software bill of materials.
