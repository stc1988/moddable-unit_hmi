import "piu/MC";

const white = "#F1F6FC";
const mint = "#51E2B6";
const grey = "#91A8C1";
const track = new Skin({ fill: "#24374A" });
const fill = new Skin({ fill: [mint, "#FFB454"] });

/**
 * @param {number} left
 * @param {number} top
 * @param {number} width
 * @param {number} size
 * @param {string} color
 * @param {string} string
 */
function label(left, top, width, size, color, string, horizontal = "left") {
	return new Label(null, {
		left,
		top,
		width,
		height: size + 16,
		string,
		style: new Style({ font: `${size}px Open Sans`, color, horizontal, vertical: "middle" }),
	});
}

const input = label(164, 10, 136, 16, mint, "", "right");
const level = label(20, 47, 200, 52, white, "");
const bar = new Content(null, { left: 20, top: 125, width: 0, height: 10, skin: fill });
const voltage = label(20, 175, 116, 20, white, "");
const state = label(140, 175, 160, 20, white, "", "right");

class Monitor extends Behavior {
	/** @param {InstanceType<typeof Application>} app */
	onDisplaying(app) {
		app.interval = 1000;
		this.onTimeChanged();
		app.start();
	}
	onTimeChanged() {
		const volts = power.getBatteryVoltage();
		const percent = volts === undefined ? undefined : power.getBatteryLevel();
		input.string = power.isVBUSExist() ? "VBUS ON" : "VBUS OFF";
		voltage.string = volts === undefined ? "-- V" : `${volts.toFixed(3)} V`;
		state.string = volts === undefined ? "No battery" : (power.getBatteryState() ?? "Unknown");
		level.string = percent === undefined ? "--%" : `${percent}%`;
		bar.width = Math.round((percent ?? 0) * 2.8);
		bar.state = percent !== undefined && percent <= 20 ? 1 : 0;
	}
}

export default new Application(null, {
	skin: new Skin({ fill: "#0B1623" }),
	Behavior: Monitor,
	touchCount: 0,
	displayListLength: 4096,
	contents: [
		label(20, 10, 144, 16, grey, "CORE S3   /   POWER"),
		input,
		new Content(null, { left: 20, right: 20, top: 47, height: 1, skin: track }),
		level,
		new Content(null, { left: 20, right: 20, top: 125, height: 10, skin: track }),
		bar,
		label(20, 150, 120, 16, grey, "VOLTAGE"),
		label(150, 150, 150, 16, grey, "BATTERY", "right"),
		voltage,
		state,
	],
});
