FROM node:22-alpine
WORKDIR /app
RUN echo '{"type":"module"}' > package.json && npm install --omit=dev --no-fund --no-audit zod@4
COPY src ./src
RUN mkdir -p /data && chown node:node /data
USER node
ENV NODE_NO_WARNINGS=1 DATA_DIR=/data PORT=4780
VOLUME /data
EXPOSE 4780
CMD ["node", "src/main.ts", "serve"]
