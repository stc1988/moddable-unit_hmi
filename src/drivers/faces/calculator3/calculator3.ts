import Bottom3, { type Bottom3Options } from "faces/bottom3";
import { type KeyState, readKey } from "faces/keys";
import { busFor } from "hmi/smbus";

export type Calculator3Options = Bottom3Options;
export type Calculator3State = KeyState;

export default class Calculator3 extends Bottom3<Calculator3State | undefined> {
	public constructor(options: Calculator3Options) {
		super(options, 0x01);
	}
	public read(): Calculator3State | undefined {
		if (this.dataReady === false) return;
		return readKey(busFor(this));
	}
}
