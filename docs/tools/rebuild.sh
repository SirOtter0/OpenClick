#!/bin/sh
# Run after packaging. Each invocation gets its own directory. CI uses
# the runner's temporary storage. The printed path allows local inspection.
set -eu
project=$(pwd)
version=$(node -p "require('./package.json').version")
review=$(mktemp -d "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/openclick-review.XXXXXXXX")
printf 'Review directory %s\n' "$review"
unzip -q "dist/OpenClick-$version-source.zip" -d "$review"
cd "$review"
pnpm install --offline --frozen-lockfile
pnpm build
pnpm package
diff -u "$project/dist/SHA256SUMS" dist/SHA256SUMS
for file in "OpenClick-$version-chromium.zip" "OpenClick-$version-firefox-unsigned.xpi" "OpenClick-$version-source.zip" dependencies.json
do
  cmp "$project/dist/$file" "dist/$file"
done
printf 'Verified four identical files after the independent source rebuild.\n'
