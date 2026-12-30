import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";
import "./support/loader.mjs";
import Pixels, { Analog, Bus, busForPanel, io, live, optionsFor, resetIO } from "./support/io.mjs";
import { timers } from "./support/timer.mjs";

beforeEach(resetIO);
// Product contracts, independent of the constants used by the constructors.
const busDefaults = {
	"faces/calculator3": [8, 100_000],
	"faces/keyboard3": [8, 100_000],
	"faces/gamepad3": [8, 100_000],
	"unit/joystick": [0x52, 400_000],
	"unit/joystick2": [0x63, 400_000],
	"hat/mini-joyc": [0x54, 200_000],
	"unit/encoder": [0x40, 200_000],
	"unit/scroll": [0x40, 400_000],
	"unit/8angle": [0x43, 400_000],
	"unit/8encoder": [0x41, 100_000],
	"unit/bytebutton": [0x47, 400_000],
	"unit/byteswitch": [0x46, 400_000],
};
const names = [...Object.keys(busDefaults), "unit/angle", "unit/fader"];
const drivers = new Map(await Promise.all(names.map(async (name) => [name, (await import(name)).default])));
const MiniJoyC = drivers.get("hat/mini-joyc");
const Encoder = drivers.get("unit/encoder");
const Fader = drivers.get("unit/fader");
const Angle = drivers.get("unit/angle");
function assertClosedSurface(input) {
	for (
		let prototype = Object.getPrototypeOf(input);
		prototype !== Object.prototype;
		prototype = Object.getPrototypeOf(prototype)
	) {
		for (const name of Object.getOwnPropertyNames(prototype)) {
			if (["constructor", "close"].includes(name)) continue;
			const descriptor = Object.getOwnPropertyDescriptor(prototype, name);
			if (typeof descriptor.value === "function") assert.throws(() => descriptor.value.call(input), /closed/, name);
			if (descriptor.get) assert.throws(() => descriptor.get.call(input), /closed/, name);
			if (descriptor.set) assert.throws(() => descriptor.set.call(input, undefined), /closed/, name);
		}
	}
}
for (const [name, Driver] of drivers) {
	test(`${name}: injected IO bypasses the board and disposal cancels animations`, (t) => {
		Object.defineProperty(globalThis, "device", {
			configurable: true,
			get() {
				throw new Error("unexpected board access");
			},
		});
		t.after(() => {
			delete globalThis.device;
		});
		const onSample = t.mock.fn();
		const input = new Driver(Object.freeze({ ...optionsFor(name), target: Driver, onSample }));
		t.after(() => input.close());
		assert.equal(input.target, Driver);
		input.sample();
		assert.equal(input.configuration.interrupt, false);
		assert.equal(timers.size, 0, "sensor must not poll");
		assert.equal(onSample.mock.callCount(), 0);
		const leds = input.leds ?? input.led;
		if (leds) {
			leds.rainbow();
			assert.equal(timers.size, 1);
		}
		input[Symbol.dispose]();
		assert.equal(timers.size, 0);
		assert.equal(live.size, 0);
		assertClosedSurface(input);
	});
	test(`${name}: every initialization IO failure releases resources`, () => {
		const input = new Driver(optionsFor(name));
		const initializationOperations = io.operations;
		input.close();
		assert.ok(initializationOperations > 0, "construction must communicate with the hardware");
		for (let index = 1; index <= initializationOperations; index++) {
			io.operations = 0;
			io.failAt = index;
			assert.throws(() => new Driver(optionsFor(name)), /injected IO failure/);
			assert.equal(live.size, 0, `failure at operation ${index}`);
			assert.equal(timers.size, 0);
		}
	});
}
test("configuration reports preserve omitted settings and reject invalid values", () => {
	const mini = new MiniJoyC(optionsFor("hat/mini-joyc"));
	mini.configure(Object.freeze({ readMode: "adc" }));
	mini.configure({ ignored: true });
	assert.equal(mini.configuration.readMode, "adc");
	assert.throws(() => mini.configure({ readMode: "invalid" }), RangeError);
	assert.throws(() => mini.configure({ readMode: undefined }), RangeError);
	assert.equal(mini.configuration.readMode, "adc");
	mini.close();
	const encoder = new Encoder(optionsFor("unit/encoder"));
	encoder.configure({ mode: 1 });
	encoder.configure({ ignored: true });
	assert.equal(encoder.configuration.mode, 1);
	assert.throws(() => encoder.configure({ mode: 2 }), RangeError);
	assert.equal(encoder.configuration.mode, 1);
	encoder.close();
	const fader = new Fader(optionsFor("unit/fader"));
	assert.equal(fader.configuration.brightness, 128);
	fader.configure({ brightness: 64 });
	fader.configure({ ignored: true });
	assert.equal(fader.configuration.brightness, 64);
	assert.throws(() => fader.configure({ brightness: 256 }), RangeError);
	assert.throws(() => fader.configure({ brightness: 2.5 }), RangeError);
	fader.close();
});
test("IO options are forwarded and address changes never replace the IO connection", () => {
	const mini = new MiniJoyC(optionsFor("hat/mini-joyc"));
	const bus = [...live][0];
	assert.equal(bus.options.port, 3);
	assert.equal(bus.options.stop, true);
	assert.equal(bus.options.timeout, 123);

	mini.setI2CAddress(0x55);
	assert.equal(bus.memory[0xff], 0x55);
	assert.equal(io.openCount, 1);
	mini.close();
	const reopened = new MiniJoyC({ sensor: { ...optionsFor("hat/mini-joyc").sensor, address: 0x55 } });
	assert.equal([...live][0].options.address, 0x55);
	reopened.close();
});
test("Fader releases its analog input when LED construction fails", () => {
	assert.throws(
		() =>
			new Fader({
				...optionsFor("unit/fader"),
				leds: {
					io: class {
						constructor() {
							throw new Error("LED open failed");
						}
					},
					pin: 9,
				},
			}),
		/LED open failed/,
	);
	assert.equal(io.analogCloseCount, 1);
	assert.equal(live.size, 0);
});
for (const [name, Driver] of drivers) {
	test(`${name}: product encoding and wiring`, (t) => {
		const input = new Driver(optionsFor(name));
		t.after(() => input.close());
		const bus = [...live].find((resource) => resource instanceof Bus);
		if (name === "faces/keyboard3" || name === "faces/calculator3") {
			assert.equal(input.sample(), undefined);
			bus.memory[0] = 0x37;
			assert.deepEqual(input.read(), { code: 55, key: "7" });
		}
		if (name === "faces/gamepad3") {
			assert.deepEqual(input.read(), { buttons: 0 });
			for (const [raw, expected] of [
				[0xee, 17],
				[0, 17],
				[0x57, 168],
				[0xff, 0],
			]) {
				bus.memory[0] = raw;
				assert.equal(input.sample().buttons, expected);
			}
			assert.equal(Driver.UP | Driver.A, 17);
			assert.equal(Driver.RIGHT | Driver.B | Driver.START, 168);
			assert.equal(Driver.DOWN | Driver.LEFT | Driver.SELECT, 70);
		}
		if (name === "unit/joystick") assert.deepEqual(input.read(), { x: 10, y: 20, pressed: true });
		if (name === "unit/joystick2") {
			bus.memory[0x60] = 0xff;
			bus.memory[0x61] = 0x7f;
			bus.memory[0x20] = 0;
			assert.deepEqual(input.read(), { x: -1, y: 127, pressed: true });
		}
		if (name === "hat/mini-joyc") {
			assert.deepEqual([...bus.memory.slice(0x50, 0x5c)], Array(12).fill(0xa5));
			bus.memory[0x20] = 0x80;
			bus.memory[0x21] = 0x7f;
			bus.memory[0x30] = 1;
			assert.deepEqual(input.read(), { x: -128, y: 127, pressed: true });
			input.configure({ readMode: "adc" });
			bus.memory[0] = 0x34;
			bus.memory[1] = 0x12;
			assert.equal(input.sample().x, 0x1234);
		}
		if (name === "unit/encoder" || name === "unit/scroll") {
			bus.memory[0x10] = 0xfe;
			bus.memory[0x11] = 0xff;
			bus.memory[0x20] = 0;
			assert.deepEqual(input.read(), { value: -2, pressed: name === "unit/scroll" });
		}
		if (name === "unit/encoder") {
			input.leds[1].color = { r: 1, g: 128, b: 255 };
			input.leds[1].brightness = 128;
			assert.deepEqual([...bus.memory.slice(0x30, 0x34)], [2, 1, 64, 128]);
		}
		if (name === "unit/8angle") {
			bus.memory[0] = 0x34;
			bus.memory[1] = 0xf2;
			bus.memory[0x20] = 1;
			const sample = input.sample();
			assert.equal(sample.angles[0], 0x234);
			assert.equal(sample.switchOn, true);
			sample.angles[0] = 0;
			assert.equal(input.sample().angles[0], 0x234);
		}
		if (name === "unit/8encoder") {
			bus.memory.set([0xfe, 0xff, 0xff, 0xff]);
			bus.memory[0x62] = 0xfe;
			bus.memory[0x60] = 1;
			assert.equal(input.sample().encoders[0], -2);
			assert.equal(input.sample().buttons, 1);
			assert.equal(input.sample().switchOn, true);
		}
		if (name === "unit/bytebutton" || name === "unit/byteswitch") {
			bus.memory[0] = 0xfe;
			const sample = input.sample();
			assert.equal(
				name === "unit/bytebutton" ? sample.buttons : sample.switches,
				name === "unit/bytebutton" ? 1 : 0xfe,
			);
		}
		if (name === "unit/angle" || name === "unit/fader") {
			const before = Date.now();
			const sample = input.sample();
			assert.notEqual(sample, input.sample());
			assert.ok(sample.time >= before && sample.time <= Date.now());
			assert.equal(sample.raw, 1024);
			assert.equal(input.readRaw(), 1024);
			assert.equal(sample.position, name === "unit/angle" ? 1024 / 4095 : 1 - 1024 / 4095);
			const analog = [...live].find((resource) => resource instanceof Analog);
			assert.equal(analog.options.custom, "analog option");
			assert.equal(analog.options.resolution, 12);
		}
	});
}
test("Bottom3 follows Core series I2C wiring and preserves pin overrides", (t) => {
	const Gamepad3 = drivers.get("faces/gamepad3");
	t.after(() => {
		delete globalThis.device;
	});
	for (const [i2c, data, clock] of [
		[{ default: { data: 21, clock: 22 } }, 21, 22],
		[{ default: { data: 32, clock: 33 }, internal: { data: 21, clock: 22 } }, 21, 22],
		[{ default: { data: 2, clock: 1 }, internal: { data: 12, clock: 11 } }, 12, 11],
	]) {
		globalThis.device = { io: { SMBus: Bus }, i2c };
		for (const sensor of [{}, { data: 25 }, { clock: 26 }]) {
			const pad = new Gamepad3({ sensor });
			const options = [...live][0].options;
			assert.deepEqual([options.data, options.clock], [sensor.data ?? data, sensor.clock ?? clock]);
			pad.close();
		}
	}
});
test("Gamepad3 rejects another Faces panel and closes the bus", () => {
	class KeyboardBus extends Bus {
		constructor(options) {
			super(options);
			this.memory[0xd0] = 2;
		}
	}
	const Gamepad3 = drivers.get("faces/gamepad3");
	assert.throws(() => new Gamepad3({ sensor: { io: KeyboardBus, data: 1, clock: 2 } }), /panel model/);
	assert.equal(live.size, 0);
});
test("invalid bus settings are rejected before any IO is opened", () => {
	for (const settings of [{ address: 0 }, { address: 128 }, { hz: 0 }, { hz: 2.5 }]) {
		assert.throws(() => new Encoder({ sensor: { ...optionsFor("unit/encoder").sensor, ...settings } }), RangeError);
	}
	assert.equal(io.openCount, 0);
	assert.equal(live.size, 0);
});

