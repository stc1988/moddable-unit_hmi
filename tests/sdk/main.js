import Calculator3 from "faces/calculator3";
import Gamepad3 from "faces/gamepad3";
import Keyboard3 from "faces/keyboard3";
import MiniJoyC from "hat/mini-joyc";
import watchInput from "hmi/watch";
import Pixels from "neopixel";
import Timer from "timer";
import Angle8 from "unit/8angle";
import Encoder8 from "unit/8encoder";
import Angle from "unit/angle";
import ByteButton from "unit/bytebutton";
import ByteSwitch from "unit/byteswitch";
import Encoder from "unit/encoder";
import Fader from "unit/fader";
import JoyStick from "unit/joystick";
import JoyStick2 from "unit/joystick2";
import Scroll from "unit/scroll";

class Bus {
	close() {}
	read() {
		return new Uint8Array(3).buffer;
	}
	readUint8(register) {
		if (register === 0xd0) return 3;
		return 0;
	}
	readUint16() {
		return 0;
	}
	readBuffer(_register, count) {
		return new Uint8Array(count).buffer;
	}
	writeUint8() {}
	writeUint16() {}
	writeBuffer() {}
}
class Analog {
	get resolution() {
		return 12;
	}
	read() {
		return 1024;
	}
	close() {}
}
function verify(input) {
	if (!Object.isFrozen(Object.getPrototypeOf(input))) throw new Error("driver was not preloaded");
	const first = input.sample();
	const second = input.sample();
	if (first === second || typeof first.time !== "number") throw new Error("invalid sample");
	if (input.configuration.interrupt !== false) throw new Error("unexpected notifications");
	if (input[Symbol.dispose] !== input.close) throw new Error("dispose must alias close");
	if (input.readRaw && input.readRaw() !== first.raw) throw new Error("raw ADC mismatch");
	if (input.leds) {
		input.leds.color = { r: 30, g: 10, b: 20 };
		const firstLed = input.leds.get(0);
		firstLed.brightness = 128;
		if (firstLed.color.r !== 30) throw new Error("LED color lost");
	}
	const leds = input.leds ?? input.led;
	if (leds) {
		leds.rainbow();
		leds.rainbow(0);
		leds.rainbow(); // Disposal must stop this active animation and its timer.
	}
	input[Symbol.dispose]();
	input.close();
}

function verifyPanelIRQ() {
	let edge;
	class Line {
		static Input = 0;
		static Falling = 2;
		constructor(options) {
			edge = options.onReadable;
		}
		read() {
			return 0;
		}
		close() {}
	}
	let events = 0;
	const pad = new Gamepad3({
		sensor: { io: Bus, data: 1, clock: 2 },
		interrupt: { io: Line, pin: 10 },
		onSample() {
			if (this !== pad || this.sample().buttons !== 255) throw new Error("wrong IRQ sample");
			events++;
		},
	});
	edge();
	pad.close();
	edge();
	if (events !== 1) throw new Error("wrong IRQ count");
	trace("Bottom3 IRQ smoke test: PASS\n");
}

export default function () {
	const leds = new device.peripheral.led.Bottom3({ pin: 5, io: Pixels });
	if (leds.length !== 10) throw new Error("invalid Bottom3 light count");
	leds.get(9).color = { r: 10, g: 15, b: 0 };
	leds.close();
	trace("Bottom3 provider smoke test: PASS\n");
	verifyPanelIRQ();
	for (const Driver of [Angle8, Encoder8, ByteButton, ByteSwitch, Encoder, JoyStick, JoyStick2, Scroll, MiniJoyC]) {
		verify(new Driver({ sensor: { io: Bus, data: 1, clock: 2 } }));
	}
	for (const [Driver, id] of [
		[Calculator3, 1],
		[Keyboard3, 2],
	]) {
		class PanelBus extends Bus {
			readBuffer() {
				return Uint8Array.of(10, 129, 255, 147, 254, 162, 255, 179, 239, 162).buffer;
			}

			readUint8(register) {
				if (register === 0xd0) return id;
				if (register === 0) return 0x37;
				return 0;
			}
		}
		const panel = new Driver({ sensor: { io: PanelBus, data: 1, clock: 2 } });
		if (panel.sample()?.key !== "7") throw new Error("key decoding failed");
		if (id === 2) {
			panel.configure({ mode: "direct" });
			if (panel.sample()?.keys.join(",") !== "Q,Backspace,Z,Fn") throw new Error("invalid chord");
			panel.configure({ mode: "normal" });
		}
		verify(panel);
	}
	verify(new Gamepad3({ sensor: { io: Bus, data: 1, clock: 2 }, leds: { io: Pixels, pin: 5 } }));
	verify(new Angle({ sensor: { io: Analog, pin: 8 } }));
	verify(new Fader({ sensor: { io: Analog, pin: 8 }, leds: { io: Pixels, pin: 9 } }));
	trace("ECMA-419 smoke test: 14 drivers PASS\n");
	let reads = 0;
	let notifications = 0;
	let closes = 0;
	const deadline = Timer.set(() => {
		throw new Error("watchInput smoke test timed out");
	}, 1000);
	const watcher = watchInput(
		{
			sample() {
				return { value: Math.min(reads++, 3), noise: reads * 10, time: Date.now() };
			},
			close() {
				closes++;
			},
		},
		{
			interval: 1,
			deadband: 2,
			ignore: ["noise"],
			closeSource: true,
			onChanged(sample, previous) {
				notifications++;
				if (sample.value !== 3) return;
				watcher.close();
				if (notifications !== 2 || previous?.value !== 0 || closes !== 1) throw new Error("invalid watcher state");
				Timer.clear(deadline);
				trace("watchInput smoke test: PASS\n");
			},
			onError(error) {
				throw error;
			},
		},
	);
}
