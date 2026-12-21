# ADR-0011: Guided components and wiring

- Status: Accepted
- Date: 2026-12-21
- Owner decision: IHSAN approved the eight design decisions for this feature on 2026-12-21.

## Context

Students can already write pin programs and run them in the simulator. For example, an ESP8266 program can read
analog pin A0 in a `forever` loop, write the value to the Console, and wait 500 ms. What is missing is the visible
connection between that program and the physical device the student has in mind: an MQ2 gas sensor on A0, an LED that
lights when a threshold is crossed, a relay that switches a low-voltage lamp, or a button that changes a reading.

The current Parts panel contains simulator controls, and extensions provide block categories for modules and kits.
Neither is a model of a connected component. There is no component instance in a project, no terminal or wiring
model, no pin-conflict check, no electrical validation, and no honest label that distinguishes a manually declared
component from a device identified through a protocol.

This decision records the product and architecture direction before implementation. Accepting this ADR does not mean
the feature exists. The current project format remains v3, ESP8266 remains simulator-only in EduBlock, and no
component detection or digital twin is available until the roadmap items that implement them are finished and tested.

## Decision

### 1. Guided wiring, not a free-form circuit editor

EduBlock will use **guided wiring**. A student chooses a component from a small curated catalog. EduBlock suggests a
suitable free pin, explains conflicts and risks in child-friendly language, places the component automatically, draws
labelled wires automatically, and shows the effect of the program in the simulator.

The MVP does not include a breadboard, free wire routing, component rotation, multi-selection, schematics, PCB design,
or general circuit simulation. EduBlock remains a board-programming studio for children and teachers, not a general
electronics simulator.

### 2. Components are instances and wiring; extensions remain block categories

A **component** is a device instance stored in the project: type, name, origin label, terminals, pin assignments,
settings, links to other components, and grid position. Examples are "MQ2 with AO on A0" and "red LED on D1".

An **extension** remains a data-only manifest under ADR-0009: a block category with simulator actions from the fixed
list. Extensions never run their own code. A component definition may refer to an extension that provides specialised
blocks, and a component card may insert existing pin blocks, but adding an extension manifest alone is not a component
and does not create wiring.

Existing servo, NeoPixel, ultrasonic, DHT, LCD, OLED, robot-motor, and kit extensions will be mapped onto the same
component cards in roadmap item R6.1. Old projects and blocks must keep opening during that transition.

### 3. Components panel and always-visible simulator bench

The student-facing panel is named **Components** in English and **Komponen** in Indonesian, replacing the Parts label
for this feature.

Component drawings live on a simulator **bench** that stays visible together with the Console on desktop. A student
must be able to see an MQ2 value in the Console and the LED changing at the same time. The Components panel holds the
list, gallery, pin picker, controls, warnings, and wiring checklist. On a phone, the bench, selected component card,
Console, and blocks are stacked or tabbed so that no drag interaction is required.

### 4. Small MVP catalog, maximum 12 components

The MVP catalog is limited to:

- external LED;
- relay;
- low-voltage lamp;
- active buzzer;
- passive buzzer;
- button;
- potentiometer;
- LDR;
- MQ2;
- PIR.

A project may contain at most 12 component instances in the MVP. Every catalog entry must have its own drawing, pin
rules, simulator control or output state, electrical limits, English and Indonesian text, an example, and tests before
it is shown as ready.

A mains lamp is **not** a children's catalog component. The teaching example is a low-voltage lamp switched through a
relay module. Relay use still requires a teacher warning. A GPIO pin never powers a relay coil, lamp, motor, or large
buzzer merely because the voltage looks compatible.

### 5. Pin metadata and explicit pin state are prerequisites

Guided wiring must not be built from pin names alone. Board profiles need physical pin metadata that is shared by the
block palette, extension pin arguments, pin picker, wiring validation, board drawing, and code generation. The
metadata includes a unique physical pad identity, aliases, roles, ADC details, input-only pins, pull-up and pull-down
support, boot or strapping requirements, shared functions, voltage and current limits, power and ground pads, and a
stable drawing anchor.

Aliases that name the same physical pin, such as D1 and GPIO5 on an ESP8266 board, are the same pin for conflict
checks. Repeated GND and 3V3 pads have distinct physical identities.

Runtime pin state must be explicit. Digital level, PWM duty and frequency, servo angle, tone frequency, analog raw
value and voltage, source, update time, and stale or unknown state are separate fields. They must not be mixed into
one ambiguous number. Start, Stop, board changes, and simulator inputs that force LOW or HIGH need defined behaviour
and regression tests.

### 6. Project format v4 for stored wiring

When component storage is implemented, the project format moves to **v4**. The new app reads v3 projects with an empty
component list and saves v4. Wiring is stored inside `project.json` in the `.kbk` file, not in a separate ZIP entry.
Autosave, export, import, examples, missions, and undo must carry components consistently.

