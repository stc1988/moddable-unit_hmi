# Faces Gamepad3

Mount [Gamepad3](https://docs.m5stack.com/en/faces/Faces_Gamepad3) on [Bottom3](https://docs.m5stack.com/en/faces/Faces_Bottom3).
Include `src/drivers/faces/gamepad3/manifest.json`. It includes the shared
`faces/bottom3` manifest, which brings in `hmi/smbus`. The Bottom3 base class uses
`device.i2c.internal` when available and falls back to `device.i2c.default` otherwise.
It defaults to address 0x08 at 100 kHz
and checks the panel model at register 0xD0. Gamepad3 expects 0x03.

| SDK target           | I2C provider | SDA | SCL |
| -------------------- | ------------ | --- | --- |
| esp32/m5stack        | default      | 21  | 22  |
| esp32/m5stack_fire   | default      | 21  | 22  |
| esp32/m5stack_core2  | internal     | 21  | 22  |
| esp32/m5stack_cores3 | internal     | 12  | 11  |

The shared example host supplies the native `neopixel` module. Standalone applications must include
`$(MODULES)/drivers/neopixel/manifest.json` in the host manifest too.
Override wiring or IO with `sensor` as described in [the architecture](../architecture.md).

```ts
import Gamepad3 from "faces/gamepad3";

using pad = new Gamepad3({});
const { buttons, time } = pad.sample();
if (buttons & Gamepad3.A) trace(`A pressed at ${time}\n`);
```

`read()` returns `{ buttons }`. Bits 0–7 are UP, DOWN, LEFT, RIGHT, A, B, SELECT and START.
A set bit means pressed. Following [M5Faces](https://github.com/m5stack/M5Faces/blob/main/src/M5Faces_Gamepad3.cpp),
polling treats a zero byte at register 0x00 as stale and keeps the last state (initially released).
This cannot distinguish all eight buttons pressed together. The sample time records the poll.

## Host provider

The [Gamepad3 mod](../../examples/faces/gamepad3) uses `new Gamepad3({ leds: {} })`.
The panel owns `pad.leds` and closes it with `pad.close()`. This requires only native NeoPixel
support for the strip. The shared examples Host does not register a Bottom3 provider.

To open the strip independently, include `src/drivers/faces/bottom3/host/manifest.json`
in the Host and redeploy it. Mods cannot preload provider configuration or include native drivers.
On Basic, Fire, Core2 and CoreS3 the SDK preloads `config/bottom3` before freezing the
built-in provider. It preserves existing LED constructors, including Fire's `Default`.
Registration does not access GPIO or I2C. A mod can open the strip directly even without
a Gamepad3 attached.

```js
const leds = new device.peripheral.led.Bottom3({});
leds.color = { r: 0, g: 24, b: 12 };
leds.get(0).color = { r: 32, g: 0, b: 0 };
// Call leds.close() when finished.
```

The provider accepts the same `route`, `pin` and `io` options as the panel's `leds` option.
Choose one owner per strip. Omit the panel's `leds` option when opening the strip directly.

## Bottom3 lights and panel interrupts

Both features are opt-in. The adapter matches the SDK provider's I2C pin pairs above, independently
of sensor overrides. On other boards supply explicit pins. Set the physical S1 switch to match
the LED route. G15 and G25 are [Bottom3 schematic](https://m5stack-doc.oss-cn-shenzhen.aliyuncs.com/1273/A168_Faces_Bottom3_Sche.pdf)
net names. The host GPIO numbers vary.

| Host         | IRQ | G15 route | G25 route | Default route |
| ------------ | --- | --------- | --------- | ------------- |
| Basic / Fire | 35  | 15        | 25        | G15           |
| Core2        | 35  | 2         | 25        | G25           |
| CoreS3       | 10  | 13        | 5         | G25           |

The defaults avoid the speaker on Basic/Fire and I2S output on Core2/CoreS3.
Use `leds: { route: "G15" }` or `leds: { route: "G25" }` for the other switch position.
An explicit `leds.pin` takes precedence. Avoid using another peripheral on the same pin.
The switch position cannot be detected in software.

```ts
import Gamepad3 from "faces/gamepad3";

const pad = new Gamepad3({
	leds: {},
	interrupt: {},
	onSample(this: Gamepad3) {
		const { buttons } = this.sample();
		trace(`buttons=${buttons}\n`);
	},
});
pad.sample(); // Consume a pending input if IRQ was already low at startup.
if (pad.leds) pad.leds.get(0).color = { r: 0, g: 16, b: 0 };
// Call pad.close() when finished.
```

The panel pulls IRQ low when button data is ready. Read `sample()` or `read()` in the callback
to acknowledge it. With IRQ enabled, `dataReady` reflects the active-low line. While high,
reads return the last buttons without accessing I2C. While low, even a zero byte is valid.
Without IRQ, `dataReady` is undefined. `configuration.interrupt` reports whether IRQ is enabled.
Supply `interrupt.pin` or `interrupt.io` to override the pin or Digital constructor.
The ten SK6812 pixels use the shared [LED API](../led.md) and support `leds.io` injection.
See the [example](../../examples/faces/gamepad3) for press and release handling.
