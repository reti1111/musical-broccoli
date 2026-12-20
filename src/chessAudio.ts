let sharedContext: AudioContext | null = null;
export type ChessSoundTheme = 'default' | 'wood' | 'classic' | 'soft';

/** Original, lightweight Web Audio effects for board moves. */
export function playChessSound(capture = false, theme: ChessSoundTheme = 'wood', volume = 70) {
  if (volume <= 0 || typeof window === 'undefined') return;
  try {
    const AudioCtor = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return;
    sharedContext ??= new AudioCtor();
    const context = sharedContext;
    if (context.state === 'suspended') void context.resume();
    const now = context.currentTime;
    const level = Math.max(0, Math.min(1, volume / 100));
    const settings = {
      default: { base: capture ? 390 : 515, top: capture ? 220 : 300, filter: 3100, attack: 0.007, decay: capture ? 0.145 : 0.095, wave: 'triangle' as OscillatorType },
      wood: { base: capture ? 205 : 285, top: capture ? 118 : 175, filter: 1450, attack: 0.014, decay: capture ? 0.19 : 0.13, wave: 'triangle' as OscillatorType },
      classic: { base: capture ? 440 : 560, top: capture ? 250 : 340, filter: 2500, attack: 0.008, decay: capture ? 0.15 : 0.105, wave: 'sine' as OscillatorType },
      soft: { base: capture ? 250 : 330, top: capture ? 170 : 220, filter: 950, attack: 0.022, decay: capture ? 0.22 : 0.17, wave: 'sine' as OscillatorType },
    }[theme];
    const master = context.createGain();
    master.gain.value = level * (capture ? 0.8 : 0.62);
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = settings.filter;
    filter.Q.value = 0.65;
    filter.connect(master);
    master.connect(context.destination);

    const body = context.createOscillator();
    const bodyGain = context.createGain();
    body.type = settings.wave;
    body.frequency.setValueAtTime(settings.base, now);
    body.frequency.exponentialRampToValueAtTime(settings.top, now + settings.decay);
    bodyGain.gain.setValueAtTime(0.0001, now);
    bodyGain.gain.exponentialRampToValueAtTime(0.72, now + settings.attack);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + settings.decay);
    body.connect(bodyGain);
    bodyGain.connect(filter);
    body.start(now);
    body.stop(now + settings.decay + 0.015);

    if (capture) {
      const click = context.createOscillator();
      const clickGain = context.createGain();
      click.type = 'triangle';
      click.frequency.setValueAtTime(theme === 'wood' ? 780 : 980, now + 0.012);
      click.frequency.exponentialRampToValueAtTime(280, now + 0.075);
      clickGain.gain.setValueAtTime(0.0001, now + 0.012);
      clickGain.gain.exponentialRampToValueAtTime(0.22, now + 0.02);
      clickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
      click.connect(clickGain);
      clickGain.connect(filter);
      click.start(now + 0.012);
      click.stop(now + 0.09);
    }
    body.onended = () => {
      try { master.disconnect(); filter.disconnect(); } catch { /* already disconnected */ }
    };
  } catch {
    // Audio is optional; a blocked or unsupported audio context must not interrupt a game.
  }
}
