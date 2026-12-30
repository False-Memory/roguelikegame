FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts
COPY server.js start.js online.js rooms.js social.js wire.js ./
USER node
CMD ["node","start.js"]
