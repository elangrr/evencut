# Build tools for EvenCut. Third-party code runs here, with only this repo mounted.
FROM node@sha256:45721e27b64d8e502e2f73c1662ecc4ec1e21da6c750402cbff7b508b4e42298 AS node
FROM rust@sha256:bdf548b9314415469f081d13981d641e7720fb716ca288af2006993cdf8fd819
ARG STELLAR_CLI_VERSION=30.1.0
ARG STELLAR_CLI_SHA256=3b63e324c205273d06bced9a629b8b797b39bd160c75badfc261cebf0fcba67b
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl git jq libdbus-1-3 libudev1 libssl3 \
 && rm -rf /var/lib/apt/lists/*
RUN curl -fsSL -o /tmp/s.tgz "https://github.com/stellar/stellar-cli/releases/download/v${STELLAR_CLI_VERSION}/stellar-cli-${STELLAR_CLI_VERSION}-x86_64-unknown-linux-gnu.tar.gz" \
 && echo "${STELLAR_CLI_SHA256}  /tmp/s.tgz" | sha256sum -c - \
 && tar -xzf /tmp/s.tgz -C /usr/local/bin stellar && rm /tmp/s.tgz
RUN rustup target add wasm32v1-none && rustup component add clippy rustfmt
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
 && ln -s ../lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx
WORKDIR /work
