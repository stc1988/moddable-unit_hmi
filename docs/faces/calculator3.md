# Faces Calculator3

Include `src/drivers/faces/calculator3/manifest.json`. The [Calculator3](https://docs.m5stack.com/en/faces/Faces_Calculator3)
uses the shared [Bottom3 wiring, LEDs and interrupt](gamepad3.md#bottom3-lights-and-panel-interrupts).
It checks for model 0x01 at register 0xD0, address 0x08 at 100 kHz.

```ts
import Calculator3 from "faces/calculator3";

const keypad = new Calculator3({
	interrupt: {},
	leds: {},
	onSample(this: Calculator3) {
		const event = this.sample();
		if (event) trace(`${event.key}\n`);
	},
});
const initial = keypad.sample(); // Consume any pending key at startup.
// Call keypad.close() when finished.
```

Each `read()` consumes one event from register 0x00 and returns `{ code, key }`.
`sample()` adds a host timestamp in milliseconds. Both return `undefined` when idle.
Omit `interrupt` to poll directly. Read each event even if the preceding key was identical.
Injected buses must provide `readUint8` and `close`.

Digits and printable operators are returned literally, e.g. `{ code: 43, key: "+" }`.
Backspace (8) and Enter (13) use the names `Backspace` and `Enter`. Enter consumes
the trailing LF on the same interrupt. The application handles arithmetic and display.
The [example](../../examples/faces/calculator3) lights one of the ten Bottom3 pixels for
each digit and lights the strip green for other keys.

The implementation follows [M5Faces Calculator3](https://github.com/m5stack/M5Faces/blob/main/src/M5Faces_Calculator3.cpp)
and [M5FacesBase](https://github.com/m5stack/M5Faces/blob/main/src/M5FacesBase.cpp).
Validated with mock IO only.
