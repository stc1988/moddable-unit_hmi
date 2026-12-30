import assert from "node:assert/strict";
export const live = new Set();
export const io = {};
export function resetIO() {
	live.clear();
	Object.assign(io, { failAt: Infinity, operations: 0, openCount: 0, analogCloseCount: 0 });
}
function operation() {
	if (++io.operations === io.failAt) throw new Error("injected IO failure");
}
class Resource {
	constructor(options) {
		this.options = options;
		live.add(this);
	}
	close() {
		assert.ok(live.delete(this), "resource must be closed only once");
	}
}
export class Bus extends Resource {
	constructor(options) {
		super(options);
		this.memory = new Uint8Array(256);
		if (options.address === 8) this.memory[0xd0] = 3;
		this.memory[0x19] = 1;
		this.memory.fill(0xa5, 0x50, 0x5c);
		io.openCount++;
	}
	read(length) {
		operation();
		return Uint8Array.of(10, 20, 1).buffer.slice(0, length);
	}
	readUint8(register) {
		operation();
		return this.memory[register];
	}
	readUint16(register, bigEndian) {
		operation();
		return new DataView(this.memory.buffer).getUint16(register, !bigEndian);
	}
	readBuffer(register, length) {
		operation();
		return this.memory.slice(register, register + length).buffer;
	}
	writeUint8(register, value) {
		operation();
		this.memory[register] = value;
	}
	writeUint16(register, value, bigEndian) {
		operation();
		new DataView(this.memory.buffer).setUint16(register, value, !bigEndian);
	}
	writeBuffer(register, buffer) {
		operation();
		this.memory.set(
			ArrayBuffer.isView(buffer)
				? new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength)
				: new Uint8Array(buffer),
			register,
		);
	}
}
export class Analog extends Resource {
	resolution = 12;
	read() {
		operation();
		return 1024;
	}
	close() {
		super.close();
		io.analogCloseCount++;
	}
}
export default class Pixels extends Resource {
	brightness = 0;
	update() {
		operation();
	}
	makeRGB(r, g, b) {
		return (r << 16) | (g << 8) | b;
	}
	setPixel() {
		operation();
	}
	fill() {
		operation();
	}
}

export function busForPanel(name) {
	const id = { "faces/calculator3": 1, "faces/keyboard3": 2 }[name];
	if (!id) return Bus;
	return class extends Bus {
		constructor(options) {
			super(options);
			this.memory[0xd0] = id;
		}
	};
}
export function optionsFor(name) {
	if (name === "unit/angle" || name === "unit/fader") {
		const options = { sensor: Object.freeze({ io: Analog, pin: 8, resolution: 12, custom: "analog option" }) };
		if (name === "unit/fader") options.leds = Object.freeze({ io: Pixels, pin: 9, custom: "LED option" });
		return options;
	}
	return { sensor: Object.freeze({ io: busForPanel(name), data: 1, clock: 2, port: 3, stop: true, timeout: 123 }) };
}
