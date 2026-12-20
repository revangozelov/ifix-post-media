#!/bin/bash
# Hesabatı köhnəlmiş (və ya olmayan) ssenariləri hazırlayır, ən çoxu 3
cd "$(dirname "$0")/.."; n=0
for f in studio/specs/*.json; do
  [ -e "$f" ] || continue; s=$(basename "$f" .json); h=$(shasum -a 256 "$f" | cut -c1-16)
  grep -q "\"spec_sha\": \"$h\"" "studio/reports/$s.json" 2>/dev/null && continue
  echo "== $s"; node studio/build.mjs "$f"; n=$((n+1)); [ $n -ge 3 ] && break
done; exit 0
