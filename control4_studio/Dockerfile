ARG BUILD_FROM
FROM ${BUILD_FROM}

RUN apk add --no-cache nodejs

# app/ is built by tools/build.mjs (npm run build) and committed, so the add-on builds without Node's build tools
# on the Home Assistant machine.
COPY app /app

# The base image runs this under s6-overlay, which hides the container environment (SUPERVISOR_TOKEN) unless the
# command runs through with-contenv.
CMD ["/usr/bin/with-contenv", "node", "/app/server.mjs"]
