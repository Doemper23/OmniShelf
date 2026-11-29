import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
      // Pure logic only; the RN runtime is stubbed.
      'react-native': path.resolve(__dirname, 'tests/stubs/react-native.ts'),
      'react-native-url-polyfill/auto': path.resolve(__dirname, 'tests/stubs/empty.ts'),
      '@react-native-async-storage/async-storage': path.resolve(__dirname, 'tests/stubs/async-storage.ts'),
      'expo-localization': path.resolve(__dirname, 'tests/stubs/expo-localization.ts'),
    },
  },
  test: { include: ['tests/**/*.test.ts'] },
});
