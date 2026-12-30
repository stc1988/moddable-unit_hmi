import type { Bottom3Bus } from "faces/bottom3";

export interface KeyState {
	code: number;
	key: string;
}

export function readKey(bus: Bottom3Bus): KeyState | undefined {
	const code = bus.readUint8(0);
	if (code === 0 || code === 0xff) return;
	if (code === 13) {
		// CR and LF share one IRQ. Reading the second byte releases the line.
		bus.readUint8(0);
		return { code, key: "Enter" };
	}
	if (code === 8) return { code, key: "Backspace" };
	return { code, key: code >= 32 && code <= 126 ? String.fromCharCode(code) : "Unidentified" };
}
