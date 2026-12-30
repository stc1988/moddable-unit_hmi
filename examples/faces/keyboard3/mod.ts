import Keyboard3 from "faces/keyboard3";

export function main(): void {
	const input = new Keyboard3({
		leds: {},
		interrupt: {},
		onSample(this: Keyboard3) {
			show(this);
		},
	});
	try {
		show(input);
	} catch (error) {
		input.close();
		throw error;
	}
}

function show(input: Keyboard3): void {
	const event = input.sample();
	if (!event) return;
	trace(`[Keyboard3] ${JSON.stringify(event)}\n`);
	if (input.leds && "code" in event) {
		input.leds.on = 0;
		input.leds.get(event.code % 10).on = 0.06;
	}
}