test("missing board providers reject default bus and analog connections", () => {
	for (const Driver of [Encoder, Angle]) {
		assert.throws(() => new Driver({}), TypeError);
	}
	assert.equal(live.size, 0);
});

test("all products select standard IO and product wiring when omitted", () => {
	globalThis.device = {
		io: { SMBus: Bus, Analog },
		i2c: {
			internal: { data: 12, clock: 11 },
			default: { data: 17, clock: 18, port: 2 },
			hat: { data: 19, clock: 20, port: 3 },
		},
	};
	try {
		for (const [name, Driver] of drivers) {
			globalThis.device.io.SMBus = busForPanel(name);
			const input = new Driver(Object.freeze({}));
			if (name === "unit/angle" || name === "unit/fader") {
				const analog = [...live].find((resource) => resource instanceof Analog);
				assert.equal(analog.options.pin, 8);
				if (name === "unit/fader") {
					const pixels = [...live].find((resource) => resource instanceof Pixels);
					assert.equal(pixels.options.pin, 9);
					assert.equal(pixels.options.length, 14);
					assert.equal(pixels.options.order, "GRB");
				}
			} else {
				const bus = [...live][0];
				assert.ok(bus instanceof Bus);
				assert.equal(bus.options.data, name.startsWith("faces/") ? 12 : name === "hat/mini-joyc" ? 19 : 17);
				assert.equal(bus.options.clock, name.startsWith("faces/") ? 11 : name === "hat/mini-joyc" ? 20 : 18);
				assert.deepEqual([bus.options.address, bus.options.hz], busDefaults[name]);
				assert.deepEqual([Driver.DEFAULT_ADDRESS, Driver.DEFAULT_HZ], busDefaults[name]);
			}
			input.close();
			assert.equal(live.size, 0);
		}
	} finally {
		delete globalThis.device;
	}
});
test("partial overrides replace only specified IO and connection settings", () => {
	globalThis.device = {
		io: { SMBus: Bus, Analog },
		i2c: { default: { data: 17, clock: 18, port: 2 }, hat: { data: 19, clock: 20 } },
	};
	try {
		class AlternateBus extends Bus {}
		const mini = new MiniJoyC({ sensor: Object.freeze({ io: AlternateBus, data: 23, address: 0x55, hz: 100_000 }) });
		const bus = [...live][0];
		assert.ok(bus instanceof AlternateBus);
		assert.equal(bus.options.data, 23);
		assert.equal(bus.options.clock, 20);
		assert.equal(bus.options.address, 0x55);
		assert.equal(bus.options.hz, 100_000);
		mini.close();
		const explicitPins = new MiniJoyC({ sensor: { data: 5, clock: 6 } });
		assert.equal([...live][0].options.data, 5);
		assert.equal([...live][0].options.clock, 6);
		explicitPins.close();
		const angle = new Angle({ sensor: { pin: 36 } });
		assert.equal([...live][0].options.pin, 36);
		angle.close();
		const fader = new Fader({ leds: { pin: 26 } });
		assert.equal([...live].find((resource) => resource instanceof Pixels).options.pin, 26);
		fader.close();
		assert.throws(() => new MiniJoyC({ sensor: { io: null } }), TypeError);
		for (const bad of [null, 3, "invalid"]) {
			assert.throws(() => new MiniJoyC({ sensor: bad }), TypeError);
			assert.throws(() => new Angle({ sensor: bad }), TypeError);
			assert.throws(() => new Fader({ sensor: bad }), TypeError);
			assert.throws(() => new Fader({ leds: bad }), TypeError);
		}
		assert.throws(() => new Angle({ sensor: { io: null } }), TypeError);
		assert.throws(() => new Fader({ leds: { io: null } }), TypeError);
		assert.equal(live.size, 0);
	} finally {
		delete globalThis.device;
	}
});

