# ADR-0015: Arduino Uno, Nano and Mega live over Firmata, with EduBlock's own firmware

- Status: Accepted (owner ordered Arduino Uno/Nano/Mega connection on 2026-12-21, after the
  micro:bit, ESP and Pico connections went live; the whole project must be doable inside EduBlock,
  without Arduino IDE, VS Code, or installing libraries)
- Date: 2026-12-21

## Context

Uno, Nano and Mega are AVR C++ boards: there is no MicroPython for them, and compiling a sketch
needs avr-gcc. The options inside a browser, without a server:

1. **Firmata live.** A small firmware on the board speaks the Firmata protocol over Web Serial; the
   block program keeps running in the browser (the existing JS runtime) and pin writes/reads are
   mirrored to the board. Run is instant, no compile. Honest limits: the program does **not** keep
   running by itself when the cable is unplugged, so there is no Save to board equivalent, and
   Firmata has no tone command.
2. **Arduino C++ generator + Download .ino.** The blocks become a sketch the student can read in an
   Arduino tab and download. That is a legacy exit for a teacher with Arduino IDE, never the path
   students are directed to, and on its own it does not run anything on the board.
3. **Compile in the browser (avr-gcc WASM).** Heavy, slow to load, and its licensing and size were
   not proven light and clean. Not a prerequisite; may be revisited as its own spike.

Licensing decided the firmware. StandardFirmata, the Arduino AVR core, Servo and Wire are all
**LGPL-2.1-or-later**. LGPL is not in the allowed-license list in AGENTS.md (MIT, Apache-2.0, BSD,
ISC, OFL, CC0; GPL/AGPL need the owner's approval), and no exception has been approved. Bundling a
compiled StandardFirmata hex would therefore be bundling outside policy, however complete the
LGPL §6 source package was. ConfigurableFirmata is LGPL too, and its stepper feature pulls in
GPL AccelStepper. The Firmata protocol specification repository carries no license, so its text
is not copied; implementing the wire format for interoperability is what the MIT-licensed host
clients do.

## Decision

1. **Firmata live is the Arduino path (option 1), plus the C++ generator as a reading/download
   exit (option 2).** No compile server, no avr-gcc WASM in this stage.
2. **EduBlock's own Firmata-compatible firmware, MIT, bare-metal.** `firmware/arduino/` holds one
   C source written from the protocol facts and the ATmega datasheets, compiled with avr-gcc +
   avr-libc (BSD) only, no Arduino core. Three images (Uno, Nano, Mega) are self-hosted in
   `src/assets/arduino/` with the license beside them, size and SHA-256 pinned in
   `src/hardware/arduino-flash.ts` and checked before anything is written, credited in
   Help → About. `firmware/arduino/build.sh` rebuilds them. Subset: version/firmware/capability/
   analog-mapping/pin-state queries, pin modes (input, output, pull-up, analog, PWM, servo, I2C),
   digital and analog reporting, PWM, servo, I2C write/read-once, string sysex. No tone (Firmata
   has none; the tone block sounds in the browser and is reported as not running on the board),
   no PWM frequency change.
3. **Install from the browser over STK500, backup first.** "Install board program" flashes the
   firmware through the board's own bootloader: STK500v1 for Uno (115200) and Nano (115200, then
   57600 for the old bootloader), STK500v2 for Mega (115200). The chip signature must match the
   chosen board before anything is read or written. The application flash is read back first and
   handed to the student as an `arduino-backup-<date>.hex` file; if the backup cannot be read or
   saved, nothing is written. Writing never touches the bootloader area (image size is capped at
   the board's application limit and the HEX parser refuses records beyond it), and the write is
   verified by read-back before the board is asked to answer Firmata. A confirmation modal says
   this in child-friendly words first, including that the old program is replaced.
4. **Honest Connect.** Connect opens the port at 57600, waits out the bootloader, and asks for the
   Firmata version, firmware name, capability and analog mapping. A board that answers is
   connected and reporting starts. A board that only prints, or stays silent, is needs-firmware:
   Run is refused with a message that names the Install button. Capability pin counts are shown as
   what they are, never as proof of which board it is.
5. **Live semantics are explicit.** The program runs in the browser; the simulator drawing and the
   component bench follow the real pins through the runtime's live-board sink. Stop and Disconnect
   return outputs to a safe state, because a Firmata board otherwise keeps driving its last pin
   values. The note under the buttons says the program runs while the cable stays plugged in.
   There is no Save to board for Arduino; Download .ino is the persistent-program exit.
6. **Mega joins Uno/Nano.** The profile and pin metadata already existed; ROADMAP R5.2/R5.3 and
   HARDWARE.md now name all three boards.

## Consequences

- Students can install the board program, connect, run blocks on real Uno/Nano/Mega pins, read
  sensors, drive PWM and servos, and see serial lines, all inside EduBlock.
- Unplugging the cable stops the program. A program that must run by itself needs the .ino exit
  today; a browser compiler or a compile server would be a separate decision.
- The firmware is new code that has **not yet been tested on a real board**; it is labeled as such
  until the owner runs the HARDWARE.md §6 checklist on Uno/Nano/Mega hardware. The STK500 and
  Firmata drivers are unit-tested with fake transports.
- If the owner later approves an LGPL exception, StandardFirmata could replace the own firmware
  behind the same host driver; nothing in the UI depends on which firmware answers.
