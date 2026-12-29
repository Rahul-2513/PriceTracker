FROM mcr.microsoft.com/playwright:v1.48.2-jammy

WORKDIR /app

COPY backend/package*.json ./backend/
RUN cd backend && npm ci --omit=dev

COPY backend/prisma ./backend/prisma
COPY backend/prisma.config.js ./backend/
RUN cd backend && npx prisma generate

COPY backend/src ./backend/src
COPY worker ./worker

ENV NODE_ENV=production
WORKDIR /app/worker
CMD ["node", "src/index.js"]