test("Fader accepts an explicit non-inverted axis", (t) => {
	const options = optionsFor("unit/fader");
	const fader = new Fader({ ...options, sensor: { ...options.sensor, invert: false } });
	t.after(() => fader.close());
	assert.equal(fader.sample().position, 1024 / 4095);
});
test("Byte panels initialize each brightness register exactly once", () => {
	const writes = [];
	class PanelBus extends Bus {
		writeUint8(register, value) {
			if (register >= 0x10 && register <= 0x18) writes.push([register, value]);
			super.writeUint8(register, value);
		}
	}
	for (const name of ["unit/bytebutton", "unit/byteswitch"]) {
		const Driver = drivers.get(name);
		writes.length = 0;
		const panel = new Driver({ sensor: { io: PanelBus, data: 1, clock: 2 } });
		panel.close();
		assert.deepEqual(
			writes,
			Array.from({ length: 9 }, (_, i) => [0x10 + i, 255]),
		);
	}
});

test("Encoder group colors preserve individual brightness and survive a rejected bulk write", (t) => {
	const input = new Encoder(optionsFor("unit/encoder"));
	t.after(() => input.close());
	const bus = [...live][0];
	const red = { r: 255, g: 0, b: 0 };
	input.leds.color = red;
	assert.deepEqual([...bus.memory.slice(48, 52)], [0, 255, 0, 0]);
	io.failAt = io.operations + 1;
	assert.throws(() => {
		input.leds.color = { r: 0, g: 1, b: 0 };
	}, /injected/);
	assert.deepEqual(input.leds.color, red);
	input.leds.get(0).brightness = 128;
	assert.deepEqual([...bus.memory.slice(48, 52)], [1, 128, 0, 0]);
	const before = io.operations;
	input.leds.color = red;
	assert.equal(io.operations - before, 2);
	assert.throws(() => input.leds.get(2), RangeError);
});
test("Fader coordinate writes preserve logical color and defer the hardware flush", (t) => {
	const input = new Fader(optionsFor("unit/fader"));
	t.after(() => input.close());
	const pixels = [...live].find((resource) => resource instanceof Pixels);
	const updates = t.mock.method(pixels, "update");
	const writes = t.mock.method(pixels, "setPixel");
	const red = { r: 255, g: 0, b: 0 };
	input.setLevel(0, red, false);
	assert.equal(updates.mock.callCount(), 0);
	assert.deepEqual(input.leds[13].color, red);
	input.show();
	input.leds[0].brightness = 128;
	assert.deepEqual(writes.mock.calls.at(-1).arguments, [0, 0x800000]);
	input.fill(red);
	assert.deepEqual(input.leds.color, red);
	assert.equal(updates.mock.callCount(), 3);
});
test("Byte panel compact writes update the logical color without resending brightness", (t) => {
	const Panel = drivers.get("unit/bytebutton");
	const panel = new Panel(optionsFor("unit/bytebutton"));
	t.after(() => panel.close());
	const bus = [...live][0];
	const color = { r: 255, g: 128, b: 32 };
	panel.setLedCompact(0, color);
	assert.equal(bus.memory[0x50], 0xe1);
	assert.deepEqual(panel.leds[0].color, color);
	const before = io.operations;
	panel.leds[0].color = color;
	assert.equal(io.operations - before, 1);
	assert.deepEqual(panel.readLed(0), color);
});

