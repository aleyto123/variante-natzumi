FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8000
COPY backend-express/package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY backend-express/*.js backend-express/schema.sql backend-express/demo-data.json ./
COPY backend/app/modules/catalog/reference_products.json ./reference-products.json
COPY backend-express/public-media ./public-media
USER node
EXPOSE 8000
CMD ["node", "server.js"]
