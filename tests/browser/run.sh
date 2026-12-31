#!/usr/bin/env bash
# Browser tests against the production build and a throwaway database (genz_e2e).
#   npm run build && npm run test:browser              all of them, about 15 minutes
#   npm run test:browser -- portal                     only one
set -euo pipefail
cd "$(dirname "$0")/../.."
PORT=3199
psql() { docker exec -i genz-land-db-1 sh -c "psql -U \$POSTGRES_USER -d $1 -qtA"; }
run() { npx tsx --conditions=react-server "$@"; }

export DATABASE_URL
DATABASE_URL=$(node -e 'require("dotenv").config({quiet:true});const u=new URL(process.env.DATABASE_URL);u.pathname="/genz_e2e";console.log(u.href)')
export NEXT_PUBLIC_SITE_URL=http://localhost:$PORT
mkdir -p test-results

stop() { fuser -k "$PORT/tcp" >/dev/null 2>&1 || true; }
trap stop EXIT

fresh() {
  stop
  sleep 1
  echo 'drop database if exists genz_e2e with (force); create database genz_e2e;' | sed 's/; /;\n/' | psql postgres
  npx prisma migrate deploy >/dev/null
  run prisma/seed.ts >/dev/null
  run tests/browser/owner.ts
}
serve() {
  npx next start -p "$PORT" >test-results/server.log 2>&1 &
  for _ in $(seq 40); do curl -sf "localhost:$PORT/api/v1/health" >/dev/null && return; sleep 0.5; done
  echo "The server didn't start. See test-results/server.log" && exit 1
}

failed=0
for name in ${@:-portal menu-cart checkout checkout-radius deals orders analytics accessibility}; do
  echo "== $name"
  fresh
  if [ "$name" != portal ] && [ "$name" != checkout-radius ]; then
    run scripts/configure-restaurant.ts tests/browser/restaurant.test.json >/dev/null
    if [ "$name" != analytics ]; then
      echo 'update restaurant_settings set ordering_enabled = true' | psql genz_e2e
    fi
  fi
  serve
  if [ "$name" != portal ] && [ "$name" != analytics ] && [ "$name" != checkout-radius ]; then
    # The database was changed directly, so give built pages time to refresh.
    sleep 61
    for _ in 1 2; do
      for page in / /menu /menu/starters /menu/burgers /menu/classic-pizzas /cart /checkout /track-order; do
        curl -s -o /dev/null "localhost:$PORT$page"
      done
      sleep 4
    done
  fi
  node "tests/browser/$name.mjs" || failed=1
done
exit $failed
