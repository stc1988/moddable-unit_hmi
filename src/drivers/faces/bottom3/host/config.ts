import builtin from "embedded:provider/builtin";
import Bottom3Leds from "faces/bottom3/leds";

// config/* runs before lockdown/device freezes the built-in provider.
const provider = builtin as { peripheral?: { led?: { Bottom3?: typeof Bottom3Leds } } };
provider.peripheral ??= {};
provider.peripheral.led ??= {};
provider.peripheral.led.Bottom3 = Bottom3Leds;
