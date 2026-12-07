import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

/** Default local proxy target — atelier gate nginx TLS. */
const ATELIER_API_TARGET = "https://atelier.dihola.io:8787";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "REACT_APP_");
  const proxyTarget = env.REACT_APP_API_PROXY_TARGET || ATELIER_API_TARGET;
  return {
    plugins: [react()],
    envPrefix: "REACT_APP_",
    publicDir: "public",
    build: {
      outDir: "dist",
      sourcemap: false,
      emptyOutDir: true,
    },
    server: {
      port: 5175,
      host: true,
      // Same-origin /v1 + /api → atelier gate so local Vite avoids CORS.
      proxy: {
        "/v1": {
          target: proxyTarget,
          changeOrigin: true,
          secure: true,
        },
        "/api": {
          target: proxyTarget,
          changeOrigin: true,
          secure: true,
        },
        "/health": {
          target: proxyTarget,
          changeOrigin: true,
          secure: true,
        },
      },
    },
    define: {
      __API_BASE__: JSON.stringify(env.REACT_APP_API_BASE ?? ""),
      __DEPLOY_LABEL__: JSON.stringify(env.REACT_APP_DEPLOY_LABEL ?? ""),
    },
  };
});
