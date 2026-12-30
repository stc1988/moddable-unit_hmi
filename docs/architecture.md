# Driver architecture

Every product implements the ECMA-419 Base, Peripheral, and polled Sensor patterns described in the installed SDK's
`guides/implement419`. Product-specific registers, sample fields, LED protocols, calibration, and maintenance operations
extend that common surface. These extensions are not standardized ECMA-419 sensor classifications.

## Common core

`hmi/peripheral` owns the lifecycle shared by all products. Construction requires an options object, accepts immutable
options, and copies `target` only when present. Resource registration and lifecycle assertions are module functions;
internal state is held in module-private weak maps, never on the instance surface. Mutable registries and LED animation sets are allocated lazily at runtime so the preload image never contains collections
that must later be mutated. An active-instance set keeps opened
peripherals alive until explicitly closed. Successful `close()` releases resources in reverse registration order, closes
logical LEDs before their hardware, clears ownership, and is safe to repeat. It also attempts the remaining releases if
one release throws, then propagates the first error. `[Symbol.dispose]` aliases the same close method. All other driver
methods and configuration accessors reject use after close.

`hmi/smbus` extends this core with injected SMBus ownership. The optional `sensor` object overrides IO or wiring
individually. Missing IO uses `device.io.SMBus`; missing pins come from `device.i2c.default`, `device.i2c.hat` for MiniJoyC, or `device.i2c.internal` for Faces Bottom3. Bottom3 falls back to the default bus on boards without an internal bus entry.
Address and frequency retain their product defaults unless overridden. Other IO options are forwarded. A fully injected
connection does not access `device`, including MiniJoyC on a board with no HAT provider. Bus access and address helpers
remain internal module exports rather than instance methods.

`hmi/input/analog` defaults to `device.io.Analog` on GPIO 8 and allows partial `sensor` overrides. Fader additionally
defaults its LED output to SDK NeoPixel on GPIO 9, with partial `leds` overrides. These convenience defaults extend the
strict constructor-injection guide at the user's request; the common lifecycle and polled Sensor surface are unchanged.
An options object is still required, so use `new Encoder({})` to select defaults. The host must provide the omitted IO
and I2C wiring, or the caller must supply them. Board configuration is resolved only during construction, never preload.

Product constructors probe their hardware and initialize exposed runtime settings. A failure releases all resources
opened so far. Encoder, 8Encoder and Scroll issue their counter reset command unless the constructor receives `resetOnOpen: false`; RGB LEDs start black. ByteButton/ByteSwitch also restore
manual LED mode, brightness 255, black input-off colors, and white input-on colors without saving to flash. MiniJoyC
preserves persistent calibration as provisioning data. A successful analog read verifies the IO path, but cannot prove
that the expected passive potentiometer is physically connected.

The shared bus options type is `SMBusDeviceOptions` (formerly `SMBusPortOptions`). Angle and Fader export
their existing sample names as aliases of `AnalogSample`. The polled constructor accepts `onSample` for
compatibility. Handle synchronous errors with `try/catch` or pass `onError` to `watchInput`. The unused
driver constructor `onError` option has been removed from the types.

## Samples and configuration

`sample()` performs a fresh synchronous read and returns a new object, including host capture `time` in milliseconds
since the Unix epoch. SMBus products inherit this method from `SMBusDevice` and implement the typed `read()` that supplies the sample fields.
Analog products delegate sampling and normalization to `AnalogInput`. Their `readRaw()` returns only the ADC count.
Composite register reads are sequential. Keyboard3 and Calculator3 consume events. Their
`read()` and `sample()` return `undefined` when idle, preserving consecutive identical keystrokes
as separate events. Use the panel interrupt or poll directly, because `watchInput` filters equal samples.
Gamepad3 reports the last known button state between interrupts.

`configure(options)` modifies only recognized properties present at the root of its options object; missing values keep
their current setting and unknown options are ignored. Invalid recognized values throw. The options object is never
modified or retained. `configuration` returns a new report. Current extensions are Encoder and Keyboard3 `mode`, MiniJoyC `readMode`,
Fader `brightness`, and ByteButton/ByteSwitch `ledMode`. Existing setting accessors/methods delegate to this path.

Drivers default to polling. Faces panels can opt into falling-edge input notifications with
`interrupt: {}` and `onSample`. Bottom3 owns the digital input and optional NeoPixel strip.
The M5-Bus adapter resolves board pins independently of any sensor overrides. The callback runs
with the driver as `this` and reads the panel to acknowledge the interrupt. Closing the driver
disables notifications before releasing the input. Other drivers ignore `onSample`.
No driver creates a polling timer.

## Product extensions

`read()`, per-channel reads, encoder writes/resets, firmware queries, calibration, and RGB methods are explicit product
extensions. ByteButton and ByteSwitch share the BytePanel register protocol; their input-polarity and LED-map helpers are
module functions, not publicly callable instance internals. Register layouts stay in product implementations.

`setI2CAddress` programs the peripheral's address register without changing the current host IO connection. The caller
must close the instance and open another with the new `sensor.address` before further access. Hardware communication
settings are fixed at construction and cannot be changed through configure.

`hmi/led` is a logical LED convenience extension, not an ECMA-419 sensor or IO implementation. It supports synchronized
collections, colors, brightness, and a shared animation timer. Products own and close these objects before the underlying
hardware. Fader batches pixel updates through one flush per output. See [LED API](led.md).

## Settings migration

