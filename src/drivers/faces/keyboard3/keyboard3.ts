import Bottom3, { type Bottom3Bus, type Bottom3Options } from "faces/bottom3";
import { type KeyState, readKey } from "faces/keys";
import { busFor } from "hmi/smbus";

export interface Keyboard3Bus extends Bottom3Bus {
	writeUint8(register: number, value: number): void;
	readBuffer(register: number, length: number): ArrayBuffer;
}
export type Keyboard3Options = Bottom3Options<Keyboard3Bus>;
export type Keyboard3Mode = "normal" | "direct";
export type Keyboard3State = KeyState | { keys: string[] };

const special: Record<number, string> = {
	9: "Tab",
	27: "Escape",
	127: "Delete",
	128: "Fn",
	129: "Alt",
	130: "Sym",
	131: "Shift",
	132: "CapsLock",
	183: "ArrowUp",
	184: "Insert",
	186: "Tab",
	187: "Home",
	188: "End",
	189: "PageUp",
	190: "PageDown",
	191: "ArrowLeft",
	192: "ArrowDown",
	193: "ArrowRight",
};
const altKeys = [..."QWERTYUIOPASDFGHJKL", "Backspace", null, ..."ZXCVBNM$", null, null, "0", "Space"];
// The wire order is least significant bit first within each active-low row.
const rows = [
	[..."POIUYTREWQ"],
	["Backspace", ..."LKJHGFDSA"],
	["Space", ..."$MNBVCXZ0"],
	["Shift", "Alt", "Enter", "Sym", "Fn"],
];

function matrix(buffer: ArrayBuffer): Keyboard3State | undefined {
	const frame = new Uint8Array(buffer);
	if (frame.length !== 10) throw new Error("Invalid Keyboard3 frame length");
	if (frame.every((byte) => byte === 0)) return;
	if (frame[0] !== 10 || (frame.reduce((sum, byte) => sum + byte, 0) & 255) !== 0)
		throw new Error("Invalid Keyboard3 frame");
	const keys: string[] = [];
	const view = new DataView(buffer);
	let changed = false;
	for (const [row, names] of rows.entries()) {
		const word = view.getUint16(1 + 2 * row);
		if (word & 0x8000) changed = true;
		for (const [bit, name] of names.entries()) if (!(word & (1 << bit))) keys.push(name);
	}
	// An unchanged, empty frame is a heartbeat, not a release.
	if (changed || keys.length) return { keys };
}

export default class Keyboard3 extends Bottom3<Keyboard3State | undefined, Keyboard3Bus> {
	#mode: Keyboard3Mode = "normal";
	public constructor(options: Keyboard3Options) {
		super(options, 0x02);
		try {
			const bus = busFor(this);
			if (bus.readUint8(0xf0) !== 0) bus.writeUint8(0xf0, 0);
		} catch (error) {
			this.close();
			throw error;
		}
	}

	public configure(options: { mode?: Keyboard3Mode }): void {
		super.configure(options);
		if (!("mode" in options)) return;
		const { mode } = options;
		if (mode !== "normal" && mode !== "direct") throw new RangeError("Invalid Keyboard3 mode");
		if (mode === this.#mode) return;
		busFor(this).writeUint8(0xf0, mode === "direct" ? 1 : 0);
		this.#mode = mode;
	}
	public get configuration(): { interrupt: boolean; mode: Keyboard3Mode } {
		return { ...super.configuration, mode: this.#mode };
	}
	public read(): Keyboard3State | undefined {
		if (this.dataReady === false) return;
		const bus = busFor(this);
		if (this.#mode === "direct") return matrix(bus.readBuffer(0, 10));
		const event = readKey(bus);
		if (!event) return;
		const alt = altKeys[event.code - 144];
		event.key = alt ? `Alt+${alt}` : (special[event.code] ?? event.key);
		return event;
	}
}
