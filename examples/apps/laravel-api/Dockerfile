# Production web image: Shinsenter Laravel runtime + Vite assets.
FROM node:22-alpine AS assets

WORKDIR /app
COPY package.json ./
RUN npm install --no-package-lock
COPY vite.config.js ./
COPY resources ./resources
RUN npm run build

FROM shinsenter/laravel:php8.4

WORKDIR /var/www/html
COPY . .
RUN composer install --no-dev --no-interaction --prefer-dist --optimize-autoloader
COPY --from=assets /app/public/build ./public/build
# A stale hot file would make Laravel point at a dev server that is not running.
RUN rm -f public/hot
