ARG BUILD_FROM
FROM ${BUILD_FROM}

RUN apk add --no-cache nodejs

# app/ is built by tools/build.mjs (npm run build) and committed, so the image builds without Node's build tools:
# in the Release workflow, and on the Home Assistant machine for a copy in /addons/.
COPY app /app

# The watchdog. Docker asks the server for api/meta every 30 s, from inside the container. Inside Home Assistant the
# server answers only Ingress, so this gets a 403: any answer shows the server is running. No answer within 10 s, three
# times in a row, makes the container unhealthy, and Home Assistant restarts the add-on if its Watchdog is on.
HEALTHCHECK --start-period=30s --start-interval=5s --interval=30s --timeout=15s --retries=3 \
    CMD curl -sS -o /dev/null --max-time 10 http://127.0.0.1:8099/api/meta || exit 1

# The base image runs this under s6-overlay, which hides the container environment (SUPERVISOR_TOKEN) unless the
# command runs through with-contenv.
CMD ["/usr/bin/with-contenv", "node", "/app/server.mjs"]
