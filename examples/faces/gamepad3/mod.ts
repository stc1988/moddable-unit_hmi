import Gamepad3 from "faces/gamepad3";

export function main(): void {
	const pad = new Gamepad3({
		leds: {},
		interrupt: {},
		onSample(this: Gamepad3) {
			show(this);
		},
	});
	show(pad);
}

function show(pad: Gamepad3): void {
	const { buttons } = pad.sample();
	trace(`[Gamepad3] buttons=${buttons}\n`);
	if (pad.leds) pad.leds.color = buttons ? { r: 0, g: 24, b: 12 } : { r: 0, g: 0, b: 0 };
}
