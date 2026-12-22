import { fileURLToPath } from 'node:url';
import { defineConfig } from 'electron-vite';

const racine = fileURLToPath(new URL('.', import.meta.url));

/**
 * Un seul point de configuration pour les trois processus Electron.
 * Les dépendances runtime (sharp) restent externes : electron-builder les
 * réconstruit pour l'ABI d'Electron et les empaquette avec l'application.
 */
export default defineConfig({
  main: {
    build: {
      sourcemap: false,
      rollupOptions: {
        external: ['sharp']
      }
    }
  },
  preload: {
    build: {
      sourcemap: false
    }
  },
  renderer: {
    root: `${racine}src/renderer`,
    build: {
      outDir: `${racine}out/renderer`,
      emptyOutDir: true,
      sourcemap: false,
      target: 'chrome130'
    }
  }
});
