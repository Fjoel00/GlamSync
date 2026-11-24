FROM node:20-alpine AS builder

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY tsconfig*.json vite.config.ts tailwind.config.js postcss.config.js index.html ./
COPY public ./public/
COPY src ./src/

RUN npm run build

# Stage para poblar el volumen estático de Caddy
FROM alpine:3.19

WORKDIR /app
COPY --from=builder /app/dist /build-dist

CMD ["sh", "-c", "rm -rf /srv/frontend/* && cp -r /build-dist/. /srv/frontend/ && echo 'Frontend assets sincronizados para Caddy' && tail -f /dev/null"]
