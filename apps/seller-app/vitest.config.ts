import { defineConfig } from 'vitest/config';

// Unit tests cover the app's own rules (src/lib, src/push/channels); the screens are checked on the emulator.
export default defineConfig({ test: { include: ['test/**/*.test.ts'] } });
