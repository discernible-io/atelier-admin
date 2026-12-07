#!/usr/bin/env node
/**
 * Pre-build validation for public tier env files (.env.main / .env.development).
 * Usage: node scripts/validate-env-files.mjs
 */
import { readFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const DOCUMENTED_KEYS = [
  "REACT_APP_DEPLOY_LABEL",
  "REACT_APP_PUBLIC_ORIGIN",
  "REACT_APP_API_BASE",
  "REACT_APP_TITLE",
  "REACT_APP_LOG_LEVEL",
];

const TIER_DEPLOY_LABEL = {
  ".env.main": "@main",
  ".env.development": "@development",
};

const PLACEHOLDER_PATTERNS = [
  /example\.(com|org|net)/i,
  /placeholder/i,
  /changeme/i,
  /\bTODO\b/i,
  /^YOUR_/i,
  /localhost/i,
  /127\.0\.0\.1/,
];

function parseEnvFile(path) {
  const vars = {};
  const text = readFileSync(path, "utf8");
  for (const line of text.split("\n")) {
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

function fail(file, key, message) {
  return { file, key, message };
}

function validateHttpsUrl(value, { allowPath = true, allowEmpty = false } = {}) {
  if (allowEmpty && (!value || !value.trim())) return null;
  let url;
  try {
    url = new URL(value);
  } catch {
    return "must be a valid URL";
  }
  if (url.protocol !== "https:") return "must use https";
  if (!allowPath && value.endsWith("/")) return "must not end with /";
  return null;
}

function looksLikePlaceholder(value) {
  return PLACEHOLDER_PATTERNS.some((re) => re.test(value));
}

function validateVars(fileLabel, vars) {
  const errors = [];

  for (const key of DOCUMENTED_KEYS) {
    if (!(key in vars)) {
      errors.push(fail(fileLabel, key, "missing"));
    }
  }
  for (const key of Object.keys(vars)) {
    if (!DOCUMENTED_KEYS.includes(key)) {
      errors.push(fail(fileLabel, key, "present but not documented"));
    }
  }

  const check = (key, fn) => {
    if (!(key in vars)) return;
    const msg = fn(vars[key]);
    if (msg) errors.push(fail(fileLabel, key, msg));
  };

  check("REACT_APP_DEPLOY_LABEL", (v) =>
    !v.startsWith("@") ? "should start with @ (e.g. @main)" : null
  );
  check("REACT_APP_PUBLIC_ORIGIN", (v) => validateHttpsUrl(v, { allowPath: false }));
  check("REACT_APP_API_BASE", (v) => validateHttpsUrl(v, { allowEmpty: true }));
  check("REACT_APP_TITLE", (v) => (!v.trim() ? "must be non-empty" : null));
  check("REACT_APP_LOG_LEVEL", (v) =>
    !["error", "warn", "info", "debug", "trace"].includes(v)
      ? "expected logger level: error, warn, info, debug, or trace"
      : null
  );

  const expected = TIER_DEPLOY_LABEL[fileLabel];
  if (expected && vars.REACT_APP_DEPLOY_LABEL && vars.REACT_APP_DEPLOY_LABEL !== expected) {
    errors.push(
      fail(fileLabel, "REACT_APP_DEPLOY_LABEL", `expected ${expected}, got ${vars.REACT_APP_DEPLOY_LABEL}`)
    );
  }

  const parse = (value) => {
    try {
      return new URL(value);
    } catch {
      return null;
    }
  };
  const hostEndsWith = (value, suffix) => {
    const u = parse(value);
    return Boolean(u && (u.hostname === suffix || u.hostname.endsWith(`.${suffix}`)));
  };

  if (fileLabel === ".env.main") {
    for (const key of ["REACT_APP_PUBLIC_ORIGIN", "REACT_APP_API_BASE"]) {
      const value = vars[key];
      if (value && looksLikePlaceholder(value)) {
        errors.push(fail(fileLabel, key, "looks like a placeholder on main"));
      }
    }
    {
      const u = parse(vars.REACT_APP_PUBLIC_ORIGIN);
      if (u?.port) {
        errors.push(
          fail(
            fileLabel,
            "REACT_APP_PUBLIC_ORIGIN",
            "must omit the port on main (HTTPS 443 is implied and must not be displayed)"
          )
        );
      }
    }
    if (
      vars.REACT_APP_PUBLIC_ORIGIN &&
      !hostEndsWith(vars.REACT_APP_PUBLIC_ORIGIN, "admin.atelier.dihola.io") &&
      parse(vars.REACT_APP_PUBLIC_ORIGIN)?.hostname !== "admin.atelier.dihola.io"
    ) {
      errors.push(
        fail(
          fileLabel,
          "REACT_APP_PUBLIC_ORIGIN",
          "must be https://admin.atelier.dihola.io on main"
        )
      );
    }
    // Empty API_BASE = same-origin (nginx/Vite proxies /v1 to the atelier gate).
    // Non-empty must be the public gate URL.
    if (vars.REACT_APP_API_BASE) {
      const api = parse(vars.REACT_APP_API_BASE);
      if (api?.hostname !== "atelier.dihola.io") {
        errors.push(
          fail(fileLabel, "REACT_APP_API_BASE", "must be empty or https://atelier.dihola.io:8787 on main")
        );
      }
      if (api && api.port !== "8787") {
        errors.push(
          fail(fileLabel, "REACT_APP_API_BASE", "must use explicit port :8787 when set")
        );
      }
    }
  }

  if (fileLabel === ".env.development") {
    const pub = parse(vars.REACT_APP_PUBLIC_ORIGIN);
    if (pub && pub.hostname !== "admin.atelier.dihola.io") {
      errors.push(
        fail(
          fileLabel,
          "REACT_APP_PUBLIC_ORIGIN",
          "must be https://admin.atelier.dihola.io:9743 on development (align DOMAIN/cert CN)"
        )
      );
    }
    if (pub && pub.port !== "9743") {
      errors.push(
        fail(fileLabel, "REACT_APP_PUBLIC_ORIGIN", "must use explicit port :9743 on development")
      );
    }
    // Empty API_BASE preferred (same-origin proxy). If set, must be the public gate.
    if (vars.REACT_APP_API_BASE) {
      const api = parse(vars.REACT_APP_API_BASE);
      if (api?.hostname !== "atelier.dihola.io") {
        errors.push(
          fail(
            fileLabel,
            "REACT_APP_API_BASE",
            "must be empty or https://atelier.dihola.io:8787 until a development API exists"
          )
        );
      }
      if (api && api.port !== "8787") {
        errors.push(
          fail(
            fileLabel,
            "REACT_APP_API_BASE",
            "must use explicit port :8787 when set"
          )
        );
      }
    }
  }

  return errors;
}

const allErrors = [
  ...validateVars(".env.main", parseEnvFile(join(root, ".env.main"))),
  ...validateVars(".env.development", parseEnvFile(join(root, ".env.development"))),
];

if (allErrors.length === 0) {
  console.log(
    `OK: ${DOCUMENTED_KEYS.length} documented variables present and valid in both .env.main and .env.development.`
  );
  process.exit(0);
}

console.error("Environment validation failed:\n");
for (const { file, key, message } of allErrors) {
  console.error(`  ${file}  ${key}: ${message}`);
}
process.exit(1);
