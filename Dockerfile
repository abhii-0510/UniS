FROM node:20-alpine AS builder
WORKDIR /app

COPY package.json ./
COPY backend/package*.json ./backend/
COPY frontend/package*.json ./frontend/

RUN npm install --include=dev --prefix backend && npm install --include=dev --prefix frontend

COPY backend ./backend
COPY frontend ./frontend

RUN npm run build --prefix frontend && npm run build --prefix backend

FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=4000

COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/backend/package*.json ./backend/
COPY --from=builder /app/backend/node_modules ./backend/node_modules
COPY --from=builder /app/backend/dist ./backend/dist
COPY --from=builder /app/frontend/dist ./frontend/dist

EXPOSE 4000
CMD ["npm", "run", "start", "--prefix", "backend"]