test("Byte panel configuration changes the hardware mode and reads it back", () => {
	for (const name of ["unit/bytebutton", "unit/byteswitch"]) {
		const Panel = drivers.get(name);
		const input = new Panel(optionsFor(name));
		const bus = [...live][0];
		input.configure({ ledMode: 1 });
		assert.equal(bus.memory[0x19], 1);
		bus.memory[0x19] = 0;
		assert.equal(input.configuration.ledMode, 0);
		assert.throws(() => input.configure({ ledMode: 2 }), RangeError);
		input.close();
	}
});

for (const name of ["unit/encoder", "unit/8encoder", "unit/scroll"]) {
	test(`${name}: resetOnOpen controls the reset command only`, () => {
		const Driver = drivers.get(name);
		const multi = name === "unit/8encoder";
		class CountingBus extends Bus {
			constructor(options) {
				super(options);
				this.memory[multi ? 0 : 0x10] = 42;
			}
		}
		const sensor = { io: CountingBus, data: 1, clock: 2 };
		for (const bad of [null, 0, "false"]) assert.throws(() => new Driver({ sensor, resetOnOpen: bad }), TypeError);
		assert.equal(io.openCount, 0);
		for (const opts of [{}, { resetOnOpen: true }, { resetOnOpen: false }]) {
			const input = new Driver({ sensor, ...opts });
			const bus = [...live][0];
			const reset = () => [...bus.memory.slice(0x40, multi ? 0x48 : 0x41)];
			const ones = Array(multi ? 8 : 1).fill(1);
			assert.deepEqual(reset(), opts.resetOnOpen === false ? ones.map(() => 0) : ones);
			if (opts.resetOnOpen === false) {
				const sample = input.sample();
				assert.equal(multi ? sample.encoders[0] : sample.value, 42);
				if (multi) input.resetEncoders();
				else input.resetEncoder();
				assert.deepEqual(reset(), ones);
			}
			input.close();
		}
	});
}

