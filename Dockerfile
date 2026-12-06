FROM oven/bun:1.3.14-debian
WORKDIR /app
ENV NODE_ENV=production
COPY package.json bun.lock ./
RUN bun install --production --frozen-lockfile --ignore-scripts && mkdir -p logs && chown bun:bun logs
COPY index.ts ./
COPY src ./src
COPY docs/cards.html ./docs/cards.html
USER bun
EXPOSE 3000
CMD ["bun", "index.ts"]
