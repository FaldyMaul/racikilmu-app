# RacikIlmu Studio: one container with the API server, the built web app, headless Chromium (slide capture) and ffmpeg.
# Keys are NOT baked in: set FAL_KEY and RACIKILMU_ACCESS_PASSWORD as secrets on the host.
FROM node:25-bookworm-slim

RUN apt-get update \
 && apt-get install -y --no-install-recommends chromium fonts-liberation fonts-noto-core fonts-noto-color-emoji ca-certificates \
 && rm -rf /var/lib/apt/lists/* \
 && printf '#!/bin/sh\nexec /usr/bin/chromium --no-sandbox --disable-dev-shm-usage "$@"\n' > /usr/local/bin/chromium-container \
 && chmod +x /usr/local/bin/chromium-container

# Hugging Face runs the container as uid 1000 (the "node" user in this image)
USER node
WORKDIR /home/node/app

COPY --chown=node:node package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY --chown=node:node . .
RUN npx vite build

ENV NODE_ENV=production \
    RACIKILMU_HOST=0.0.0.0 \
    RACIKILMU_PORT=7860 \
    RACIKILMU_BROWSER=/usr/local/bin/chromium-container \
    RACIKILMU_MAX_FILE_MB=100 \
    RACIKILMU_MAX_UPLOAD_MB=300 \
    RACIKILMU_LOW_MEMORY=1 \
    RACIKILMU_FFMPEG_THREADS=1

EXPOSE 7860
CMD ["node", "server/index.ts"]