class PanelIRQ {
	static Input = 7;
	static Falling = 8;
	level = 1;
	constructor(options) {
		this.options = options;
		live.add(this);
	}
	read() {
		return this.level;
	}
	close() {
		assert.ok(live.delete(this));
	}
}
const Gamepad3 = drivers.get("faces/gamepad3");
test("Bottom3 selects both LED routes and panel IRQ from the host, independent of sensor overrides", (t) => {
	t.after(() => {
		delete globalThis.device;
	});
	for (const [i2c, irq, normal, g15, g25] of [
		[{ default: { data: 21, clock: 22 } }, 35, 15, 15, 25],
		[{ internal: { data: 21, clock: 22 } }, 35, 25, 2, 25],
		[{ internal: { data: 12, clock: 11 } }, 10, 5, 13, 5],
	]) {
		globalThis.device = { io: { Digital: PanelIRQ }, i2c };
		for (const [leds, pin] of [
			[{}, normal],
			[{ route: "G15" }, g15],
			[{ route: "G25" }, g25],
		]) {
			const pad = new Gamepad3({ ...optionsFor("faces/gamepad3"), leds, interrupt: {}, onSample() {} });
			const pixels = [...live].find((item) => item instanceof Pixels);
			const line = [...live].find((item) => item instanceof PanelIRQ);
			assert.deepEqual(pixels.options, { pin, length: 10, order: "GRB" });
			assert.equal(line.options.pin, irq);
			assert.equal(line.options.mode, 7);
			assert.equal(line.options.edge, 8);
			assert.equal(pad.leds.length, 10);
			pad.close();
			assert.equal(live.size, 0);
		}
	}
});
test("Gamepad3 handles falling IRQ, caches idle reads and cancels pending callbacks and LED timers", (t) => {
	Object.defineProperty(globalThis, "device", {
		configurable: true,
		get() {
			throw new Error("unexpected provider access");
		},
	});
	t.after(() => {
		delete globalThis.device;
	});
	const seen = [];
	const writes = [];
	class Strip extends Pixels {
		setPixel(i, color) {
			writes.push([i, color]);
		}
	}
	const options = {
		...optionsFor("faces/gamepad3"),
		leds: { io: Strip, pin: 4 },
		interrupt: { io: PanelIRQ, pin: 6 },
		onSample() {
			assert.equal(this, pad);
			seen.push(this.sample().buttons);
		},
	};
	const pad = new Gamepad3(options);
	options.onSample = () => assert.fail("callback was not copied");
	const [bus, strip, line] = live;
	assert.equal(strip.options.pin, 4);
	assert.equal(line.options.pin, 6);
	assert.equal(pad.configuration.interrupt, true);
	assert.equal(pad.dataReady, false);
	assert.equal(writes.length, 10);
	pad.leds.get(9).color = { r: 12, g: 34, b: 56 };
	assert.deepEqual(writes.at(-1), [9, 0x0c2238]);
	const notify = line.options.onReadable;
	notify();
	assert.deepEqual(seen, []);
	for (const raw of [0xef, 0xff, 0]) {
		bus.memory[0] = raw;
		line.level = 0;
		notify();
		line.level = 1;
	}
	assert.deepEqual(seen, [16, 0, 255]);
	const before = io.operations;
	assert.equal(pad.sample().buttons, 255);
	assert.equal(io.operations, before);
	pad.leds.rainbow();
	pad.close();
	notify();
	assert.equal(seen.length, 3);
	assert.equal(live.size, 0);
	assert.equal(timers.size, 0);
	assert.throws(() => (pad.leds.get(0).brightness = 1), /closed/);
});
test("Bottom3 rolls back LED and bus resources if IRQ setup fails", () => {
	const opts = {
		...optionsFor("faces/gamepad3"),
		leds: { io: Pixels, pin: 4 },
		interrupt: {
			pin: 6,
			io: class extends PanelIRQ {
				constructor() {
					throw new Error("IRQ busy");
				}
			},
		},
	};
	assert.throws(() => new Gamepad3({ ...opts, onSample() {} }), /IRQ busy/);
	assert.equal(live.size, 0);
	assert.throws(() => new Gamepad3(opts), /onSample/);
	assert.equal(live.size, 0);
});

