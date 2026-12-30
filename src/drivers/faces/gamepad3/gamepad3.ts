import Bottom3, { type Bottom3Options } from "faces/bottom3";
import { busFor } from "hmi/smbus";

export type Gamepad3Options = Bottom3Options;
export interface Gamepad3State {
	buttons: number;
}

export default class Gamepad3 extends Bottom3<Gamepad3State> {
	public static readonly UP = 1;
	public static readonly DOWN = 2;
	public static readonly LEFT = 4;
	public static readonly RIGHT = 8;
	public static readonly A = 16;
	public static readonly B = 32;
	public static readonly SELECT = 64;
	public static readonly START = 128;

	#buttons = 0;

	public constructor(options: Gamepad3Options) {
		super(options, 0x03);
	}

	public read(): Gamepad3State {
		const ready = this.dataReady;
		if (ready === false) return { buttons: this.#buttons };
		const raw = busFor(this).readUint8(0);
		// V03/V04 can return a stale zero byte when polling without IRQ.
		if (raw !== 0 || ready) this.#buttons = raw ^ 0xff;
		return { buttons: this.#buttons };
	}
}
