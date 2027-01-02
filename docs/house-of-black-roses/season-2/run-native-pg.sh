#!/usr/bin/env bash
# Local synthetic test only. Install embedded-postgres@17.12.0-beta.19 and pg
# in LUMI_PG_TOOLS outside the project before running this from repository root.
set -euo pipefail
export LUMI_PG_TOOLS="${LUMI_PG_TOOLS:-/tmp/lumi-release-tools}"
pgbin="$LUMI_PG_TOOLS/node_modules/@embedded-postgres/linux-x64/native/bin"
dir="$(mktemp -d /tmp/lumi-roses-db-XXXXXX)"
trap '"$pgbin/pg_ctl" -D "$dir/data" -m fast stop >/dev/null 2>&1 || true; rm -rf "$dir"' EXIT
"$pgbin/initdb" -D "$dir/data" -U postgres -A trust --no-locale > "$dir/init.log" 2>&1
"$pgbin/pg_ctl" -D "$dir/data" -l "$dir/server.log" -o "-h 127.0.0.1 -k '' -p 55429" -w start
LUMI_TEST_PG_SOCKET=127.0.0.1 node docs/house-of-black-roses/season-2/qa-native-pg.mjs
