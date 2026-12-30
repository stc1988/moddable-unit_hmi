import Led, { LedCollection, scaleColor } from "hmi/led";
import type NeoPixel from "neopixel";

type Pixels = Pick<NeoPixel, "brightness" | "setPixel" | "makeRGB" | "update" | "close">;
interface StripOptions {
	pin: number;
	length: number;
	order: string;
}
export type PixelIO = new (options: StripOptions) => Pixels;

/** A logical LED collection that owns its pixel output. */
export default class PixelStrip extends LedCollection {
	#pixels: Pixels | undefined;
	constructor(IO: PixelIO, options: StripOptions) {
		const pixels = new IO(options);
		try {
			const flush = () => pixels.update();
			super(
				Array.from(
					{ length: options.length },
					(_, index) =>
						new Led({
							write(color, brightness) {
								const { r, g, b } = scaleColor(color, brightness);
								pixels.setPixel(index, pixels.makeRGB(r, g, b));
							},
							flush,
						}),
				),
			);
			this.#pixels = pixels;
			pixels.brightness = 255;
			this.color = { r: 0, g: 0, b: 0 };
		} catch (error) {
			pixels.close();
			throw error;
		}
	}
	close(): void {
		const pixels = this.#pixels;
		if (!pixels) return;
		this.#pixels = undefined;
		try {
			super.close();
		} finally {
			pixels.close();
		}
	}
	[Symbol.dispose](): void {
		this.close();
	}
}
