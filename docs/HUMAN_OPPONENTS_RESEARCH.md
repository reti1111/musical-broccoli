# Veyra Human Opponents — current scope and model adapter boundary

## Current implementation

The optional experimental “human-style move variety” setting samples among legal Stockfish MultiPV candidates. It uses the selected bot's skill level to constrain the centipawn loss window and apply a weighted choice. It preserves the bot's style-selected candidate as a mild preference. This gives games more move-to-move variety without loading another model.

It is **not** a trained human move predictor, not a Maia implementation, and not an Elo calibration. The UI must disclose this clearly.

## Maia-3 research

Maia-3 predicts human moves across skill levels and is a more appropriate research direction for a true human-move opponent. Its official repository is AGPL-3.0 and the documented Python package depends on PyTorch, NumPy, Hugging Face Hub, and python-chess. That is not suitable to silently bundle into Veyra's current browser app or low-memory initial download.

- Code and licence: https://github.com/CSSLab/maia3
- Models: https://huggingface.co/collections/MaiaChess/maia3

Before a real Maia adapter is shipped, decide whether Veyra can comply with AGPL-3.0 for the distribution/deployment model, review model-card terms, and benchmark a small model on low-end devices. Keep Stockfish as the default. Do not present Stockfish candidate sampling as Maia or as authentic human behavior.
