# syntax=docker/dockerfile:1
ARG NODE_IMAGE=node:22-bookworm-slim
ARG NGINX_IMAGE=nginxinc/nginx-unprivileged:1.27-alpine

FROM ${NODE_IMAGE} AS manifests
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/admin/package.json apps/admin/
COPY apps/cart/package.json apps/cart/
COPY apps/catalog/package.json apps/catalog/
COPY apps/checkout/package.json apps/checkout/
COPY apps/shell/package.json apps/shell/
COPY packages/analytics-client/package.json packages/analytics-client/
COPY packages/api-client/package.json packages/api-client/
COPY packages/cart-store/package.json packages/cart-store/
COPY packages/config/package.json packages/config/
COPY packages/event-bus/package.json packages/event-bus/
COPY packages/internal-auth/package.json packages/internal-auth/
COPY packages/logger/package.json packages/logger/
COPY packages/realtime-client/package.json packages/realtime-client/
COPY packages/service-runtime/package.json packages/service-runtime/
COPY packages/shared-types/package.json packages/shared-types/
COPY packages/ui/package.json packages/ui/
COPY services/analytics-service/package.json services/analytics-service/
COPY services/auth/package.json services/auth/
COPY services/cart/package.json services/cart/
COPY services/catalog/package.json services/catalog/
COPY services/gateway/package.json services/gateway/
COPY services/inventory/package.json services/inventory/
COPY services/order-service/package.json services/order-service/
COPY services/realtime-service/package.json services/realtime-service/

FROM manifests AS build-deps
RUN --mount=type=cache,target=/root/.npm npm ci --ignore-scripts

FROM build-deps AS build
ARG SHELL_PORT
ARG CART_REMOTE_PORT
ARG CATALOG_REMOTE_PORT
ARG CHECKOUT_REMOTE_PORT
ARG ADMIN_REMOTE_PORT
ARG REMOTE_CART_URL
ARG REMOTE_CATALOG_URL
ARG REMOTE_CHECKOUT_URL
ARG REMOTE_ADMIN_URL
ARG SERVICE_URL_REALTIME
ARG SERVICE_URL_GATEWAY
ARG ADMIN_METRICS_REFRESH_MS
ARG LOW_STOCK_THRESHOLD
ARG PREFETCH_HOVER_DELAY_MS
ARG PREFETCH_PROBABILITY_THRESHOLD
ARG PREFETCH_MAX_PER_PAGE
ARG ANALYTICS_BATCH_SIZE
ARG ANALYTICS_FLUSH_INTERVAL_MS
ARG ANALYTICS_MAX_BUFFERED_EVENTS
ARG ANALYTICS_RETRY_BACKOFF_MS
ARG ANALYTICS_SESSION_IDLE_MS
COPY . .
RUN npm run build -w apps/shell \
 && npm run build -w apps/cart \
 && npm run build -w apps/catalog \
 && npm run build -w apps/checkout \
 && npm run build -w apps/admin

FROM ${NGINX_IMAGE} AS runtime
COPY --from=build /app/apps/shell/dist/ /usr/share/nginx/html/
COPY --from=build /app/apps/cart/dist/ /usr/share/nginx/html/remotes/cart/
COPY --from=build /app/apps/catalog/dist/ /usr/share/nginx/html/remotes/catalog/
COPY --from=build /app/apps/checkout/dist/ /usr/share/nginx/html/remotes/checkout/
COPY --from=build /app/apps/admin/dist/ /usr/share/nginx/html/remotes/admin/
COPY infra/nginx/templates/ /etc/nginx/templates/
COPY infra/nginx/common/ /etc/nginx/common/
