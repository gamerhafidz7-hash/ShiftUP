export type SoundName =
  | 'annoyed'
  | 'approval'
  | 'approve'
  | 'attach'
  | 'blip'
  | 'close'
  | 'dizzy'
  | 'error'
  | 'finish'
  | 'greet'
  | 'gulp'
  | 'hover'
  | 'love'
  | 'open'
  | 'peek'
  | 'pop'
  | 'proud'
  | 'question'
  | 'rate'
  | 'search'
  | 'send'
  | 'slap'
  | 'sleep'
  | 'think'
  | 'tick'
  | 'wink'
  | 'work'
  | 'yawn';

class CoucouSoundEngine {
  public enabled = true;
  public volume = 0.65;
  private cache = new Map<string, HTMLAudioElement>();

  public play(name: SoundName): void {
    if (!this.enabled || typeof window === 'undefined') return;
    try {
      let base = this.cache.get(name);
      if (!base) {
        base = new Audio(`/sounds/${name}.wav`);
        base.preload = 'auto';
        this.cache.set(name, base);
      }
      const instance = base.cloneNode(true) as HTMLAudioElement;
      instance.volume = Math.max(0, Math.min(1, this.volume));
      const p = instance.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          // Ignore autoplay restrictions before first user gesture
        });
      }
    } catch {
      // Ignore audio errors in headless environments
    }
  }
}

export const soundEngine = new CoucouSoundEngine();
