import fs from 'node:fs'
import path from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

function readLocalEnvOverrides() {
  const envLocalPath = path.resolve(process.cwd(), '.env.local')
  if (!fs.existsSync(envLocalPath)) return {}
  const overrides = {}
  const content = fs.readFileSync(envLocalPath, 'utf8')
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const eqIdx = line.indexOf('=')
    if (eqIdx === -1) continue
    const key = line.slice(0, eqIdx).trim()
    const val = line.slice(eqIdx + 1).trim()
    if (key.startsWith('VITE_') && val) {
      overrides[`import.meta.env.${key}`] = JSON.stringify(val)
    }
  }
  return overrides
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  define: readLocalEnvOverrides(),
  server: {
    host: true,
    port: process.env.PORT ? parseInt(process.env.PORT, 10) : 5173,
    allowedHosts: true,
  },
  preview: {
    host: true,
    port: process.env.PORT ? parseInt(process.env.PORT, 10) : 5173,
    allowedHosts: true,
  },
})

