import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // 避免云同步/杀软短时间连写同一批文件时，Vite 误判反复 full reload
    watch: {
      awaitWriteFinish: {
        stabilityThreshold: 800,
        pollInterval: 100,
      },
    },
    proxy: {
      // 我的随访（登录 + 个人问诊/问答历史）→ Java；其余 → Koa
      '/api/auth': 'http://localhost:8080',
      '/api/followups': 'http://localhost:8080',
      '/api/notifications': 'http://localhost:8080',
      '/api': 'http://localhost:3001',
      '/ws': { target: 'ws://localhost:3001', ws: true },
    },
  },
})
