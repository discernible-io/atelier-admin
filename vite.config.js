import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

/** Default local proxy target — atelier gate nginx TLS. */
const ATELIER_API_TARGET = "https://atelier.dihola.io:8787";

function parseEnvFile(filePath) {
  if (!existsSync(filePath)) return {};
  const vars = {};
  for (const line of readFileSync(filePath, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    vars[key] = value;
  }
  return vars;
}

function loadLocalSecrets(root) {
  const hostSecrets = resolve(
    process.env.HOME || "",
    "atelier-admin-app/secrets/secrets.env"
  );
  const repoSecrets = resolve(root, "secrets.env");
  return {
    ...parseEnvFile(repoSecrets),
    ...parseEnvFile(hostSecrets),
  };
}

function timingSafeEqualString(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  if (left.length !== right.length) return false;
  return left.compare(right) === 0;
}

function parseBasicAuthHeader(header) {
  if (!header || !header.startsWith("Basic ")) return null;
  try {
    const decoded = Buffer.from(header.slice(6), "base64").toString("utf8");
    const idx = decoded.indexOf(":");
    if (idx === -1) return null;
    return {
      user: decoded.slice(0, idx),
      pass: decoded.slice(idx + 1),
    };
  } catch {
    return null;
  }
}

/** Dev-only: mirror nginx auth_basic + Bearer injection using secrets.env. */
function atelierAdminAuthProxyPlugin(secrets) {
  const adminUser = secrets.ADMIN_USER || "";
  const adminPassword = secrets.ADMIN_PASSWORD || "";
  const apiKey = secrets.ATELIER_API_KEY || "";

  return {
    name: "atelier-admin-auth-proxy",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url || !req.url.startsWith("/v1")) return next();

        const creds = parseBasicAuthHeader(req.headers.authorization || "");
        const ok =
          creds &&
          adminUser &&
          adminPassword &&
          timingSafeEqualString(creds.user, adminUser) &&
          timingSafeEqualString(creds.pass, adminPassword);

        if (!ok) {
          res.statusCode = 401;
          res.setHeader("WWW-Authenticate", 'Basic realm="Atelier Admin"');
          res.setHeader("Content-Type", "text/plain; charset=utf-8");
          res.end("Invalid username or password");
          return;
        }

        if (!apiKey) {
          res.statusCode = 500;
          res.setHeader("Content-Type", "text/plain; charset=utf-8");
          res.end("ATELIER_API_KEY missing in secrets.env");
          return;
        }

        // Replace SPA Basic with gate Bearer for the upstream proxy.
        req.headers.authorization = `Bearer ${apiKey}`;
        next();
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "REACT_APP_");
  const proxyTarget = env.REACT_APP_API_PROXY_TARGET || ATELIER_API_TARGET;
  const secrets = loadLocalSecrets(process.cwd());

  return {
    plugins: [react(), atelierAdminAuthProxyPlugin(secrets)],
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
      proxy: {
        "/v1": {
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
