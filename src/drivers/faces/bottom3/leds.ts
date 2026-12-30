import { mBusPins } from "hmi/input/mbus";
import PixelStrip, { type PixelIO } from "hmi/led/pixelStrip";
import { optionsObject } from "hmi/peripheral";
import NeoPixel from "neopixel";

export interface Bottom3LedOptions {
	io?: PixelIO;
	pin?: number;
	route?: "G15" | "G25";
}

function ledPin(route?: "G15" | "G25"): number {
	const pins = mBusPins();
	if (route === undefined) return pins.core1 ? pins.p23 : pins.p8;
	if (route === "G15") return pins.p23;
	if (route === "G25") return pins.p8;
	throw new RangeError("Unknown Bottom3 LED route");
}

export default class Bottom3Leds extends PixelStrip {
	public static readonly LED_COUNT = 10;
	public constructor(options: Bottom3LedOptions = {}) {
		optionsObject(options);
		super(options.io === undefined ? NeoPixel : options.io, {
			pin: options.pin ?? ledPin(options.route),
			length: Bottom3Leds.LED_COUNT,
			order: "GRB",
		});
	}
}
