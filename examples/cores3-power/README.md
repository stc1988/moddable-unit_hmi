# CoreS3 power monitor

This standalone Host replaces the shared mod Host on the device. It requires
a Moddable SDK with the CoreS3 power methods `getBatteryVoltage()`,
`getBatteryLevel()`, `getBatteryState()` and `isVBUSExist()`.

Attach a DinBase or switch the Faces Bottom3 battery on. From this directory run

```sh
mcconfig -m -p esp32/m5stack_cores3 -t build
mcconfig -m -p esp32/m5stack_cores3 -t deploy
```

The screen refreshes every second. VBUS indicates valid external input at
the PMU. The battery state reports current direction at the PMU. A separate
charging circuit on the base may charge the cell independently.
The bar turns amber at 20% or less. Dashes indicate missing readings.

To resume running mods, rebuild and deploy the shared Host from the parent directory.
