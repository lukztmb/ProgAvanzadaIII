FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm install --omit=dev

COPY . .

# Mercado Pago and application runtime environment variables:
# MP_ACCESS_TOKEN - (Required for MP) Production / Sandbox access token for Mercado Pago SDK v2/v3
# MP_WEBHOOK_SECRET - (Optional) Webhook secret key for HMAC-SHA256 signature verification
# CALLBACK_BASE_URL - (Optional) Public callback URL (e.g., https://api.crm.example.com)

EXPOSE 3333

HEALTHCHECK --interval=30s --timeout=3s --start-period=10s \
  CMD wget -qO- http://localhost:3333/health || exit 1

CMD ["npm", "start"]