An older app must reject a v4 project clearly instead of opening it and silently dropping the wiring on the next save.
Component data from files, local storage, examples, or cloud storage is untrusted input and is validated through the
same project entry point. Component data never contains executable code.

Until that implementation lands, the current format remains v3 and no wiring is stored.

### 7. Honest origin and state labels

Every component carries one origin label:

- **Detected**: identity is proven through a protocol.
- **Possible**: a protocol gives a clue, but the device type is not certain.
- **Chosen manually**: the student or teacher declared the component and its pins.

LEDs, lamps, relays, buzzers, buttons, potentiometers, LDRs, MQ2 sensors, and PIR sensors have no digital identity.
They are always **Chosen manually**, even when their value changes. An analog value on A0 does not prove that an MQ2 is
connected.

Component state also names its source: simulation, from the board, last known data, disconnected, or unknown. Stale
board data must not keep looking live after a cable is unplugged.

### 8. Manual simulator first; identity, I2C suggestions, and digital twin later

The order is:

1. pin metadata;
2. explicit pin state and project format v4;
3. guided components in the manual simulator;
4. mapping existing extensions onto component cards;
5. board identity checks;
6. user-confirmed I2C device suggestions;
7. a digital twin driven by versioned pin reports from a real board.

Board identity, I2C suggestions, and the digital twin depend on the live protocol work in roadmap items R4.1 and R4.2.
An I2C scan proves only that an address answered. It does not prove the device type, so scan results are suggestions
labelled **Possible** and are never added automatically when the address is ambiguous.

Probing must be safe. Scans run only when the student or teacher asks. EduBlock must not drive every pin in turn to
look for a DHT or similar device, because that could move a relay, sound a buzzer, or disturb a boot pin. UART devices
are listened to first; EduBlock does not send blind commands to an unknown device.

### 9. First proof boards

The first simulator proof is **ESP8266**: MQ2 on A0 and an LED on a digital pin, with the MQ2 voltage warning visible.
This does not claim ESP8266 upload or detection support. EduBlock cannot yet upload that program to a real ESP8266.

The first real-board proof is **ESP32**, because its Web Serial and MicroPython path already exists. Real-board claims
still require the hardware checklist on the owner's board. Other boards remain labelled "not yet tested on a real
board" until they are tested.

### 10. Electrical validation is part of the catalog

Each component definition carries supply voltage, maximum signal voltage, estimated current, active level, series
resistor or driver requirements, warm-up or settling time, possible detection method, variant uncertainty, and teacher
warnings.

Hard blocks include a signal that exceeds a pin or ADC limit without a declared divider or level shifter, output to an
input-only pin, use of a forbidden flash or system pin, two outputs on one pin, an LED without a series resistor, and a
mains lamp in the children's catalog. Strong warnings include boot and strapping pins, ESP32 ADC2 use while Wi-Fi is
active, current budgets, 5 V relay modules on 3.3 V logic, MQ2 warm-up, PIR settling time, ambiguous I2C addresses,
shared display pins, and unknown board or module variants.

The simulator may still let a student learn program logic with a wiring warning present, but EduBlock must not call
that wiring ready for a real board.

## Options considered

### Free-form circuit editor

Rejected for the MVP. It offers full flexibility, but it needs free placement, rotation, wire routing, a breadboard,
zoom, multi-selection, and circuit simulation. That work is hard on a phone and moves the focus away from programming
the board.

### Only add LED and MQ2 extensions

Rejected as the main solution. It is faster, but it provides no wiring, pin conflicts, labelled wires, electrical
validation, stored component instances, or consistent output state. Specialised blocks may still be added later through
extensions.

### Guess components from blocks

Accepted only as a suggestion that the student confirms. A block that reads A0 does not prove that the connected sensor
is an MQ2, so guessed components must never become the source of truth.

### Keep format v3 with an optional components field

Rejected. An older app would ignore the field and could silently lose the wiring when the project is saved again.
Format v4 makes the incompatibility explicit.

### Detect every connected component automatically

Rejected because it is not physically possible for passive and simple analog or digital components. The board sees a
voltage or logic level, not a device identity.

## Consequences

- Students see the relationship between sensor, program, and actuator as one system.
- Teachers get a wiring checklist and explicit voltage, current, boot-pin, and variant warnings before a physical
  circuit is powered.
- The catalog stays small enough for a classroom and a phone screen.
- Pin metadata and explicit pin state become shared foundations for the palette, extensions, simulator, validation,
  board drawing, and code generation. That foundation work must land before the visible component feature.
- Project format v4 requires migration and round-trip tests. Older apps will refuse new component projects clearly.
- Existing extensions need a later mapping onto component cards so EduBlock does not grow two competing catalogs.
- Detection claims stay limited to what a protocol can prove. Manual components remain manual.
- ESP8266 is the first simulator proof, not a claim of ESP8266 upload or detection. ESP32 is the first real-board
  proof, subject to physical testing.
- Mains electricity stays outside the children's component catalog.
