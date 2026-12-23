FROM node:22-alpine
WORKDIR /app
COPY server ./server
ENV PORT=8080 DATA_FILE=/data/data.json
VOLUME /data
EXPOSE 8080
CMD ["node", "server/server.mjs"]
