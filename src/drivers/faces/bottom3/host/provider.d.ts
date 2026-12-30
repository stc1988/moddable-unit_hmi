import type Bottom3Leds from "faces/bottom3/leds";

declare module "embedded:provider/builtin" {
	interface Device {
		peripheral: { led: { Bottom3: typeof Bottom3Leds } };
	}
}
