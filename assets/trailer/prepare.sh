#!/bin/bash
# Linux x86_64 build host for the Bloodshot shot on an Intel Mac.
set -euo pipefail
revision=a08a238ef37841e9a03dfda31c40f7a56df5bb70
git init bloodshot
git -C bloodshot fetch --depth 1 https://github.com/anomalyco/bloodshot.git "$revision"
git -C bloodshot checkout --detach FETCH_HEAD
curl -fLsS https://github.com/gfx-rs/wgpu-native/releases/download/v29.0.1.1/wgpu-linux-x86_64-release.zip -o wgpu.zip
unzip -oq wgpu.zip -d wgpu
docker run --name dexfilm -d -v "$PWD:/film" -w /film/bloodshot archlinux:base-devel sleep infinity
docker exec dexfilm pacman -Syu --noconfirm --needed clang shaderc vulkan-swrast vulkan-headers ffmpeg wayland libxcb libxkbcommon fontconfig harfbuzz freetype2 fribidi icu glu cairo libpng libexif zlib ttf-dejavu
docker exec dexfilm ./scripts/bloodshot setup
docker exec dexfilm cp -r /film/wgpu/include/webgpu /usr/local/include/
docker exec dexfilm cp /film/wgpu/lib/libwgpu_native.a /usr/lib/
