import { type DigitalInput, type DigitalIO, digitalIO, mBusPins } from "hmi/input/mbus";
import { createScaledLeds, type LedCollection } from "hmi/led";
import { assertOpen, optionsObject, ownResource } from "hmi/peripheral";
import { busFor, SMBusDevice, type SMBusDeviceOptions, type SMBusInstance, type SMBusIO } from "hmi/smbus";
import NeoPixel from "neopixel";

export interface Bottom3Bus extends SMBusInstance {
	readUint8(register: number): number;
}

type Pixels = Pick<NeoPixel, "brightness" | "setPixel" | "makeRGB" | "update" | "close">;
export interface Bottom3Options extends SMBusDeviceOptions<SMBusIO<Bottom3Bus>> {
	leds?: {
		io?: new (options: { pin: number; length: number; order: string }) => Pixels;
		pin?: number;
		route?: "G15" | "G25";
	};
	interrupt?: { io?: DigitalIO; pin?: number };
}

function ledPin(route?: "G15" | "G25"): number {
	const pins = mBusPins();
	if (route === undefined) return pins.core1 ? pins.p23 : pins.p8;
	if (route === "G15") return pins.p23;
	if (route === "G25") return pins.p8;
	throw new RangeError("Unknown Bottom3 LED route");
}

export default abstract class Bottom3<State extends object> extends SMBusDevice<Bottom3Bus, State> {
	public static readonly DEFAULT_ADDRESS = 0x08;
	public static readonly DEFAULT_HZ = 100_000;
	public static readonly LED_COUNT = 10;
	public readonly leds?: LedCollection;
	#interrupt?: DigitalInput;

	protected constructor(options: Bottom3Options, model: number) {
		super(options, {
			address: Bottom3.DEFAULT_ADDRESS,
			hz: Bottom3.DEFAULT_HZ,
			port: "internal",
			fallbackPort: "default",
		});
		try {
			if (busFor(this).readUint8(0xd0) !== model) throw new Error("Unexpected Faces panel model");
			const { leds, interrupt } = options;
			if (leds !== undefined) {
				optionsObject(leds);
				const IO = leds.io === undefined ? NeoPixel : leds.io;
				const pixels = ownResource(
					this,
					new IO({ pin: leds.pin ?? ledPin(leds.route), length: Bottom3.LED_COUNT, order: "GRB" }),
				);
				pixels.brightness = 255;
				this.leds = ownResource(
					this,
					createScaledLeds(Bottom3.LED_COUNT, (index, { r, g, b }) => pixels.setPixel(index, pixels.makeRGB(r, g, b)), {
						flush: () => pixels.update(),
					}),
				);
				this.leds.color = { r: 0, g: 0, b: 0 };
			}
			if (interrupt !== undefined) {
				optionsObject(interrupt);
				const IO = interrupt.io === undefined ? digitalIO() : interrupt.io;
				let notify = options.onSample;
				if (typeof notify !== "function") throw new TypeError("interrupt requires onSample");
				this.#interrupt = ownResource(
					this,
					new IO({
						pin: interrupt.pin ?? mBusPins().p2,
						mode: IO.Input,
						edge: IO.Falling,
						onReadable: () => {
							if (notify && this.#interrupt?.read() === 0) notify.call(this);
						},
					}),
				);
				ownResource(this, {
					close() {
						notify = undefined;
					},
				});
			}
		} catch (error) {
			this.close();
			throw error;
		}
	}

	public get dataReady(): boolean | undefined {
		assertOpen(this);
		return this.#interrupt ? this.#interrupt.read() === 0 : undefined;
	}

	public get configuration(): { interrupt: boolean } {
		return { ...super.configuration, interrupt: !!this.#interrupt };
	}
}
