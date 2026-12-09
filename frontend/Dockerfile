FROM node:22-bookworm-slim AS build
WORKDIR /app/frontend
COPY frontend/ ./
COPY scripts/ /app/scripts/
RUN npm ci
ARG INTERNAL_BACKEND_URL
ENV INTERNAL_BACKEND_URL=$INTERNAL_BACKEND_URL
# Microsoft Clarity (NEXT_PUBLIC_CLARITY_ID): a public measurement ID,
# baked into the build by Next.js — it must arrive as a build arg (see
# deploy/aws/compose.yml), because .env.production is only an env_file
# for the running container and never reaches `next build`.
# components/seo/Analytics.tsx renders nothing when it is unset.
ARG NEXT_PUBLIC_CLARITY_ID
ENV NEXT_PUBLIC_CLARITY_ID=$NEXT_PUBLIC_CLARITY_ID
ARG NEXT_PUBLIC_TURNSTILE_SITE_KEY
ENV NEXT_PUBLIC_TURNSTILE_SITE_KEY=$NEXT_PUBLIC_TURNSTILE_SITE_KEY
RUN npm run build

FROM node:22-bookworm-slim
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
WORKDIR /app/frontend
COPY --from=build --chown=node:node /app/frontend/.next/standalone ./
COPY --from=build --chown=node:node /app/frontend/.next/static ./.next/static
COPY --from=build --chown=node:node /app/frontend/public ./public
USER node
EXPOSE 3000
CMD ["node", "server.js"]
