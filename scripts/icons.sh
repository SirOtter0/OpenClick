#!/bin/sh
# Regeneration only. Normal builds use the versioned PNG files.
set -eu
for size in 16 24 32 48 64 96
do
  rsvg-convert -w "$size" -h "$size" design/mark.svg -o "public/icons/$size.png"
done
# Web Store artwork uses a 96px drawing within a 128px transparent square.
rsvg-convert --width=100 --height=100 --page-width=128 --page-height=128 \
  --left=14 --top=14 design/mark.svg -o public/icons/128.png
