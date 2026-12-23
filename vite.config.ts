import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  // three.js and its WebGPU build are large by nature.
  build: { chunkSizeWarningLimit: 2500 },
})
