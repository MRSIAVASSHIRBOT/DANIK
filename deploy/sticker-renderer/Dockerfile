FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONPATH=/app \
    DANIK_STICKER_OUTPUT_DIR=/tmp/danik-sticker-output \
    DANIK_STICKER_RENDERER_HOST=0.0.0.0 \
    DANIK_STICKER_RENDERER_PORT=10000 \
    DANIK_STICKER_FONT_PATH=/usr/share/fonts/truetype/noto/NotoSansArabic-Regular.ttf

RUN apt-get update \
    && apt-get install -y --no-install-recommends fonts-noto-core \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
RUN python -m pip install --no-cache-dir --upgrade pip \
    && python -m pip install --no-cache-dir "Pillow>=11,<14"

COPY src/el_ai/ /app/el_ai/
RUN mkdir -p /tmp/danik-sticker-output && chmod 700 /tmp/danik-sticker-output

EXPOSE 10000
CMD ["python", "-m", "el_ai.telegram.sticker_renderer"]
