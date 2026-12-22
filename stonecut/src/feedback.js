// Feedback events follow confirmed contacts. Never buzz for an input that missed.
const rhythms = {
  first: [34, 30, 16],
  stone: 13,
  heavy: 21,
  reveal: [22, 28, 10],
  free: [30, 20, 32],
  match: [25, 33, 22, 26, 42],
  collect: [12, 34, 24],
};

export class Haptics {
  constructor(button, progress, save) {
    this.supported = typeof navigator.vibrate === "function";
    this.progress = progress;
    button.hidden = !this.supported;
    const refresh = () => {
      button.setAttribute("aria-label", progress.noVibration ? "打开震动" : "关闭震动");
      button.setAttribute("aria-pressed", String(!progress.noVibration));
    };
    refresh();
    button.onclick = () => {
      progress.noVibration = !progress.noVibration;
      refresh();
      save();
      if (progress.noVibration) this.cancel();
      else this.play("stone");
    };
  }
  send(pattern) {
    if (!this.supported) return;
    try {
      navigator.vibrate(pattern);
    } catch {
      // Embedded browsers may expose the method but disallow vibration.
      this.supported = false;
    }
  }
  play(event) {
    if (this.progress.noVibration || document.hidden || !document.hasFocus()) return;
    this.send(rhythms[event]);
  }
  cancel() {
    this.send(0);
  }
}