test("Bottom3 provider preserves existing LEDs and opens only the strip on demand", async (t) => {
	const { default: provider } = await import("embedded:provider/builtin");
	const original = provider.peripheral.led.Default;
	await import("config/bottom3");
	assert.equal(provider.peripheral.led.Default, original);
	assert.equal(live.size, 0);
	globalThis.device = { ...provider, i2c: { internal: { data: 12, clock: 11 } } };
	t.after(() => {
		delete globalThis.device;
	});
	const strip = new provider.peripheral.led.Bottom3({});
	assert.equal(live.size, 1);
	const [pixels] = live;
	assert.ok(pixels instanceof Pixels);
	assert.deepEqual(pixels.options, { pin: 5, length: 10, order: "GRB" });
	strip.rainbow();
	strip[Symbol.dispose]();
	strip.close();
	assert.equal(timers.size, 0);
	assert.equal(live.size, 0);
	io.operations = 0;
	io.failAt = 1;
	assert.throws(() => new provider.peripheral.led.Bottom3({ pin: 5 }), /injected IO failure/);
	assert.equal(live.size, 0);
});

for (const name of ["faces/keyboard3", "faces/calculator3"]) {
	const Driver = drivers.get(name);
	test(`${name}: IRQ returns repeated keys and acknowledges Enter twice`, () => {
		const bytes = [0x2b, 0x2b, 13, 10, 8, 0x3d, 0xff, 0];
		class Queue extends busForPanel(name) {
			readUint8(reg) {
				return reg === 0 ? bytes.shift() : super.readUint8(reg);
			}
		}
		const events = [];
		const panel = new Driver({
			sensor: { io: Queue, data: 1, clock: 2 },
			interrupt: { io: PanelIRQ, pin: 10 },
			leds: { io: Pixels, pin: 5 },
			onSample() {
				assert.equal(this, panel);
				events.push(this.sample()?.key);
			},
		});
		assert.equal(panel.sample(), undefined);
		assert.equal(bytes.length, 8);
		const line = [...live].find((item) => item instanceof PanelIRQ);
		line.level = 0;
		for (let i = 0; i < 7; i++) line.options.onReadable();
		assert.deepEqual(events, ["+", "+", "Enter", "Backspace", "=", undefined, undefined]);
		assert.equal(bytes.length, 0);
		assert.equal(panel.leds.length, 10);
		panel.close();
		assert.equal(live.size, 0);
	});
	test(`${name}: rejects a Gamepad3 before configuring the panel`, () => {
		assert.throws(() => new Driver(optionsFor("faces/gamepad3")), /panel model/);
		assert.equal(live.size, 0);
	});
}

