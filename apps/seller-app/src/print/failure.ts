import { pw } from './words';

/** The module's refusal (its code) in the seller's words. */
export function printFailure(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String(error.code)
      : error instanceof Error
        ? error.message
        : '';
  if (code.includes('ERR_CONNECT')) return pw('cantConnect');
  if (code.includes('ERR_SEND')) return pw('sendStopped');
  if (code.includes('ERR_BLUETOOTH_OFF')) return pw('bluetoothOffLine');
  if (code.includes('ERR_NOT_ALLOWED')) return pw('notAllowed');
  if (code.includes('ERR_NO_BLUETOOTH')) return pw('noBluetooth');
  if (code.includes('ERR_NO_LABEL')) return pw('cantDraw');
  return pw('cantConnect');
}
