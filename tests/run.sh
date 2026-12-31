#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p dist
node tests/core.mjs >dist/core.json
node -e 'const {observations,tangencies,invalid,corruptions}=require("./dist/core.json");console.log({spots:observations.length,tangencies:tangencies.length,invalid,corruptions})'
python3 -B tests/reference.py >dist/oracle.json
cat dist/oracle.json
node cli.mjs --example >dist/example.json
node cli.mjs --verify dist/example.json
node cli.mjs --record 3278 <example.json >dist/probe.json
node cli.mjs --verify dist/probe.json
if [ "${BENCH:-0}" = 1 ]; then
  node tests/bench.mjs >dist/bench.json
  python3 -B tests/panels.py >dist/panel-check.json
  cat dist/panel-check.json
  node -e 'const {summary,peakMiB,endpointOnly}=require("./dist/bench.json");console.log({summary,peakMiB,endpointOnly})'
fi
if [ "${BROWSER:-0}" = 1 ]; then
  node tests/browser.mjs >dist/browser.txt
  cat dist/browser.txt
fi
