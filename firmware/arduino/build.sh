#!/bin/sh
# Build EduBlockFirmata for Uno, Nano and Mega.
#
# Outputs Intel HEX application images (no bootloader) into
# src/assets/arduino/ and prints size + sha256 for each variant.
# Requires avr-gcc + avr-libc (avr-objcopy, avr-size).
set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
REPO_ROOT=$(CDPATH= cd -- "$SCRIPT_DIR/../.." && pwd)
SRC="$SCRIPT_DIR/edublock_firmata.c"
OUT_DIR="$REPO_ROOT/src/assets/arduino"

mkdir -p "$OUT_DIR"
TMP_DIR=$(mktemp -d)
trap 'rm -rf "$TMP_DIR"' EXIT INT TERM

# build_variant <name> <mmcu> <board-define> <app-size-limit-bytes>
build_variant() {
    name=$1
    mmcu=$2
    define=$3
    limit=$4
    elf="$TMP_DIR/edublock-firmata-$name.elf"
    hex="$OUT_DIR/edublock-firmata-$name.hex"

    avr-gcc -mmcu="$mmcu" -DF_CPU=16000000UL -D"$define" \
        -Os -std=c11 -Wall -Wextra \
        -ffunction-sections -fdata-sections -Wl,--gc-sections \
        -o "$elf" "$SRC"
    avr-objcopy -O ihex -R .eeprom "$elf" "$hex"

    # avr-size (Berkeley format): text data bss dec hex filename
    set -- $(avr-size "$elf" | tail -n 1)
    text=$1
    data=$2
    bss=$3
    flash=$((text + data))
    ram=$((data + bss))
    echo "$name: flash $flash / $limit bytes, RAM $ram bytes (text $text, data $data, bss $bss)"
    if [ "$flash" -gt "$limit" ]; then
        echo "error: $name image exceeds the application size limit" >&2
        exit 1
    fi
    sha256sum "$hex"
}

build_variant uno atmega328p BOARD_UNO 32256
build_variant nano atmega328p BOARD_NANO 30720
build_variant mega atmega2560 BOARD_MEGA 253952
