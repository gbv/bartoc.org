#!/bin/bash
set -euo pipefail

if [ "$#" -ne 1 ]; then
  echo "Usage: $0 JSKOS_SERVER_DIR" >&2
  exit 1
fi

server=$(cd "$1" && pwd -P)
bartoc=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)
registries="$bartoc/data/registries.ndjson"

if [ ! -f "$registries" ] || [ ! -s "$registries" ]; then
  echo "Missing or empty $registries" >&2
  exit 1
fi

cd "$bartoc"
npm run validate -- -v registry "$registries"

cd "$server"
npm run reset -- -t registry <<< "yes"
npm run import -- registry "$registries"
