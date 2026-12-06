import { initVisualEffects } from './fx.js';

/** Visual-only canvas bootstrap. Canvas animation lives in the shared effects loop. */
export class CanvasEngine {
  constructor() {
    this.effects = initVisualEffects();
  }

  triggerLightning() {
    // Kept as a visual-only compatibility hook; lightning is intentionally subtle.
    this.effects?.flash();
  }
}
