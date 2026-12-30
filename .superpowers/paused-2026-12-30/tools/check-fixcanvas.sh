#!/bin/bash
# Every check of `npm run check`, the independent ones side by side. Cargo's two share a lock, so they are one lane.
# check.sh [quick]: quick leaves out Rust, for when no Rust file changed since the last whole run.
cd /Users/lucasmariano/Documents/BOB/BOB/.superpowers/paused-2026-12-30/tree-fixcanvas || exit 2
out=/private/tmp/claude-501/s/023024801558/scratchpad/check-fixcanvas; mkdir -p "$out"; export CARGO_TARGET_DIR=/private/tmp/claude-501/s/023024801558/scratchpad/target-notes
lane() { n=$1; shift; ( bash -c "$*" > "$out/$n.txt" 2>&1; echo $? > "$out/$n.code" ) & }
lane screen 'npm run -s test:screen'
lane icons 'node scripts/icons.mjs --check'
lane types 'npx --no-install tsc --noEmit'
lane vite 'npx --no-install vite build'
names="screen icons types vite"
if [ "$1" != quick ]; then
  lane fmt 'cargo fmt --all --check'
  lane rust 'cargo clippy --workspace --all-targets --offline -- -D warnings && cargo test --workspace --offline'
  names="$names fmt rust"
fi
wait; bad=0
for n in $names; do c=$(cat "$out/$n.code"); echo "$n: exit $c"; [ "$c" = 0 ] || { bad=1; grep -vE '^(ok|#|\s*duration|\s*type:|\s*\.\.\.|\s*---|TAP)' "$out/$n.txt" | tail -${LINES_SHOWN:-40}; }; done
grep -E '^# (tests|fail)' "$out/screen.txt" | tr '\n' ' '; [ "$1" = quick ] || grep -E 'test result: ok\. [1-9]|FAILED' "$out/rust.txt" | cut -c1-60
exit $bad
