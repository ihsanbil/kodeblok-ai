# EduBlockFirmata firmware

Firmata-compatible firmware for Arduino Uno, Nano and Mega 2560, written from
scratch in one C file (`edublock_firmata.c`) with bare-metal avr-gcc +
avr-libc only. It is based on the Firmata protocol facts and the
ATmega328P/ATmega2560 datasheets. No StandardFirmata or Arduino core code is
copied or bundled (that code is LGPL-2.1-or-later, outside this repository's
allowed license list, with no owner exception approved), so this firmware is
EduBlock's own MIT-licensed implementation
(`src/assets/arduino/LICENSE.txt`).

**Status: not yet tested on a real board.** It compiles warning-free with
`-Wall -Wextra`; flashing, the serial handshake, PWM/servo timing and I2C
still need verification on physical hardware.

## Build

Requires avr-gcc + avr-libc (developed with avr-gcc 7.3). One source file,
three variants selected by a board define; `F_CPU` is 16 MHz for all:

```sh
firmware/arduino/build.sh
```

This compiles `-DBOARD_UNO` / `-DBOARD_NANO` (ATmega328P) and `-DBOARD_MEGA`
(ATmega2560), writes Intel HEX application images (no bootloader) to
`src/assets/arduino/edublock-firmata-{uno,nano,mega}.hex`, checks each image
against the board's application size limit, and prints flash/RAM size plus
sha256 per variant.

Measured 2026-12-21 with avr-gcc 7.3.0:

| Variant | Flash | Limit | RAM |
| --- | --- | --- | --- |
| Uno | 6916 B | 32256 B | 568 B |
| Nano | 6924 B | 30720 B | 580 B |
| Mega | 7988 B | 253952 B | 760 B |

## Design

- UART 57600 baud 8N1 with interrupt-driven RX/TX ring buffers (128 bytes
  each). UBRR=34 with U2X gives 57142 baud (-0.8% error), closer than normal
  mode (58823 baud, +2.1%).
- Parser resynchronizes on status bytes: a status byte inside a sysex or in
  the middle of a short message aborts that message and is processed itself.
  Unknown messages and oversized sysex (buffer limit 64 bytes including the
  command byte) are ignored safely.
- ADC: 10-bit, AVcc reference, prescaler 128 (125 kHz). Analog reports are
  sent every sampling interval (default 19 ms) for channels whose reporting
  is enabled and whose pin is in analog mode. Enabling analog reporting also
  switches the pin to analog mode (unless it is an I2C pin) and sends one
  report immediately.
- Digital reporting is polled in the main loop; a port report is sent when
  the masked input/pull-up value changes and once when reporting is enabled.
  UART pins 0/1 never take part.
- Pins 0/1 belong to the UART: their capability is reported (input/output)
  so pin numbering stays aligned, but the firmware refuses to change their
  mode or write to them. The host should not offer them.
- Convenience behavior hosts rely on: analog write to a PWM pin switches it
  to PWM mode if needed; digital write of 1 to an input pin enables its
  pull-up (writing 0 disables it).
- System reset (`0xFF`) returns all pins to input, detaches servos, disables
  reporting and I2C, restores the 19 ms sampling interval, then re-sends the
  version and firmware reports, like at startup.
- The watchdog is not enabled (it is explicitly disabled at startup in case
  a bootloader left it on). Tone is not supported.

## Timer allocation

PWM timers run fast-PWM with prescaler 64 (about 977 Hz), so PWM never
disturbs the sampling clock:

| Timer | Uno/Nano | Mega |
| --- | --- | --- |
| Timer0 | PWM pins 5, 6 + millis (1.024 ms overflow) | PWM pins 4, 13 + millis |
| Timer1 | PWM pins 9, 10, or servo | PWM pins 11, 12 |
| Timer2 | PWM pins 3, 11 | PWM pins 9, 10 |
| Timer3 | - | PWM pins 2, 3, 5 |
| Timer4 | - | PWM pins 6, 7, 8 |
| Timer5 | - | PWM pins 44, 45, 46, or servo |

Servos are driven by a compare interrupt (CTC, prescaler 8, 0.5 us tick):
pulses are sequenced one servo at a time inside a 20 ms frame (50 Hz), up to
12 servos on any digital pin. The servo timer is Timer1 on Uno/Nano and
Timer5 on Mega. While at least one servo is attached, PWM on that timer's
pins (Uno/Nano 9, 10; Mega 44, 45, 46) is unavailable: duty values are stored
and re-applied when the last servo is detached. This is the same trade-off
as the Arduino Servo library. If the total pulse time exceeds 20 ms (many
servos at wide angles), the frame stretches and the refresh rate drops;
pulses stay correct.

