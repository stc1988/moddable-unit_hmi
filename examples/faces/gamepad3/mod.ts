import Gamepad3 from "faces/gamepad3";
import watchInput from "hmi/watch";

export async function main(): Promise<void> {
	const input = new Gamepad3({});
	watchInput(input, {
		interval: 20,
		onChanged(sample) {
			trace(`[Gamepad3] ${JSON.stringify(sample)}\n`);
		},
	});
}
