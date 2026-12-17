FROM node:24-alpine AS base
WORKDIR /app
ENV NODE_OPTIONS=--disable-warning=ExperimentalWarning
COPY package.json ./
COPY src ./src

FROM base AS gates
COPY . .
CMD ["sh", "scripts/gates.sh"]

FROM base AS app
ENV DB_PATH=/data/catraca.db PORT=3000
RUN mkdir /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=2s --timeout=2s --retries=30 \
  CMD wget -q -O /dev/null http://127.0.0.1:3000/saude || exit 1
CMD ["node", "src/server.js"]
