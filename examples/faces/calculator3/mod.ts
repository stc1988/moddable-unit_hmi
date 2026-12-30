import Calculator3 from "faces/calculator3";

export function main(): void {
	const input = new Calculator3({
		leds: {},
		interrupt: {},
		onSample(this: Calculator3) {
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

function show(input: Calculator3): void {
	const event = input.sample();
	if (!event) return;
	trace(`[Calculator3] ${JSON.stringify(event)}\n`);
	if (input.leds) {
		input.leds.on = 0;
		if (event.code >= 48 && event.code <= 57) input.leds.get(event.code - 48).on = 0.06;
		else input.leds.color = { r: 0, g: 12, b: 0 };
	}
}
