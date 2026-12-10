import { requireOptionalNativeModule, type EventSubscription } from 'expo';

/** A Bluetooth device as Android names it (C-54): `major` is its BluetoothClass.Device.Major (0x1F00 when none). */
export interface NativeDevice {
  address: string;
  name: string | null;
  major: number;
  bonded: boolean;
}

/** Whether the phone has Bluetooth, whether it is on, and what the app may do with it. */
export interface BluetoothState {
  bluetooth: boolean;
  on: boolean;
  mayConnect: boolean;
  mayScan: boolean;
  sdk: number;
}

/** Android's answer to "Nearby devices" (or, before Android 12, the location). */
export interface PermissionAnswer {
  granted: boolean;
  canAskAgain: boolean;
}

/** A label drawn as a picture: 1 bit a dot, 1 black, rows packed from the high bit (base64). */
export interface NativeRaster {
  width: number;
  height: number;
  bits: string;
}

interface LytroPrintNative {
  state(): BluetoothState;
  ask(): Promise<PermissionAnswer>;
  openSettings(): boolean;
  turnOn(): boolean;
  paired(): NativeDevice[];
  scan(): boolean;
  stopScan(): boolean;
  pair(address: string): Promise<boolean>;
  send(address: string, data: string): Promise<number>;
  raster(tag: number, width: number, height: number, pngName: string): Promise<NativeRaster>;
  pdf(tags: number[], widthPt: number, heightPt: number, name: string): Promise<string>;
  share(path: string, title: string): Promise<boolean>;
  saveBytes(name: string, data: string): Promise<string>;
  addListener(event: 'onFound', listener: (device: NativeDevice) => void): EventSubscription;
  addListener(event: 'onScanDone', listener: () => void): EventSubscription;
}

// Absent outside an Android build (unit tests, Expo Go): the phone then has no Bluetooth, and nothing prints.
const native = requireOptionalNativeModule<LytroPrintNative>('LytroPrint');

const NONE: BluetoothState = {
  bluetooth: false,
  on: false,
  mayConnect: false,
  mayScan: false,
  sdk: 0,
};

export function bluetoothState(): BluetoothState {
  return native?.state() ?? NONE;
}

/** Asks for "Nearby devices" on the seller's tap; Android itself asks only once. */
export function askNearby(): Promise<PermissionAnswer> {
  return native ? native.ask() : Promise.resolve({ granted: false, canAskAgain: false });
}

export function openAppSettings(): void {
  native?.openSettings();
}

export function askBluetoothOn(): void {
  native?.turnOn();
}

export function pairedDevices(): NativeDevice[] {
  return native?.paired() ?? [];
}

/** Scans for nearby devices; `onFound` for each, `onDone` when Android stops. Returns the stop. */
export function scanNearby(
  onFound: (device: NativeDevice) => void,
  onDone: () => void,
): () => void {
  if (!native) {
    onDone();
    return () => undefined;
  }
  const found = native.addListener('onFound', onFound);
  const done = native.addListener('onScanDone', onDone);
  if (!native.scan()) onDone();
  return () => {
    found.remove();
    done.remove();
    native.stopScan();
  };
}

export function pairDevice(address: string): Promise<boolean> {
  return native ? native.pair(address) : Promise.resolve(false);
}

/** A job's bytes (base64) to the printer; the bytes sent. Rejects with the module's code (ERR_CONNECT, ERR_SEND…). */
export function sendBytes(address: string, data: string): Promise<number> {
  return native ? native.send(address, data) : Promise.reject(new Error('ERR_NO_BLUETOOTH'));
}

export function rasterOf(
  tag: number,
  width: number,
  height: number,
  pngName = '',
): Promise<NativeRaster> {
  return native
    ? native.raster(tag, width, height, pngName)
    : Promise.reject(new Error('ERR_NO_LABEL'));
}

export function pdfOf(
  tags: number[],
  widthPt: number,
  heightPt: number,
  name: string,
): Promise<string> {
  return native
    ? native.pdf(tags, widthPt, heightPt, name)
    : Promise.reject(new Error('ERR_NO_LABEL'));
}

export function sharePdf(path: string, title: string): Promise<boolean> {
  return native ? native.share(path, title) : Promise.resolve(false);
}

export function saveBytes(name: string, data: string): Promise<string> {
  return native ? native.saveBytes(name, data) : Promise.resolve('');
}
