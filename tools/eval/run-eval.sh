#!/bin/sh
# Checks prompt accuracy on this Mac's on-device Apple model.
# Needs macOS 26+ with Apple Intelligence turned on.
# Usage: run-eval.sh [voice|sms|activity|payment|payment-activity|split|all|corrections|corrections-baseline] [samples file]
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
OUT="$(mktemp -d)"
MODE="${1:-voice}"

# Compile only the pure modules the prompts need.
npx --prefix "$ROOT" tsc "$ROOT/src/features/extract/prompt.ts" "$ROOT/src/features/bank-sms/sms-prompt.ts" \
  "$ROOT/src/db/default-categories.ts" \
  --outDir "$OUT/compiled" --rootDir "$ROOT/src" --module commonjs --target es2020 --skipLibCheck --ignoreConfig
node "$HERE/build-instructions.js" "$OUT/compiled" "$HERE"

if [ "$MODE" = "sms" ]; then
  set -- sms-instructions.txt "${2:-bank-sms.json}" SMS
elif [ "$MODE" = "activity" ]; then
  # With sample activities (build-instructions.js). Samples without an
  # "activity" field must get "None": run it on phrases.json too.
  set -- activity-instructions.txt "${2:-activities.json}" Sentence activity
elif [ "$MODE" = "payment" ]; then
  # With sample payment methods. Samples without a "payment" field must get
  # "None": run it on phrases.json too.
  set -- payment-instructions.txt "${2:-payments.json}" Sentence payment
elif [ "$MODE" = "payment-activity" ]; then
  # Both optional fields at once (activities on and payment methods saved).
  set -- payment-activity-instructions.txt "${2:-payments.json}" Sentence payment-activity
elif [ "$MODE" = "split" ]; then
  # The Split feature on. Samples without a "split" field must get no split:
  # run it on phrases.json too.
  set -- split-instructions.txt "${2:-splits.json}" Sentence split
elif [ "$MODE" = "all" ]; then
  # Activities, payment methods and the split, all on.
  set -- all-instructions.txt "${2:-payments.json}" Sentence all
elif [ "$MODE" = "corrections" ]; then
  # A user category with a "Not ..." description, and user rules.
  set -- corrections-instructions.txt "${2:-corrections.json}" Sentence corrections
elif [ "$MODE" = "corrections-baseline" ]; then
  # The same category, no rules: compare with "corrections".
  set -- corrections-baseline-instructions.txt "${2:-corrections.json}" Sentence corrections
else
  set -- instructions.txt "${2:-phrases.json}" Sentence
fi

# Run through the Swift interpreter: a compiled binary is refused model access.
swift "$HERE/Eval.swift" "$HERE" "$1" "$2" "$3" "${4:-}" 2>&1 | grep -v -e "warning:" -e "^ *[0-9]* |" -e "^ *|" -e "DeprecatedDeclaration"
