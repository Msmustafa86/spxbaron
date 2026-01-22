
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  // Env dosyasını yükle (process.cwd() kök dizindir)
  const env = loadEnv(mode, process.cwd(), '');

  return {
    plugins: [react()],
    define: {
      // API Key'i string olarak gömüyoruz. Eğer yoksa boş string atıyoruz ki 'undefined' hatası almayalım.
      'process.env.API_KEY': JSON.stringify(env.API_KEY || env.VITE_API_KEY || ""),
      // Global process nesnesini güvenli bir şekilde taklit ediyoruz
      'process.env': JSON.stringify(env) 
    }
  }
})
