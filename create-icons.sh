#!/bin/bash
# 臨時圖標產生腳本（需要 ImageMagick）
# 使用方式：bash create-icons.sh

if ! command -v convert &> /dev/null; then
    echo "需要安裝 ImageMagick："
    echo "  Ubuntu/Debian: sudo apt install imagemagick"
    echo "  macOS: brew install imagemagick"
    echo "  Windows: https://imagemagick.org/script/download.php"
    exit 1
fi

# 產生簡單的藍色相機圖標
for size in 16 48 128; do
    convert -size ${size}x${size} xc:none \
        -fill "#1a73e8" \
        -draw "circle $((size/2)),$((size/2)) $((size/2)),$((size/4))" \
        -fill white \
        -draw "rectangle $((size/4)),$((size/3)) $((size*3/4)),$((size*2/3))" \
        icon${size}.png
    echo "已建立 icon${size}.png"
done

echo "✅ 圖標建立完成！"
