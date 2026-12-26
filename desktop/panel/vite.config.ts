import { defineConfig } from 'vitest/config';

export default defineConfig({
  root: import.meta.dirname,
  define: { __FASTEST__: '100', __OPENCLICK_VERSION__: '"0.1.0"' },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    // The oldest WebView2 that Windows 10 can still have after its updates.
    target: 'chrome120',
    modulePreload: false,
    // The panel may load only its own files, and an inlined one has no address.
    assetsInlineLimit: 0,
  },
  test: { include: ['tests/**/*.test.ts'], restoreMocks: true },
});
