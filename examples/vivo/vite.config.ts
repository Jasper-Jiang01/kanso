import { defineConfig } from 'vite';
import { kansoPlugin } from '@kanso/vite-plugin';

export default defineConfig({
  base: './',
  plugins: [kansoPlugin()],
  server: {
    port: 5198,
  },
});
