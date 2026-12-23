# syntax=docker/dockerfile:1
ARG NODE_IMAGE=node:22-bookworm-slim

# Manifests are copied before sources so the install layer is reused until a dependency changes.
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
ARG SERVICE
COPY . .
RUN npm run build \
    -w packages/shared-types \
    -w packages/logger \
    -w packages/config \
    -w packages/event-bus \
    -w packages/internal-auth \
    -w packages/service-runtime \
    -w services/${SERVICE}

FROM manifests AS prod-deps
ARG SERVICE
RUN --mount=type=cache,target=/root/.npm \
    npm ci --omit=dev --ignore-scripts \
    -w packages/shared-types -w packages/logger -w packages/config \
    -w packages/event-bus -w packages/internal-auth -w packages/service-runtime \
    -w services/${SERVICE}

FROM ${NODE_IMAGE} AS runtime
ARG SERVICE
ENV NODE_ENV=production
WORKDIR /app
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/packages/shared-types/package.json packages/shared-types/package.json
COPY --from=build /app/packages/shared-types/dist packages/shared-types/dist
COPY --from=build /app/packages/logger/package.json packages/logger/package.json
COPY --from=build /app/packages/logger/dist packages/logger/dist
COPY --from=build /app/packages/config/package.json packages/config/package.json
COPY --from=build /app/packages/config/dist packages/config/dist
COPY --from=build /app/packages/event-bus/package.json packages/event-bus/package.json
COPY --from=build /app/packages/event-bus/dist packages/event-bus/dist
COPY --from=build /app/packages/internal-auth/package.json packages/internal-auth/package.json
COPY --from=build /app/packages/internal-auth/dist packages/internal-auth/dist
COPY --from=build /app/packages/service-runtime/package.json packages/service-runtime/package.json
COPY --from=build /app/packages/service-runtime/dist packages/service-runtime/dist
COPY --from=build /app/services/${SERVICE}/package.json services/${SERVICE}/package.json
COPY --from=build /app/services/${SERVICE}/dist services/${SERVICE}/dist
WORKDIR /app/services/${SERVICE}
USER node
CMD ["node", "--conditions=compiled", "dist/server.js"]
