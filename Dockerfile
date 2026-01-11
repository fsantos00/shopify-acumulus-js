# Shopify-Acumulus Integration - Production Dockerfile
# Node.js 20 Alpine (LTS, lightweight)

FROM node:20-alpine

# Install dependencies for health checks and postgres client
RUN apk add --no-cache postgresql-client wget

# Create app directory
WORKDIR /usr/src/app

# Copy package files first (better layer caching)
COPY package*.json ./

# Install production dependencies only
RUN npm ci --only=production && npm cache clean --force

# Copy application code
COPY src ./src
COPY scripts ./scripts

# Create logs directory with proper permissions
RUN mkdir -p logs && chown -R node:node logs

# Switch to non-root user for security
USER node

# Expose port
EXPOSE 3000

# Health check - verifies app is responding
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD wget -q --spider http://localhost:3000/health || exit 1

# Start application
CMD ["node", "src/index.js"]
