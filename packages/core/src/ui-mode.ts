// The look of the app, Calm or Standard (STORY-072). Chosen once, applied at once (before the server has answered), saved on the account, read back on another
// device. Pure logic over one injected port, so the web and Android apps share it. The last choice wins; a failed or offline save leaves the choice applied here
// and "pending", and a retry sends only the latest value. A read that fails never forces the setup step and never guesses a mode.
export type UiMode = 'standard' | 'calm';
export interface UiModePort {
  /** The account's saved look, or null when it could not be read. */
  read(): Promise<{ mode: UiMode; chosen: boolean } | null>;
  /** Saves the look on the account. False, or a throw (no network), means it was not saved. */
  write(mode: UiMode): Promise<boolean>;
}
export interface UiModeState {
  mode: UiMode;
  chosen: boolean;
  status: 'loading' | 'ready' | 'error';
  sync: 'saved' | 'pending';
  /** True only when the account was read and has not chosen yet: the setup step (CM-1) is due. */
  needsSetup: boolean;
}

const isMode = (m: unknown): m is UiMode => m === 'standard' || m === 'calm';

export function createUiMode(port: UiModePort) {
  let state: UiModeState = { mode: 'standard', chosen: false, status: 'loading', sync: 'saved', needsSetup: false };
  const listeners = new Set<() => void>();
  let seq = 0;
  const set = (next: Partial<UiModeState>) => {
    state = { ...state, ...next };
    state.needsSetup = state.status === 'ready' && !state.chosen;
    for (const l of [...listeners]) l();
  };

  async function send(mode: UiMode): Promise<void> {
    const mine = ++seq;
    const ok = await (async () => port.write(mode))().catch(() => false);
    // A slower, older save must not change what the newest choice says.
    if (mine === seq) set({ sync: ok ? 'saved' : 'pending' });
  }

  return {
    state: (): UiModeState => state,
    subscribe(fn: () => void): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; },
    async load(): Promise<void> {
      const r = await (async () => port.read())().catch(() => null);
      if (!r || !isMode(r.mode)) { set({ status: 'error' }); return; }
      // A choice made while the read was still running is newer than what was read.
      if (state.chosen && state.sync === 'pending') { set({ status: 'ready' }); return; }
      set({ mode: r.mode, chosen: r.chosen, status: 'ready', sync: 'saved' });
    },
    async choose(mode: UiMode): Promise<void> {
      if (!isMode(mode)) throw new Error('invalid_ui_mode');
      set({ mode, chosen: true, sync: 'pending' });
      await send(mode);
    },
    /** Sends the latest choice again, if it has not been saved. */
    async retry(): Promise<void> {
      if (state.sync === 'saved' || !state.chosen) return;
      await send(state.mode);
    },
  };
}
export type UiModeController = ReturnType<typeof createUiMode>;
