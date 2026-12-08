import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: { port: 5173 },
  build: {
    sourcemap: true,
    rolldownOptions: {
      output: {
        // Long-lived vendor chunks cache well across deploys; the editor stays
        // in chunks that are only loaded with the pages that need it.
        codeSplitting: {
          groups: [
            {
              name: 'react',
              test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
              priority: 5,
            },
            { name: 'router', test: /node_modules[\\/]react-router[\\/]/, priority: 5 },
            { name: 'supabase', test: /node_modules[\\/]@supabase[\\/]/, priority: 5 },
            {
              name: 'highlight',
              test: /node_modules[\\/](highlight\.js|lowlight)[\\/]/,
              priority: 5,
            },
            {
              name: 'prosemirror',
              test: /node_modules[\\/](prosemirror-[^\\/]+|linkifyjs|orderedmap|rope-sequence|w3c-keyname)[\\/]/,
              priority: 5,
            },
            { name: 'tiptap', test: /node_modules[\\/]@tiptap[\\/]/, priority: 5 },
            {
              name: 'forms',
              test: /node_modules[\\/](zod|react-hook-form|@hookform)[\\/]/,
              priority: 4,
            },
            {
              name: 'ui',
              test: /node_modules[\\/](@radix-ui|@floating-ui|radix-ui|sonner|lucide-react)[\\/]/,
              priority: 4,
            },
          ],
        },
      },
    },
  },
  test: { environment: 'jsdom', include: ['test/**/*.test.{ts,tsx}'] },
});