Servo configuration (`0x70`) attaches with the given min/max pulse widths;
a 0 min or max means the defaults 544/2400 us. A newly attached servo starts
at 1500 us (clamped to its range). Analog write values 0-180 are angles
mapped onto the configured pulse range; values above 180 are treated as
pulse width in microseconds, clamped to the range. Changing a servo pin to
another mode detaches it.

## Pin map

- **Uno**: digital 0-13, analog A0-A5 on pins 14-19 (channels 0-5),
  PWM 3, 5, 6, 9, 10, 11, I2C SDA/SCL on A4/A5 (pins 18/19).
- **Nano**: like Uno, plus A6/A7 on pins 20/21 (channels 6/7, analog only,
  no digital/PWM/servo/pull-up).
- **Mega**: digital 0-53, analog A0-A15 on pins 54-69 (channels 0-15),
  PWM 2-13 and 44, 45, 46, I2C SDA/SCL on pins 20/21.

Capability responses report, per pin, mode/resolution pairs (input 1,
output 1, analog 10, PWM 8, servo 14, I2C 1, input pull-up 1) terminated by
`0x7F`. Analog mapping reports the ADC channel or 127. Pin state reports the
mode plus the current level (digital), duty (PWM), last written value
(servo) or last ADC reading (analog).

## Protocol subset

Implemented (Firmata 2.5 subset, 57600 8N1):

- Startup and on query: report version `F9 02 05`; firmware sysex `0x79`
  with version 1.0 and the name `EduBlockFirmata` as 7-bit pairs.
- Queries: `F9` version, sysex `0x79` firmware, `0x6B` capability (reply
  `0x6C`), `0x69` analog mapping (reply `0x6A`), `0x6D` pin state (reply
  `0x6E`), `0x7A` sampling interval, `0xFF` system reset.
- Pin mode `F4` pin mode: 0 input, 1 output, 2 analog, 3 PWM, 4 servo,
  6 I2C, 11 input pull-up. Unsupported mode/pin combinations are ignored.
- Digital write per pin `F5`, digital port write `0x90|port`, digital
  reporting `0xD0|port` on/off with change reports `0x90|port`.
- Analog reporting `0xC0|channel` on/off, reports `0xE0|channel`.
- Analog write `0xE0|pin` (pins 0-15) and extended analog sysex `0x6F`
  (any pin): PWM duty 0-255 or servo angle/pulse as described above.
- Servo config sysex `0x70`.
- I2C: config sysex `0x78` (delay in microseconds, applied between the
  register write and the read when no repeated start is requested, capped
  at 10 ms), request sysex `0x76` (7-bit address; control byte bits 3-4 =
  write / read once / read continuously / stop reading, bit 6 = repeated
  start), reply sysex `0x77` (address, register byte, data as 7-bit pairs).
  Read requests take one data pair (byte count) or two (register, count);
  registers above 255 are sent as two bytes, high byte first. Continuous
  reads are supported for up to 4 address+register pairs, polled once per
  sampling interval. A read that gets no ACK still returns a reply with
  zero data bytes so the host never hangs. TWI master at 100 kHz with
  internal pull-ups enabled (weak; most sensor modules provide their own)
  and a 100 ms timeout per bus phase so a stuck bus cannot hang the board.
  An I2C request before any config enables I2C with zero delay. Setting an
  SDA/SCL pin to a non-I2C mode disables I2C and stops continuous reads.
- String sysex `0x71` from the host is accepted and ignored.

## Honest limits

- Not yet tested on a real board (see status above). Timing values are
  calculated from the datasheet, not measured.
- No tone, no stepper/encoder/one-wire/serial pin modes, no 10-bit I2C
  addressing, no I2C slave mode.
- PWM on the servo timer's pins is paused while any servo is attached
  (Uno/Nano 9, 10; Mega 44, 45, 46).
- At most 12 servos and 4 continuous I2C reads; extra requests are ignored.
- Sysex messages are limited to 64 bytes (I2C writes up to 30 data bytes
  per request, reads up to 32 bytes per reply).
- Digital inputs are polled without debouncing; a bouncing contact reports
  every change.
- The I2C config delay is approximate (busy loop) and capped at 10 ms.
- Firmware version is 1.0; bump it in `send_firmware()` whenever the
  protocol behavior changes.
