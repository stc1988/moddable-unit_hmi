# Faces Keyboard3

Include `src/drivers/faces/keyboard3/manifest.json`. The [Keyboard3](https://docs.m5stack.com/en/faces/Faces_Keyboard3)
uses the shared [Bottom3 wiring, LEDs and interrupt](gamepad3.md#bottom3-lights-and-panel-interrupts).
It checks for model 0x02 at register 0xD0, address 0x08 at 100 kHz.

## Normal mode

```ts
import Keyboard3 from "faces/keyboard3";

const keyboard = new Keyboard3({
	interrupt: {},
	leds: {},
	onSample(this: Keyboard3) {
		const event = this.sample();
		if (event && "key" in event) trace(`${event.code} ${event.key}\n`);
	},
});
// Read once after opening to handle an already asserted IRQ.
const initial = keyboard.sample();
// Call keyboard.close() when finished.
```

The constructor restores normal mode if needed. Each `read()` consumes one event as
`{ code, key }`. The code is the firmware byte. Printable ASCII is returned literally.
Special keys include `Backspace`, `Enter`, `Tab`, `Escape`, `Delete`, navigation keys such as
`ArrowLeft`, and combinations such as `Alt+Q`. Unknown codes produce `Unidentified`.
The driver ignores 0x00 and the unmapped sentinel 0xFF. Enter consumes the trailing LF
on the same interrupt. `sample()` adds `time` in milliseconds. Both methods return
`undefined` when idle. To poll, omit `interrupt` and call `sample()` directly so that
repeated identical keystrokes are preserved.

## Direct mode

```ts
keyboard.configure({ mode: "direct" });
const event = keyboard.sample();
if (event && "keys" in event) trace(JSON.stringify(event.keys));
keyboard.configure({ mode: "normal" });
```

Read `configuration.mode` to check the current mode. Direct mode reports the physical
keys held in a single frame, including modifiers, e.g. `{ keys: ["Q", "Fn"] }`.
A release of all keys produces an empty array. Empty heartbeat frames produce no sample.
Invalid length or checksum throws. The 10-byte frame is read from register 0x00.
Injected buses must provide `readUint8`, `writeUint8`, `readBuffer` and `close`.

The [example](../../examples/faces/keyboard3) uses normal mode. The implementation follows
[M5Faces Keyboard3](https://github.com/m5stack/M5Faces/blob/main/src/M5Faces_Keyboard3.cpp)
and [M5FacesBase](https://github.com/m5stack/M5Faces/blob/main/src/M5FacesBase.cpp).
Validated with mock IO only. Direct-mode IRQ timing needs hardware verification.
