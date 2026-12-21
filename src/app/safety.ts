/* Cross-module safety hooks: the device layer registers how to tell whether a board operation is
   running and how to let go of the board before the project (or its board) changes. Keeping the
   hooks here avoids import cycles between app, ui/board and ui/device. */
export interface DeviceGuard {
  /** a board operation (connect, run, stop, save, install, flash) is in flight */
  busy(): boolean;
  /** a board is physically connected */
  connected(): boolean;
  /** stop and disconnect the board; resolves true when no board is connected any more */
  disconnectForProjectChange(): Promise<boolean>;
}

let guard: DeviceGuard | null = null;
export function registerDeviceGuard(g: DeviceGuard): void {
  guard = g;
}
export const deviceBusy = (): boolean => !!guard?.busy();
export const deviceConnected = (): boolean => !!guard?.connected();
/** Let go of the physical board before another project/board takes over the screen. */
export async function disconnectDeviceForProjectChange(): Promise<boolean> {
  if (!guard || !guard.connected()) return true;
  return guard.disconnectForProjectChange();
}
