import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

// The shell interface is built into dist/, which Electron loads from disk.
// The shared files are plain CommonJS (the main process needs them), so Vite must convert them too.
export default defineConfig({
  root: path.resolve(__dirname, 'src/renderer'),
  base: './',
  plugins: [
    react(),
    {
      name: 'dev-csp',
      apply: 'serve',
      transformIndexHtml(html) {
        return html.replace(
          /content="[^"]*"/,
          'content="default-src \'self\' http://localhost:5179 ws://localhost:5179; script-src \'self\' \'unsafe-inline\' http://localhost:5179; style-src \'self\' \'unsafe-inline\'; img-src \'self\' data:; connect-src \'self\' http://localhost:5179 ws://localhost:5179;"',
        );
      },
    },
  ],
  build: {
    outDir: path.resolve(__dirname, 'dist'),
    emptyOutDir: true,
    sourcemap: false,
    commonjsOptions: { include: [/src[\\/]shared[\\/]/, /node_modules/], transformMixedEsModules: true },
  },
  test: {
    root: __dirname,
    include: ['tests/unit/**/*.test.js'],
    environment: 'node',
  },
});
