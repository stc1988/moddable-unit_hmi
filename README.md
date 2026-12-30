# moddable-unit_hmi

## Supported Drivers

| Product                    | Category | Interface         | Documentation                                                                                        | Features                                                                   |
| -------------------------- | -------- | ----------------- | ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| M5Stack Unit 8Angle        | Unit     | I2C               | [Driver](docs/unit/8angle.md) / [M5Stack](https://docs.m5stack.com/en/unit/8Angle)                   | • 8 potentiometers<br>• Toggle switch<br>• 9 RGB LEDs                      |
| M5Stack Unit 8Encoder      | Unit     | I2C               | [Driver](docs/unit/8encoder.md) / [M5Stack](https://docs.m5stack.com/en/unit/8Encoder)               | • 8 rotary encoders<br>• 8 push buttons<br>• Toggle switch<br>• 9 RGB LEDs |
| M5Stack Unit Angle         | Unit     | Analog            | [Driver](docs/unit/angle.md) / [M5Stack](https://docs.m5stack.com/ja/unit/angle)                     | • 10 kΩ rotary potentiometer                                               |
| M5Stack Unit ByteButton    | Unit     | I2C               | [Driver](docs/unit/bytebutton.md) / [M5Stack](https://docs.m5stack.com/ja/unit/Unit%20ByteButton)    | • 8 capacitive buttons<br>• 9 RGB LEDs                                     |
| M5Stack Unit ByteSwitch    | Unit     | I2C               | [Driver](docs/unit/byteswitch.md) / [M5Stack](https://docs.m5stack.com/en/unit/Unit%20ByteSwitch)    | • 8 toggle switches<br>• 9 RGB LEDs                                        |
| M5Stack Unit Encoder       | Unit     | I2C               | [Driver](docs/unit/encoder.md) / [M5Stack](https://docs.m5stack.com/en/unit/encoder)                 | • Rotary encoder<br>• Push button<br>• 2 RGB LEDs                          |
| M5Stack Unit Fader         | Unit     | Analog / NeoPixel | [Driver](docs/unit/fader.md) / [M5Stack](https://docs.m5stack.com/ja/unit/fader)                     | • 35 mm slider<br>• 14x SK6812 RGB LEDs                                    |
| M5Stack Unit Joystick v1.1 | Unit     | I2C               | [Driver](docs/unit/joystick.md) / [M5Stack](https://docs.m5stack.com/ja/unit/joystick_1.1)           | • Joystick (X/Y)<br>• Button                                               |
| M5Stack Unit JoyStick2     | Unit     | I2C               | [Driver](docs/unit/joystick2.md) / [M5Stack](https://docs.m5stack.com/ja/unit/Unit-JoyStick2)        | • Hall-effect joystick (X/Y)<br>• Button<br>• RGB LED                      |
| M5Stack Unit Scroll        | Unit     | I2C               | [Driver](docs/unit/scroll.md) / [M5Stack](https://docs.m5stack.com/ja/unit/UNIT-Scroll)              | • Rotary encoder<br>• Button<br>• RGB LED                                  |
| M5Stack Faces Calculator3  | Faces    | I2C               | [Driver](docs/faces/calculator3.md) / [M5Stack](https://docs.m5stack.com/en/faces/Faces_Calculator3) | Calculator keypad, IRQ and Bottom3 RGB LEDs                                |
| M5Stack Faces Keyboard3    | Faces    | I2C               | [Driver](docs/faces/keyboard3.md) / [M5Stack](https://docs.m5stack.com/en/faces/Faces_Keyboard3)     | QWERTY keys, Direct mode, IRQ and Bottom3 RGB LEDs                         |
| M5Stack Faces Gamepad3     | Faces    | I2C               | [Driver](docs/faces/gamepad3.md) / [M5Stack](https://docs.m5stack.com/en/faces/Faces_Gamepad3)       | D-pad, A/B, Select, Start, IRQ and 10 Bottom3 RGB LEDs                     |
| M5Stack HAT Mini JoyC      | HAT      | I2C               | [Driver](docs/hat/mini-joyc.md) / [M5Stack](https://docs.m5stack.com/en/hat/MiniJoyC)                | • Joystick (X/Y)<br>• Button<br>• RGB LED<br>• Battery                     |

## Setup

The examples target Moddable SDK 10.5.0. The shared host explicitly includes Digital IO because the ESP32
Analog IO implementation needs `digitalbank.h` when building for CoreS3.

Build and install the shared mod host from the `examples` directory. Use the target that matches the product category:

```sh
cd examples

# Unit and Faces products
mcconfig -d -m -p esp32/m5stack_cores3 -t build
mcconfig -d -m -p esp32/m5stack_cores3 -t deploy

# HAT products
mcconfig -d -m -p esp32/m5stick_cplus -t deploy
```

The Faces mods control Bottom3 LEDs through the panel’s `leds` collection. The shared Host supplies native
NeoPixel support. An [optional Host provider](docs/faces/gamepad3.md#host-provider) is available
for applications that need to open the strip independently of a panel.

Then build and run an example as a mod. Unit products use the CoreS3 target, while HAT products use the M5StickC Plus target:

```sh
cd unit/fader
mcrun -dl -m -p esp32/m5stack_cores3

cd ../../hat/mini-joyc
mcrun -dl -m -p esp32/m5stick_cplus
```

## Examples

- [CoreS3 power monitor](examples/cores3-power) — standalone Host for DinBase and Faces Bottom3.

- [Unit 8Angle](examples/unit/8angle) — reports eight potentiometers and the toggle switch with RGB feedback.
- [Unit 8Encoder](examples/unit/8encoder) — reports eight rotary encoders, push buttons, and the toggle switch with RGB feedback.
- [Unit Angle](examples/unit/angle) — reports the raw ADC value and normalized knob position.
- [Unit ByteButton](examples/unit/bytebutton) — reports eight-button changes and provides RGB feedback.
- [Unit ByteSwitch](examples/unit/byteswitch) — reports eight-switch changes and provides RGB feedback.
- [Unit Encoder](examples/unit/encoder) — reports encoder and push-button changes and controls both RGB LEDs.
- [Unit Fader](examples/unit/fader) — reads the slider and displays its position on the 14 RGB LEDs.
- [Unit Joystick v1.1](examples/unit/joystick) — reports joystick and button changes over I2C.
- [Unit JoyStick2](examples/unit/joystick2) — reports joystick and button changes and controls its RGB LED.
- [Unit Scroll](examples/unit/scroll) — reports encoder and button changes and controls its RGB LED.
- [Faces Calculator3](examples/faces/calculator3) — logs keys and lights the pixel matching each digit.
- [Faces Keyboard3](examples/faces/keyboard3) — logs characters and extended key codes with LED feedback.
- [Faces Gamepad3](examples/faces/gamepad3) — lights the Bottom3 LEDs on button interrupts.
- [M5Stack HAT Mini JoyC](examples/hat/mini-joyc) — reports joystick and button changes and toggles its RGB LED.

## Sensor API

All drivers share `sample()`, `configure(options)`, `configuration`, `target`, `close()`, and `[Symbol.dispose]`.
Samples include a capture timestamp. Standard IO and product wiring are used by default; inject replacements when needed:

```ts
import Encoder from "unit/encoder";
import watchInput from "hmi/watch";

const encoder = new Encoder({});
const watcher = watchInput(encoder, {
	onChanged({ value, pressed }) {
		trace(`value=${value}, pressed=${pressed}\n`);
	},
});
// watcher.close(); encoder.close(); // when finished
```

Use the optional [watchInput helper](docs/watch.md) for polling, deadband, change notifications, and cleanup.
Custom application loops can still call `sample()` directly. The previous driver callback/polling API has been removed; see the
[architecture and migration guide](docs/architecture.md) for breaking changes. Device-specific register operations and
RGB [LED objects](docs/led.md) extend the common sensor API.

Encoder, 8Encoder and Scroll default to resetting their counters on open. For example,
`new Encoder({ resetOnOpen: false })` skips the reset command while still selecting pulse mode and clearing LEDs.

### Upgrading existing applications

| Task                   | Recommended API                                                        |
| ---------------------- | ---------------------------------------------------------------------- |
| Capture an input       | `input.sample()` on every product, `input.readRaw()` for ADC counts    |
| Set and inspect a mode | `input.configure({ mode })` and `input.configuration.mode` on Encoder  |
| Set a color            | `input.led.color`, `input.leds.get(index).color` or `input.leds.color` |
| Read hardware color    | `input.readLed(...)` on devices that support readback                  |
| Monitor input          | `watchInput(input, options)` from `hmi/watch`                          |

See [removed settings accessors](docs/architecture.md#settings-migration), [input changes](docs/architecture.md#migration-from-the-polling-api)
and [LED migration](docs/led.md#migration). The LED getters return the requested color before brightness scaling.

## Development

Install the development dependencies, then format, lint, and type-check the project:

```sh
npm install
npm run format
npm run lint
npm run typecheck
```

`npm run check` runs Biome, the TypeScript type checker, and headless regression tests.
The Node test suite compiles the project once and resolves the emitted modules through the TypeScript path mappings.
Run an individual file with `node --test tests/watch.mjs`. Import new test files from `tests/suite.mjs`.
Check shared lifecycle and sampling contracts in `tests/core.mjs`. Keep product integration and IO fault injection
in `tests/peripherals.mjs`. See [driver lint rules](docs/architecture.md#driver-lint-rules) for static checks.
Use independent expected values for bus settings and register bytes. Choose asymmetric byte patterns to catch
byte-order errors and check intermediate brightness levels to exercise rounding.

## Releases

Maintainers create releases from the default branch with the **Create GitHub Release** workflow. Enter an
npm-compatible version without the `v` prefix (for example, `1.1.0`). The workflow updates the package version, creates
and pushes the release commit and `v<version>` tag, and publishes a GitHub Release with generated release notes.

## License

MIT
