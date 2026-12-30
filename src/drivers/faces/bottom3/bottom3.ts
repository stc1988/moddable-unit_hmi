import { busFor, SMBusDevice, type SMBusDeviceOptions, type SMBusInstance, type SMBusIO } from "hmi/smbus";

export interface Bottom3Bus extends SMBusInstance {
	readUint8(register: number): number;
}

export type Bottom3Options = SMBusDeviceOptions<SMBusIO<Bottom3Bus>>;

export default abstract class Bottom3<State extends object> extends SMBusDevice<Bottom3Bus, State> {
	public static readonly DEFAULT_ADDRESS = 0x08;
	public static readonly DEFAULT_HZ = 100_000;

	protected constructor(options: Bottom3Options, model: number) {
		super(options, {
			address: Bottom3.DEFAULT_ADDRESS,
			hz: Bottom3.DEFAULT_HZ,
			port: "internal",
			fallbackPort: "default",
		});
		try {
			if (busFor(this).readUint8(0xd0) !== model) throw new Error("Unexpected Faces panel model");
		} catch (error) {
			this.close();
			throw error;
		}
	}
}
