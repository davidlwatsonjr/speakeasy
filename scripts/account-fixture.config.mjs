import {defineConfig,mergeConfig} from 'vite';
import {fileURLToPath} from 'node:url';
import app from '../vite.config.ts';

// Test-only build: the identity is synthetic and Firebase is never contacted.
Object.assign(process.env,{
  VITE_SPEAKEASY_FIREBASE_API_KEY:'fixture',VITE_SPEAKEASY_FIREBASE_AUTH_DOMAIN:'fixture.invalid',
  VITE_SPEAKEASY_FIREBASE_APP_ID:'fixture',VITE_SPEAKEASY_API_URL:'https://sync.invalid',
});
export default mergeConfig(app,defineConfig({
  resolve:{alias:[{find:/^firebase\/(app|auth)$/,replacement:fileURLToPath(new URL('./account-identity.mjs',import.meta.url))}]},
  build:{outDir:'account-fixture'},
}));
