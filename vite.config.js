import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error) {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }

          // Inject built hashed asset list & version into dist/sw.js for cold offline reloads
          const swPath = path.join(distDir, 'sw.js');
          const builtAssetsDir = path.join(distDir, 'assets');
          if (fs.existsSync(swPath)) {
            const precacheList = [];
            if (fs.existsSync(builtAssetsDir)) {
              for (const entry of fs.readdirSync(builtAssetsDir)) {
                if (/\.(js|css|svg|png|jpg|jpeg|webp|woff2?)$/i.test(entry)) {
                  precacheList.push(`/assets/${entry}`);
                }
              }
            }
            const buildVersion = `build-${Date.now().toString(36)}`;
            const rawSw = fs.readFileSync(swPath, 'utf8');
            const stampedSw = rawSw
              .replace(
                "const CACHE_VERSION = '__CACHE_VERSION__';",
                `const CACHE_VERSION = '${buildVersion}';`
              )
              .replace(
                'const INJECTED_ASSETS = /*__PRECACHE_ASSETS__*/ [];',
                `const INJECTED_ASSETS = ${JSON.stringify(precacheList)};`
              );
            fs.writeFileSync(swPath, stampedSw, 'utf8');
          }
        },
      },
    ],
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
      allowedHosts: ['.ngrok-free.dev', '.ngrok-free.app', '.ngrok.io'],
    },
  };
});
