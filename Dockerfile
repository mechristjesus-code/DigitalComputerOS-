FROM node:25-alpine
WORKDIR /app
COPY package.json ./
COPY server.mjs ./
COPY lib ./lib
COPY public ./public
RUN mkdir -p /var/data && chown -R node:node /app /var/data
USER node
ENV HOST=0.0.0.0 PORT=3000 NODE_ENV=production DCOS_DATA_DIR=/var/data
EXPOSE 3000
VOLUME ["/var/data"]
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.mjs"]