| Removed API                            | Write                       | Read                       |
| -------------------------------------- | --------------------------- | -------------------------- |
| Encoder `setMode`                      | `configure({ mode })`       | `configuration.mode`       |
| MiniJoyC `readMode`                    | `configure({ readMode })`   | `configuration.readMode`   |
| Fader `brightness`                     | `configure({ brightness })` | `configuration.brightness` |
| Byte panel `setLedMode` / `getLedMode` | `configure({ ledMode })`    | `configuration.ledMode`    |

Fader hardware brightness is independent of logical LED brightness. In JavaScript, assigning a removed
accessor can silently create an ordinary property. Migrate those assignments before upgrading.

## Migration from the polling API

This is a breaking API change:

- Pass an options object: `new Encoder({})` uses the standard IO and product wiring. Partial `sensor` overrides remain supported.
- Analog products accept optional `sensor: { io?, pin? }`; Fader also accepts optional `leds: { io?, pin? }`.
- Use `sample()` for common input access. For Angle and Fader replace `readSample()` with `sample()` and `read()` with `readRaw()`. SMBus `read()` remains available for untimestamped state.
- Replace driver callbacks, `start`, `stop`, `pollingInterval`, and `deadband` with `watchInput(driver, options)` from `hmi/watch`, or an application-owned polling loop and change comparison. Internal polling/input-controller modules and their callback types have been removed.
- Move MiniJoyC `readMode` and Fader `brightness` constructor settings to `configure()` after construction.
- Clear application-owned timers before closing the driver. Close cancels product-owned LED animation timers only.
- Address changes require close/reopen. Fader color components and hardware brightness now require integers in 0–255.

Each hardware example uses default wiring and opts into `hmi/watch` for change notifications. For a custom analog loop, compare
`Math.abs(sample.raw - previous.raw)`; for joystick deadband, compare each axis and the button. Keep the last delivered
sample as the baseline so small movements accumulate. Ignore `time` when comparing input values.

## Validation

`npm run check` covers formatting/lint, TypeScript, all-driver mock conformance, failure cleanup, native sample encodings,
logical LEDs, and watcher lifecycle/comparison. `tests/sdk` is a separate smoke app that compiles the real driver manifests, preloads the classes,
constructs all fourteen products with mock IO, samples them, starts/stops LED animations, and disposes them under XS:

```sh
mkdir -p /tmp/unit-hmi-sdk-check
mcconfig -dl -m -p sim -o /tmp/unit-hmi-sdk-check tests/sdk/manifest.json
```

Look for `ECMA-419 smoke test: 14 drivers PASS` and `watchInput smoke test: PASS`, then enter `quit` in xsdb. This verifies XS/preload behavior but does not
verify electrical protocols or the real products. Build each hardware example with `mcrun -d -m -p <device> -t build`
before deploying the corresponding host/mod for hardware verification.

## Optional IO overrides

```ts
// Normal use: product defaults.
const joystick = new JoyStick({});

// Different pins, standard SMBus implementation.
const otherPort = new JoyStick({ sensor: { data: 32, clock: 33 } });

// Test or alternate IO: explicit connection, no board-provider dependency.
const testJoystick = new JoyStick({ sensor: { io: MockSMBus, data: 1, clock: 2 } });
```

Close one instance before reusing the same address/pins for another. `MockSMBus` above is an application-supplied constructor.

## Optional watcher layer

`hmi/watch` is an application helper above the standard sensor drivers. `watchInput(source, options)` returns an
`InputWatcher` that owns a timer and comparison snapshots. It reports the first available sample and subsequent changes,
skips capture metadata, applies native-unit numeric deadband, and reports button/switch transitions by default. Use `discrete` and `ignore` for additional top-level fields. Analog
comparison uses raw values rather than the derived normalized position. A custom predicate can override this policy.

Callbacks are copied privately, delivered only on timer ticks, and invoked with the source as `this`. Both stop and close
invalidate stale ticks, including reentrant stops/closes from sampling or user callbacks. Successful notifications update
the comparison baseline; failed reads, comparisons, and notifications preserve it for retry. Close discards references
and cancels the timer. Source ownership is opt-in through `closeSource: true`; otherwise the caller closes the source.
Product manifests do not pull in this optional layer. See [watchInput](watch.md) for options and examples.

## Bottom3 Host provider

The optional Bottom3 Host manifest preloads `config/bottom3` before `lockdown/device`.
Runtime `setup/` modules run after the provider is frozen. Both the provider and the panel
use the same `Bottom3Leds` class. Its `PixelStrip` adapter owns the hardware and cancels LED
animations before closing it. The provider does not require a panel or register any timers.

## LED adapters

Use `createScaledLed` or `createScaledLeds` for RGB outputs without per-pixel brightness. Use `createLeds`
for hardware that accepts separate color and brightness values. The optional flush callback is shared by
all members so a group update only flushes once.

## Driver lint rules

Biome checks `src/drivers/**/*.ts`. Mark intentional exports on classes with `public`. Use JavaScript
`#private` members or module functions for internals. TypeScript `private` and `protected` members can still be
accessed in JavaScript. A protected constructor is allowed.

The GritQL plugins in `lint/` flag lifecycle overrides and direct use of `repeat` on the default import from
`timer`, including renamed imports. Register cleanup with `ownResource`. Synchronous `Timer.delay()` remains
available for device protocols. Biome also restricts imports of `hmi/watch` and direct use of the global
`device` in drivers. Resolve board defaults in the shared adapters.

These checks cover source patterns. Indirect calls and deliberate public additions still need review.
Runtime tests check IO ownership, actual timer creation, notification behavior and cleanup.
