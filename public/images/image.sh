TARGET_DIR="${1:-.}"

find "$TARGET_DIR" -type f \( -iname "*.png" \) | while read -r png_file; do
    webp_file="${png_file%.*}.webp"

    echo "Converting:"
    echo "  PNG : $png_file"
    echo "  WEBP: $webp_file"

    # 转换
    if magick "$png_file" -quality 90 "$webp_file"; then
        echo "  ✓ Success"

        # 删除原 PNG
        rm "$png_file"
        echo "  ✓ Removed original PNG"
    else
        echo "  ✗ Failed: $png_file"
    fi

    echo
done

echo "All done."
