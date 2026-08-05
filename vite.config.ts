import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // 忽略配置文件误触，避免开发服务器无故重启
    watch: {
      ignored: ['**/vite.config.*', '**/ticket-server/target/**'],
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
