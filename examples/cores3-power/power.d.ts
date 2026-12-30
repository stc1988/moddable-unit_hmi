declare const power: {
	getBatteryVoltage(): number | undefined;
	getBatteryLevel(): number | undefined;
	getBatteryState(): "standby" | "charging" | "discharging" | undefined;
	isVBUSExist(): boolean;
};
