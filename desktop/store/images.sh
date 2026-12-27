#!/bin/sh
# Regeneration only. The package uses the PNG files as they are in the repository.
set -eu
cd "$(dirname "$0")/images"
rm -f ./*.png
# draw <name> <side of the picture> <side of the drawing in it>
draw() {
  edge=$((($2 - $3) / 2))
  rsvg-convert --width="$3" --height="$3" --page-width="$2" --page-height="$2" \
    --left="$edge" --top="$edge" ../../../design/mark.svg -o "$1.png"
}
# The Start menu and the taskbar, without a plate behind it on light and dark ones.
for size in 16 20 24 32 40 48 64 256; do
  for plate in unplated lightunplated; do
    draw "Square44x44Logo.targetsize-${size}_altform-$plate" "$size" "$size"
  done
done
for scale in 100 200 400; do
  draw "Square44x44Logo.scale-$scale" $((44 * scale / 100)) $((36 * scale / 100))
  draw "Square150x150Logo.scale-$scale" $((150 * scale / 100)) $((76 * scale / 100))
  draw "StoreLogo.scale-$scale" $((50 * scale / 100)) $((46 * scale / 100))
done
