# Stage 1: build the static files
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY . .
RUN npm run build

# Stage 2: a web server that serves them and passes API paths to the backend.
# It runs as an unprivileged user, so it listens on 8080 instead of 80.
FROM nginxinc/nginx-unprivileged:1.30-alpine
# The address of the backend, as this container sees it.
ENV API_URL=http://app:8080
# Lets nginx.conf use the DNS server of the container as ${NGINX_LOCAL_RESOLVERS}.
ENV NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1
COPY nginx.conf /etc/nginx/templates/default.conf.template
COPY --from=build /app/build /usr/share/nginx/html
EXPOSE 8080
# Traefik sends no visitors here until this passes once, so the first checks come quickly.
HEALTHCHECK --interval=30s --timeout=5s --retries=3 --start-period=30s --start-interval=1s \
    CMD wget -qO /dev/null http://127.0.0.1:8080/robots.txt || exit 1
