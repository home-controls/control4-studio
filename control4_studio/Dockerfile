ARG BUILD_FROM
FROM ${BUILD_FROM}

RUN apk add --no-cache nodejs

# app/ is built by tools/build.mjs (npm run build) and committed, so the image builds without Node's build tools:
# in the Release workflow, and on the Home Assistant machine for a copy in /addons/.
COPY app /app

# The watchdog. Docker asks the server for healthz every 30 s, from inside the container: the one request the server
# answers from there (with "ok", and without a line in the log), since everything else is for Ingress only. No answer
# within 10 s, or an error, three times in a row, makes the container unhealthy, and Home Assistant restarts the add-on
# if its Watchdog is on.
HEALTHCHECK --start-period=30s --start-interval=5s --interval=30s --timeout=15s --retries=3 \
    CMD curl -fsS -o /dev/null --max-time 10 http://127.0.0.1:8099/healthz || exit 1

# The base image runs this under s6-overlay, which hides the container environment (SUPERVISOR_TOKEN) unless the
# command runs through with-contenv.
CMD ["/usr/bin/with-contenv", "node", "/app/server.mjs"]
