// 试听：播放插件用到的音效（不依赖 DSH 运行），默认和插件一样做音量处理。
// 用法：
//   node selftest.mjs                          # 默认音量（volume 100）
//   node selftest.mjs --volume 60 notify       # 60% 音量
//   node selftest.mjs --gain 1 notify          # 原始录音音量（不放大）
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { __test } from "./index.js";

const ctx = { logger: { info: (m) => console.log(m), warn: (m) => console.warn(m) } };
const log = (level, message) => console.log(`[${level}] ${message}`);

const argv = process.argv.slice(2);
let gain = __test.DEFAULTS.gain;
let volume = __test.DEFAULTS.volume;
for (const flag of ["--gain", "--volume"]) {
	const at = argv.indexOf(flag);
	if (at === -1) continue;
	const value = Number(argv[at + 1]);
	if (flag === "--gain") gain = value;
	else volume = value;
	argv.splice(at, 2);
}

const names = argv.length > 0 ? argv : ["notify", "chime"];
console.log(`volume = ${volume}%，gain = ${gain}（100% = 最大不失真响度）`);

for (const name of names) {
	const file = __test.resolveSound(name);
	if (file === undefined) {
		console.warn(`未知音效 "${name}"（可用预设：${Object.keys(__test.PRESETS).join(", ")}，或直接给 wav 绝对路径）`);
		continue;
	}
	if (file === null) {
		console.log(`${name}: 静音（none）`);
		continue;
	}

	let played = file;
	const boosted = __test.boostWav(readFileSync(file), gain, volume);
	if (boosted !== null) {
		const dir = join(tmpdir(), "dsh-sound-notify");
		mkdirSync(dir, { recursive: true });
		played = join(dir, `selftest-${name}-${boosted.scale.toFixed(2)}x.wav`);
		if (!existsSync(played)) writeFileSync(played, boosted.buffer);
		console.log(`${name} -> ${file}  (${volume}% -> ${boosted.scale.toFixed(2)}x)`);
	} else {
		console.log(`${name} -> ${file}  (不需处理)`);
	}

	__test.playFile(ctx, played, (detail) => log("info", detail));
	await new Promise((resolve) => setTimeout(resolve, 2600));
}
