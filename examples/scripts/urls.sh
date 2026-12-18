#!/usr/bin/env bash
# Reuse the repository-level URL table script from an example stack.
set -euo pipefail
exec "$(dirname "$0")/../../scripts/urls.sh" "$@"
