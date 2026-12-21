# EduBlockFirmata images

Prebuilt Firmata-compatible firmware for Arduino boards, written from scratch
for EduBlock (bare-metal avr-gcc + avr-libc). No StandardFirmata or Arduino
core code is bundled; see `LICENSE.txt` (MIT) in this folder.

| File | Board | MCU |
| --- | --- | --- |
| `edublock-firmata-uno.hex` | Arduino Uno | ATmega328P |
| `edublock-firmata-nano.hex` | Arduino Nano | ATmega328P |
| `edublock-firmata-mega.hex` | Arduino Mega 2560 | ATmega2560 |

These are Intel HEX application images only; they do not contain or replace
the board bootloader.

## Source and rebuild

Source: `firmware/arduino/edublock_firmata.c` in this repository.
Rebuild all three images (requires avr-gcc + avr-libc) with:

```sh
firmware/arduino/build.sh
```

The script writes the `.hex` files into this folder and prints the flash/RAM
size and sha256 of each image.

## Protocol subset

Firmata 2.5 subset at 57600 baud 8N1: version/firmware report, capability,
analog mapping and pin state queries, sampling interval, system reset, pin
modes (input, output, analog, PWM, servo, I2C, input pull-up), digital
pin/port write and port reporting, analog reporting (10-bit ADC, AVcc
reference), PWM and servo analog write (including extended analog), servo
configuration, and I2C master write/read-once/read-continuously/stop.
Tone is not supported. Full design notes and honest limits:
`firmware/arduino/README.md`.

## Status

Not yet tested on a real board. The images compile warning-free with
`-Wall -Wextra` and were checked as valid Intel HEX, but flashing, serial
handshake, PWM/servo timing and I2C still need verification on physical
Uno/Nano/Mega hardware before this is offered to students.
