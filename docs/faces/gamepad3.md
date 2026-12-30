# Faces Gamepad3

Mount [Gamepad3](https://docs.m5stack.com/en/faces/Faces_Gamepad3) on [Bottom3](https://docs.m5stack.com/en/faces/Faces_Bottom3).
Include only `src/drivers/faces/gamepad3/manifest.json`. It includes the shared
`faces/bottom3` manifest, which brings in `hmi/smbus`. The Bottom3 base class uses
`device.i2c.internal` (CoreS3 SDA 12, SCL 11), defaults to address 0x08 at 100 kHz,
and checks the panel model at register 0xD0. Gamepad3 expects 0x03.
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
See the [CoreS3 example](../../examples/faces/gamepad3) for change notifications without an interrupt.
