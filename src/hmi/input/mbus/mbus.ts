export interface DigitalInput {
	read(): number;
	close(): void;
}

export interface DigitalIO {
	readonly Input: number;
	readonly Falling: number;
	new (options: { pin: number; mode: number; edge: number; onReadable: () => void }): DigitalInput;
}

interface Port {
	data: number;
	clock: number;
}
interface Host {
	i2c?: { internal?: Port; default?: Port };
	io?: { Digital?: DigitalIO };
}

function host(): Host | undefined {
	return (globalThis as unknown as { device?: Host }).device;
}

export function digitalIO(): DigitalIO {
	const IO = host()?.io?.Digital;
	if (!IO) throw new TypeError("interrupt.io or device.io.Digital is required");
	return IO;
}

// Identify the M5-Bus layout from the board provider, independent of sensor overrides.
// Pin numbers follow the M5-Bus bottom view.
export function mBusPins() {
	const ports = host()?.i2c;
	const internal = ports?.internal;
	if (internal?.data === 12 && internal.clock === 11) return { p2: 10, p8: 5, p23: 13, core1: false };
	if (internal?.data === 21 && internal.clock === 22) return { p2: 35, p8: 25, p23: 2, core1: false };
	if (!internal && ports?.default?.data === 21 && ports.default.clock === 22)
		return { p2: 35, p8: 25, p23: 15, core1: true };
	throw new TypeError("Unknown M5-Bus layout: specify explicit pins");
}
