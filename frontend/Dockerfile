FROM node:20-alpine AS builder

WORKDIR /app

ARG VITE_API_BASE_URL=/api/v1
ARG VITE_SHOW_DEMO_LOGIN=false
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
ENV VITE_SHOW_DEMO_LOGIN=$VITE_SHOW_DEMO_LOGIN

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
