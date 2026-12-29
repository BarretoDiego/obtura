# Build context is the Obtura repository root.
FROM rust:1.96-alpine AS builder

RUN apk add --no-cache musl-dev ca-certificates

WORKDIR /src

COPY server /src/server
COPY web /src/web
COPY app/src/raw/expanded-recipes.json /src/app/src/raw/expanded-recipes.json

WORKDIR /src/server
RUN cargo build --release --locked

FROM alpine:3.21

RUN apk add --no-cache ca-certificates tzdata \
    && adduser -D -u 10001 obtura \
    && mkdir -p /data /srv/obtura/web \
    && chown -R obtura:obtura /data /srv/obtura

COPY --from=builder /src/server/target/release/obtura-server /usr/local/bin/obtura-server
COPY --from=builder /src/web /srv/obtura/web

ENV OBTURA_BIND=0.0.0.0:4600 \
    OBTURA_DATA_DIR=/data \
    OBTURA_WEB_DIR=/srv/obtura/web \
    OBTURA_SERVER_NAME="SelfStream HomeLab"

USER obtura
EXPOSE 4600
VOLUME ["/data"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
    CMD wget -qO- http://127.0.0.1:4600/healthz >/dev/null 2>&1 || exit 1

ENTRYPOINT ["/usr/local/bin/obtura-server"]
