#!/bin/sh
set -eu
echo "== Sintaxe"
for f in $(find src test scripts -name '*.js'); do node --check "$f"; done
echo "== Artefatos"
node scripts/verificar-artefatos.js
echo "== Testes"
node --test --test-concurrency=2 'test/**/*.test.js'
