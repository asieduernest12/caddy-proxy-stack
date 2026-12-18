#!/bin/sh
# Dev entrypoint for the Spring API container.
#
# Runs Spring Boot with DevTools enabled. In the background, recompiles the
# sources whenever a file under src/ or pom.xml changes; DevTools restarts the
# application context when the class files change. Compile errors are logged
# and the running app keeps serving; the next save retries.
set -u

cd /workspace

STAMP=/tmp/.atlas-compile-stamp
COMPILE_LOG=/tmp/atlas-compile.log
touch "$STAMP"

(
  while true; do
    sleep 2
    if [ -n "$(find src pom.xml -newer "$STAMP" -type f 2>/dev/null | head -1)" ]; then
      if mvn -q -B -DskipTests compile >"$COMPILE_LOG" 2>&1; then
        echo "[watch] compiled at $(date +%T) - DevTools restarts the app"
      else
        echo "[watch] compile failed at $(date +%T), see $COMPILE_LOG"
      fi
      touch "$STAMP"
    fi
  done
) &

exec mvn -q -B spring-boot:run
