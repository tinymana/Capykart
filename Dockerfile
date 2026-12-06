# CAPY KART room server (any container host: Fly.io, Railway, a VPS…)
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build:server

FROM node:22-alpine
WORKDIR /app
COPY --from=build /app/server/dist/index.cjs ./index.cjs
ENV PORT=8787
EXPOSE 8787
CMD ["node", "index.cjs"]
