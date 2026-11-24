FROM node:22.23.4-bookworm-slim@sha256:aaa4b5baf1ecff3b283486bb1f90405cdda225a3e6f79660d2c559fa510a7292 AS dependencies
WORKDIR /app
COPY deployment/dependencies.lock.json deployment/install-dependencies.mjs ./deployment/
COPY deployment/licenses ./deployment/licenses
COPY src/singbox-rules.json.gz ./src/singbox-rules.json.gz
RUN node deployment/install-dependencies.mjs

FROM node:22.23.4-bookworm-slim@sha256:aaa4b5baf1ecff3b283486bb1f90405cdda225a3e6f79660d2c559fa510a7292
WORKDIR /app
COPY src ./src
COPY deployment/dependencies.lock.json deployment/entrypoint.mjs deployment/healthcheck.mjs deployment/show-setup-key.mjs ./deployment/
COPY deployment/licenses ./deployment/licenses
COPY LICENSE CFNEW-LICENSE CFDATA-LICENSE ./
COPY --from=dependencies /app/src/tools/cfdata ./src/tools/cfdata
COPY --from=dependencies /app/src/local/runtime/mihomo ./src/local/runtime/mihomo
RUN node -e "require('node:fs').writeFileSync('/app/deployment/ca-bundle.pem',require('node:tls').rootCertificates.join('\n'))"
RUN mkdir -p /data && chown 1000:1000 /data && chmod 700 /data
ENV SSL_CERT_FILE=/app/deployment/ca-bundle.pem
ENV HOST=0.0.0.0 PORT=3101 LOCAL_DATA_DIR=/data PUID=1000 PGID=1000
EXPOSE 3101
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 CMD ["node","deployment/healthcheck.mjs"]
# The entrypoint prepares /data then permanently drops UID/GID before importing the server.
ENTRYPOINT ["node","deployment/entrypoint.mjs"]
