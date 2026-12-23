import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// 开发环境将 /api 代理到本地 FastAPI（127.0.0.1:8000），
// 保留 SSE 流式响应不做压缩缓冲。
export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    proxy: {
      '/api': {
        target: process.env.VITE_API_TARGET || 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom'],
          markdown: ['react-markdown', 'remark-gfm', 'highlight.js/lib/common'],
        },
      },
    },
  },
})
