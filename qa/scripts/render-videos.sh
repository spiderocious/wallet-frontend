#!/usr/bin/env bash
# Turns the raw Playwright recordings into shareable mp4s and composes the
# phone and the stage into one side-by-side cut.
set -euo pipefail
cd "$(dirname "$0")/../artifacts"
enc() { ffmpeg -loglevel error -y -i "$1" -c:v libx264 -preset slow -crf 20 -pix_fmt yuv420p -vf "scale=trunc(iw/2)*2:trunc(ih/2)*2" -movflags +faststart "$2"; }
enc videos/wallet-phone-demo.webm videos/wallet-phone-demo.mp4
enc videos/wallet-stage-demo.webm videos/wallet-stage-demo.mp4
# Phone at its native size, stage scaled to the same height; the phone is
# padded with its last frame so the cut ends with the stage.
ffmpeg -loglevel error -y -i videos/wallet-phone-demo.webm -i videos/wallet-stage-demo.webm \
  -filter_complex "[0:v]scale=412:839,tpad=stop_mode=clone:stop_duration=60[p];[1:v]scale=-2:839[s];[p][s]hstack=inputs=2:shortest=1,scale=trunc(iw/2)*2:trunc(ih/2)*2" \
  -c:v libx264 -preset slow -crf 20 -pix_fmt yuv420p -movflags +faststart videos/wallet-split-demo.mp4
rm -rf raw raw-video
ls -la videos/*.mp4
