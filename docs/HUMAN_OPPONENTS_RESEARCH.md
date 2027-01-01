# Veyra Human Opponents — model options and integration gate

## Current implementation

The optional experimental “human-style move variety” setting samples among legal Stockfish MultiPV candidates. It uses the selected bot's skill level to constrain the centipawn-loss window and apply a weighted choice. This gives games more move-to-move variety without loading another model.

It is **not** a trained human move predictor, not a Maia implementation, and not an Elo calibration. The UI must disclose this clearly.

## Candidate A: Maia-3

- Official project: https://github.com/CSSLab/maia3
- Model collection: https://huggingface.co/collections/MaiaChess/maia3
- Repository licence: AGPL-3.0.
- Maia-3 predicts human moves across skill levels and is therefore conceptually closer to Veyra's broad casual-to-strong opponent ladder than a model trained only on elite games.
- The documented runtime is Python-based and uses PyTorch and other Python dependencies. It is supplied as a UCI engine, not a browser-native, low-memory WebAssembly module.

**Assessment:** strongest fit for the intended range of human-like playing styles, but the AGPL-3.0 obligations and runtime footprint need a distribution/legal review. Do not copy Maia-3 code into the Veyra web bundle without that review.

## Candidate B: ChessDS DSC-79M

- Model card: https://huggingface.co/ChessDS/DSC-79M
- Inference project: https://github.com/ChessDS/chessds-dsc
- Model weights are CC BY 4.0 and require attribution to Albert W. Hamood / ChessDS.
- The 77M-parameter FP32 weights are 308,231,280 bytes (about 294 MiB).
- The published evaluation focuses on classical games with both players rated 2400+. The model card explicitly says performance below that level and on rapid, blitz or bullet is unmeasured.
- The inference code is GPL-3.0-or-later, including its python-chess dependency. The weights' CC BY licence does not relicense the inference code.
- A Windows x64 standalone UCI download is offered, but a published low-end CPU/RAM benchmark for this 79M model was not found.

**Assessment:** promising as a high-level human-move predictor, but it is not a good first default for Veyra's full player-rating range. Its weight file alone is about 294 MiB; Python/PyTorch or the standalone runtime adds further memory use. On a 4 GB machine this must be treated as an optional, device-gated experiment, not a safe default. Keep the inference implementation isolated until GPL obligations are reviewed.

## Decision

1. Keep Stockfish as the default opponent and preserve the existing lightweight experimental sampler as an explicitly labelled option.
2. Do not bundle Maia-3 or DSC-79M into the browser application yet.
3. Prototype an optional external UCI adapter only after licence review. The adapter should be independently loadable, cancellable, and able to fall back to Stockfish without blocking the UI.
4. Benchmark cold start, resident memory, move latency and stability on the actual 4 GB desktop and Android devices before enabling the model by default.
5. Calibrate difficulty using held-out games across rating bands. Do not advertise an Elo until Veyra has its own rating calibration data.

## Licensing note

This is an engineering assessment, not legal advice. Before distributing a model, review the exact code licence, weight licence, model card, dependency licences, attribution requirements, and whether Veyra's deployment/distribution model can comply. Keep model weights and inference code as separate licence entries in the software bill of materials.
