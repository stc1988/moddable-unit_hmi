import Bottom3Leds, { type Bottom3LedOptions } from "faces/bottom3/leds";
import { type DigitalInput, type DigitalIO, digitalIO, mBusPins } from "hmi/input/mbus";
import { assertOpen, optionsObject, ownResource } from "hmi/peripheral";
import { busFor, SMBusDevice, type SMBusDeviceOptions, type SMBusInstance, type SMBusIO } from "hmi/smbus";

export interface Bottom3Bus extends SMBusInstance {
	readUint8(register: number): number;
}

export interface Bottom3Options<Bus extends Bottom3Bus = Bottom3Bus> extends SMBusDeviceOptions<SMBusIO<Bus>> {
	leds?: Bottom3LedOptions;
	interrupt?: { io?: DigitalIO; pin?: number };
}

export default abstract class Bottom3<
	State extends object | undefined,
	Bus extends Bottom3Bus = Bottom3Bus,
> extends SMBusDevice<Bus, State> {
	public static readonly DEFAULT_ADDRESS = 0x08;
	public static readonly DEFAULT_HZ = 100_000;
	public static readonly LED_COUNT = Bottom3Leds.LED_COUNT;
	public readonly leds?: Bottom3Leds;
	#interrupt?: DigitalInput;

	protected constructor(options: Bottom3Options<Bus>, model: number) {
		super(options, {
			address: Bottom3.DEFAULT_ADDRESS,
			hz: Bottom3.DEFAULT_HZ,
			port: "internal",
			fallbackPort: "default",
		});
		try {
			if (busFor(this).readUint8(0xd0) !== model) throw new Error("Unexpected Faces panel model");
			const { leds, interrupt } = options;
			if (leds !== undefined) this.leds = ownResource(this, new Bottom3Leds(leds));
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
