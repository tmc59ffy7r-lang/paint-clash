# One container runs everything: the game's files, accounts, friends and live battles.
FROM node:22-slim AS build
WORKDIR /game
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-slim
WORKDIR /game
ENV NODE_ENV=production PORT=5173 DATA_DIR=/data
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=build /game/dist ./dist
COPY server ./server
COPY src ./src
COPY tsconfig.json ./
VOLUME /data
EXPOSE 5173
CMD ["npm", "run", "serve"]
