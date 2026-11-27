#!/bin/sh
# Runs the Swift checks for Kharcha's native code on this Mac.
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
OUT="$(mktemp -d)"
cat "$ROOT/plugins/ios/BankMessageQueue.swift" "$HERE/BankMessageQueueTests.swift" | grep -v '^import Foundation$' > "$OUT/main.swift"
sed -i '' '1i\
import Foundation
' "$OUT/main.swift"
swiftc -o "$OUT/tests" "$OUT/main.swift" && "$OUT/tests"
