import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true, // lets you use describe/it/expect without importing them
    environment: 'jsdom', // fake browser so React components can render
  },
});
