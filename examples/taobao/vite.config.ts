import { defineConfig } from 'vite';
import { kansoPlugin } from '@kanso/vite-plugin';

export default defineConfig({
  plugins: [kansoPlugin()],
});
