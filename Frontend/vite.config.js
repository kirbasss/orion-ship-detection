import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    watch: process.env.ORION_API_URL ? { usePolling: true, interval: 500 } : undefined,
    proxy: process.env.ORION_API_URL ? {
      '/core/': {
        target: process.env.ORION_API_URL,
        rewrite: path => path.slice('/core'.length),
      },
      '/s3/': {
        target: 'http://s3:9000',
        changeOrigin: true,
        rewrite: path => path.slice('/s3'.length),
      },
      '/notifier/': {
        target: 'ws://updater:5000',
        ws: true,
        rewrite: path => path.slice('/notifier'.length),
      },
      '^/(docs|openapi[.]json)$': process.env.ORION_API_URL,
    } : {},
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'), 
    },
  },
  css: {
    preprocessorOptions: {
      scss: {
        includePaths: [path.resolve(__dirname, 'src')],
      },
    },
  },
});