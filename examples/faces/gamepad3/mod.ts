/// <reference path="../../../src/drivers/faces/bottom3/host/provider.d.ts" />
import Gamepad3 from "faces/gamepad3";

export function main(): void {
	const leds = new device.peripheral.led.Bottom3({});
	function show(pad: Gamepad3): void {
		const { buttons } = pad.sample();
		trace(`[Gamepad3] buttons=${buttons}\n`);
		leds.color = buttons ? { r: 0, g: 24, b: 12 } : { r: 0, g: 0, b: 0 };
	}
	let pad: Gamepad3 | undefined;
	try {
		pad = new Gamepad3({
			interrupt: {},
			onSample(this: Gamepad3) {
				show(this);
			},
		});
		show(pad);
	} catch (error) {
		pad?.close();
		leds.close();
		throw error;
	}
}
