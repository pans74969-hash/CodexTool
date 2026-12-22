#!/usr/bin/env bash
set -euo pipefail
shopt -s nocasematch

usage() {
  printf '%s\n' '用法：optimize-images.sh resize <静态 PNG/JPG> <同格式新文件> <最大边像素>' \
    '      optimize-images.sh orm <AO.png> <Roughness.png> <Metalness.png> <新 ORM.png>' >&2
  exit 2
}

image_path() {
  case "$1" in
    /*) printf '%s' "$1" ;;
    *) printf './%s' "$1" ;;
  esac
}

assert_new_output() {
  if [[ -e $1 || -L $1 ]]; then
    printf '输出路径已存在：%s\n' "$1" >&2
    exit 2
  fi
}

case "${1:-}" in
  resize)
    [[ $# == 4 && $4 =~ ^[1-9][0-9]{0,4}$ ]] || usage
    input=$(image_path "$2")
    output=$(image_path "$3")
    [[ -f $input ]] || usage
    args=(-v error -nostdin -n -i "$input")
    case "$input:$output" in
      *.png:*.png) codec=png ;;
      *.jpg:*.jpg|*.jpeg:*.jpeg|*.jpg:*.jpeg|*.jpeg:*.jpg) codec=mjpeg; args+=(-q:v 2) ;;
      *) usage ;;
    esac
    assert_new_output "$output"
    info=$(ffprobe -v error -select_streams v:0 -show_entries stream=codec_name,width,height,pix_fmt -of csv=p=0 "$input")
    [[ $info =~ ^(png|mjpeg),[1-9][0-9]*,[1-9][0-9]*,[[:alnum:]_]+$ ]] || usage
    IFS=, read -r actual width height pixel_format <<< "$info"
    [[ $actual == "$codec" ]] || usage
    if ((width <= $4 && height <= $4)); then
      cp -n "$input" "$output"
      exit
    fi

    filter="scale='max(1,round(iw*$4/max(iw,ih)))':'max(1,round(ih*$4/max(iw,ih)))':flags=lanczos,setsar=1"
    if [[ $codec == png && $pixel_format == pal8 ]]; then
      # Keep the palette for opaque pixel art. Scaling pal8 directly can discard tRNS alpha.
      alpha=$(ffmpeg -v error -nostdin -i "$input" \
        -vf 'format=rgba,alphaextract,signalstats,metadata=mode=print:key=lavfi.signalstats.YMIN:file=-' \
        -frames:v 1 -f null -)
      if [[ $alpha != *$'\n'lavfi.signalstats.YMIN=255 ]]; then
        filter="format=rgba,$filter"
      fi
    fi
    ffmpeg "${args[@]}" -vf "$filter" -frames:v 1 -update 1 "$output"
    ;;
  orm)
    [[ $# == 5 && $5 == *.png ]] || usage
    ao=$(image_path "$2")
    roughness=$(image_path "$3")
    metalness=$(image_path "$4")
    output=$(image_path "$5")
    assert_new_output "$output"
    expected=''
    for input in "$ao" "$roughness" "$metalness"; do
      [[ -f $input ]] || usage
      info=$(ffprobe -v error -select_streams v:0 -show_entries stream=codec_name,width,height,pix_fmt -of csv=p=0 "$input")
      if [[ ! $info =~ ^png,[1-9][0-9]*,[1-9][0-9]*,gray$ || ( -n $expected && $info != "$expected" ) ]]; then
        printf '%s\n' 'ORM 输入须为相同尺寸的 8 bit 单通道线性 PNG。' >&2
        exit 2
      fi
      expected=$info
    done
    # gbrp stores planes in G, B, R order. Each input has one 8 bit plane.
    ffmpeg -v error -nostdin -n -i "$ao" -i "$roughness" -i "$metalness" \
      -filter_complex_threads 1 -filter_complex 'mergeplanes=0x102000:gbrp' \
      -frames:v 1 -pix_fmt rgb24 -update 1 "$output"
    ;;
  *) usage ;;
esac