const Keyboard3 = drivers.get("faces/keyboard3");
test("Keyboard3 normal keys and extended codes preserve the firmware byte", (t) => {
	const keyboard = new Keyboard3(optionsFor("faces/keyboard3"));
	t.after(() => keyboard.close());
	const [bus] = live;
	for (const [code, key] of [
		[65, "A"],
		[97, "a"],
		[32, " "],
		[9, "Tab"],
		[27, "Escape"],
		[127, "Delete"],
		[128, "Fn"],
		[144, "Alt+Q"],
		[165, "Alt+Z"],
		[176, "Alt+Space"],
		[183, "ArrowUp"],
		[193, "ArrowRight"],
		[254, "Unidentified"],
	]) {
		bus.memory[0] = code;
		assert.deepEqual(keyboard.read(), { code, key });
	}
});
test("Keyboard3 starts in normal mode and commits configuration only after successful IO", (t) => {
	class Direct extends busForPanel("faces/keyboard3") {
		constructor(options) {
			super(options);
			this.memory[0xf0] = 1;
		}
	}
	const options = { sensor: { io: Direct, data: 1, clock: 2 } };
	io.failAt = 3;
	assert.throws(() => new Keyboard3(options), /injected IO/);
	assert.equal(live.size, 0);
	const keyboard = new Keyboard3(options);
	t.after(() => keyboard.close());
	const [bus] = live;
	assert.equal(bus.memory[0xf0], 0);
	assert.throws(() => keyboard.configure({ mode: "bad" }), RangeError);
	io.failAt = io.operations + 1;
	assert.throws(() => keyboard.configure({ mode: "direct" }), /injected IO/);
	assert.equal(keyboard.configuration.mode, "normal");
});
test("Keyboard3 direct matrix distinguishes chords, releases, idle frames and corruption", (t) => {
	const keyboard = new Keyboard3(optionsFor("faces/keyboard3"));
	t.after(() => keyboard.close());
	const [bus] = live;
	keyboard.configure(Object.freeze({ mode: "direct" }));
	assert.equal(bus.memory[0xf0], 1);
	assert.equal(keyboard.configuration.mode, "direct");
	assert.equal(keyboard.sample(), undefined);
	bus.memory.set([10, 129, 255, 147, 254, 162, 255, 179, 239, 162]);
	assert.deepEqual(keyboard.read(), { keys: ["Q", "Backspace", "Z", "Fn"] });
	bus.memory[9] = 0;
	assert.throws(() => keyboard.sample(), /frame/);
	bus.memory.set([10, 3, 255, 19, 255, 35, 255, 51, 255, 142]);
	assert.equal(keyboard.sample(), undefined);
	bus.memory.set([10, 131, 255, 19, 255, 35, 255, 51, 255, 14]);
	assert.deepEqual(keyboard.read(), { keys: [] });
	keyboard.configure({ mode: "normal" });
	assert.equal(bus.memory[0xf0], 0);
});
