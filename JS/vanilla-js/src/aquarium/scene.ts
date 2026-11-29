/** One background animation. Creating it starts it drawing on the canvas it was given. */
export interface Scene {
  /** Stops drawing and lets go of every listener and timer, so the canvas can be thrown away. */
  stop(): void;
}
