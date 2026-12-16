import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';
import { graphqlMockPlugin } from './mock-api/graphqlMockPlugin.ts';

// Env files live in the repo root (.env / .env.example), shared with the backend and Docker.
const envDir = '..';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, envDir, '');
  const useMock = env.GRAPHQL_MOCK !== 'false';

  return {
    envDir,
    plugins: [react(), tailwindcss(), ...(useMock ? [graphqlMockPlugin(env)] : [])],
    server: {
      port: 5173,
      // Allow imports from the repo root: design/tokens (theme).
      fs: { allow: ['..'] },
      // Real backend: forward /graphql and image uploads (POST /uploads, T-11.6) so the
      // browser needs no CORS in development.
      proxy: useMock
        ? undefined
        : {
            '/graphql': env.GRAPHQL_PROXY_TARGET || 'http://localhost:4000',
            '/uploads': env.GRAPHQL_PROXY_TARGET || 'http://localhost:4000',
          },
    },
  };
});
