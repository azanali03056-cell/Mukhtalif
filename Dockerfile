# Use Node.js 22 which has stable support for stripping types
FROM node:22-slim

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm install

# Copy all project files
COPY . .

# Build the frontend
RUN npm run build

# Ensure production environment
ENV NODE_ENV=production

# The port is handled by Cloud Run, but we define the default
EXPOSE 3000

# Start the server using tsx to handle the .ts file in production
# Node 22 can strip types, but if there are complex features tsx is safer
CMD ["npx", "tsx", "server.ts"]
