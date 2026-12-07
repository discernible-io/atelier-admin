# SPA-only image: nginx is the sole runtime container (TLS + static).
# Node exists only in the builder stage — never at runtime (no serve / npm / Vite).
# PEMs are host-mounted from ~/atelier-admin-app/certs (infra issues them; this
# image must not generate certificates).
# Bump tag+digest deliberately; keep in sync with cicd-deployment-standard SPA pins.
FROM docker.io/library/node:22.23.4-alpine@sha256:fe4f6d74e20370acb04ad889077d14d0f64a9c8ea6a42bc60cddf1e844699914 AS builder
WORKDIR /app

# main | development — tier for .env.* selection (do not set NODE_ENV to these; Vite build needs production).
ARG APP_BUILD_ENV=main
ENV APP_BUILD_ENV=${APP_BUILD_ENV}

COPY package*.json ./
COPY scripts/ scripts/
RUN npm ci

COPY . .
RUN npm run validate:env && npm run env:sync && npm run build

# Pinned base (tag + manifest-list digest). Bump both when upgrading nginx.
FROM docker.io/nginx:1.31.9-alpine@sha256:0713660ff64e819a478be0d69ae314e52d21623c93672edd9f381a6e66fd95ff

ARG NODE_ENV=main

# No openssl CLI: do not mint PEMs here. Host bind-mount supplies fullchain/privkey.
# apk upgrade pulls Alpine security fixes.
RUN apk update && apk upgrade --no-cache && \
    rm /etc/nginx/conf.d/default.conf && \
    mkdir -p /app/certs /usr/share/nginx/html

COPY nginx/nginx.${NODE_ENV}.conf /etc/nginx/nginx.conf
COPY nginx/security-headers-common.inc /etc/nginx/security-headers-common.inc
COPY --from=builder --chown=nginx:nginx /app/dist /usr/share/nginx/html

RUN chown -R nginx:nginx /etc/nginx/nginx.conf /var/cache/nginx /var/log/nginx /etc/nginx/conf.d /app /usr/share/nginx/html

USER nginx
EXPOSE 9743

CMD ["nginx", "-g", "daemon off;"]
