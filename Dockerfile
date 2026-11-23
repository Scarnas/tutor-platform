# One image runs the web app, the worker and the migrations (see docker-compose.prod.yml).
# Dev dependencies stay installed because the worker and the scripts run through tsx.
FROM node:24-bookworm-slim

WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
# src/config/env.ts validates on import, and the build has no .env (it is dockerignored).
# These placeholders exist only for this command; the real values come from the server's .env.
RUN APP_URL=https://tutorbase.example \
    DATABASE_URL=postgres://build:build@localhost:5432/build \
    EMAIL_PROVIDER=smtp SMTP_HOST=localhost \
    EMAIL_FROM=info@tutorbase.example ADMIN_EMAIL=info@tutorbase.example \
    npm run build

ENV NODE_ENV=production
EXPOSE 3000
CMD ["npx", "next", "start", "-H", "0.0.0.0", "-p", "3000"]
