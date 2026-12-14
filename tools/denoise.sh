#!/bin/sh
set -eu
cd "$(dirname "$0")/../public/models"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
magick architecture.webp -endian LSB "$tmp/room.pfm"
oidnDenoise --device cpu --threads 3 --ldr "$tmp/room.pfm" --srgb -o "$tmp/clean.pfm"
magick "$tmp/clean.pfm" architecture.webp -compose blend -define compose:args=22 -composite -quality 94 "$tmp/architecture.webp"
mv "$tmp/architecture.webp" architecture.webp
