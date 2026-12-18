import { releaseConfig } from './release-config.mjs';
import { defineConfig } from 'vite';
// The custom domain is at the origin root, just like Arcade.
export default defineConfig({ ...releaseConfig, base: '/' });
