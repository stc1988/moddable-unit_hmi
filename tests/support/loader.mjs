import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { register } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach } from "node:test";
import { pathToFileURL } from "node:url";
import { timers, traces } from "./timer.mjs";

const output = mkdtempSync(join(tmpdir(), "hmi-tests-"));
process.on("exit", () => rmSync(output, { recursive: true, force: true }));
execFileSync("./node_modules/.bin/tsc", ["--noEmit", "false", "--outDir", output], { stdio: "inherit" });
const { paths } = JSON.parse(readFileSync("tsconfig.json", "utf8")).compilerOptions;
const imports = new Map([
	["embedded:provider/builtin", new URL("./provider.mjs", import.meta.url).href],
	["timer", new URL("./timer.mjs", import.meta.url).href],
	["neopixel", new URL("./io.mjs", import.meta.url).href],
]);
for (const [name, [path]] of Object.entries(paths)) {
	if (path.startsWith("./src/") && !name.includes("*"))
		imports.set(name, pathToFileURL(join(output, `${path}.js`)).href);
}
register("./resolve.mjs", import.meta.url, { data: imports });
globalThis.trace = (value) => traces.push(value);
afterEach(() => {
	timers.clear();
	traces.length = 0;
});
