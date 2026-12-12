/**
 * DSH 音效提醒插件（Host 半区）。
 *
 * 监听会话日志事件，在「一轮任务结束」和「Agent 请求授权」时在运行 DSH 的本机
 * 播放系统音效：
 *   - `turn/end`       —— 默认 reason.kind 为 `completed` 时响
 *   - `approval/asked` —— Agent 需要批准操作（沙箱升级 / 危险命令等）时响
 *
 * 零外部 npm 依赖：
 *   - Windows：隐藏的 PowerShell + `System.Media.SoundPlayer`，播放前按 `volume`
 *     对 16-bit PCM wav 做不削波缩放并缓存到系统临时目录
 *   - macOS：`afplay -v` 直接按音量播放系统音效
 *   - Linux：`paplay`
 *   - 同时提供 `POST /sound-notify/preview` 供插件配置页实时试听当前滑块音量与音效
 */
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, resolve as resolvePath } from "node:path";
import { fileURLToPath } from "node:url";

import Schema from "./vendor/schemastery.mjs";

export const name = "dsh-sound-notify";

const HERE = dirname(fileURLToPath(import.meta.url));
const CACHE_DIR = join(tmpdir(), "dsh-sound-notify");
const LOG_PATH = join(CACHE_DIR, "sound-notify.log");
const LOG_LIMIT = 256 * 1024;

/** 内置音效预设：名字 → 本机音效路径。值为空串表示「不播放」。 */
const WIN_PRESETS = {
	notify: "C:\\Windows\\Media\\Windows Notify System Generic.wav",
	notify2: "C:\\Windows\\Media\\Windows Notify.wav",
	email: "C:\\Windows\\Media\\Windows Notify Email.wav",
	messaging: "C:\\Windows\\Media\\Windows Notify Messaging.wav",
	ding: "C:\\Windows\\Media\\ding.wav",
	chime: "C:\\Windows\\Media\\chimes.wav",
	chimes: "C:\\Windows\\Media\\chimes.wav",
	chord: "C:\\Windows\\Media\\chord.wav",
	tada: "C:\\Windows\\Media\\tada.wav",
	alert: "C:\\Windows\\Media\\Windows Exclamation.wav",
	error: "C:\\Windows\\Media\\Windows Critical Stop.wav",
	subtle: "C:\\Windows\\Media\\Windows Feed Discovered.wav",
	none: ""
};

const MAC_PRESETS = {
	notify: "/System/Library/Sounds/Glass.aiff",
	notify2: "/System/Library/Sounds/Ping.aiff",
	email: "/System/Library/Sounds/Pop.aiff",
	messaging: "/System/Library/Sounds/Tink.aiff",
	ding: "/System/Library/Sounds/Tink.aiff",
	chime: "/System/Library/Sounds/Hero.aiff",
	chimes: "/System/Library/Sounds/Hero.aiff",
	chord: "/System/Library/Sounds/Purr.aiff",
	tada: "/System/Library/Sounds/Funk.aiff",
	alert: "/System/Library/Sounds/Sosumi.aiff",
	error: "/System/Library/Sounds/Basso.aiff",
	subtle: "/System/Library/Sounds/Submarine.aiff",
	none: ""
};

const LINUX_PRESETS = {
	notify: "/usr/share/sounds/freedesktop/stereo/message.oga",
	notify2: "/usr/share/sounds/freedesktop/stereo/message-new-instant.oga",
	email: "/usr/share/sounds/freedesktop/stereo/message-new-email.oga",
	messaging: "/usr/share/sounds/freedesktop/stereo/message-new-instant.oga",
	ding: "/usr/share/sounds/freedesktop/stereo/bell.oga",
	chime: "/usr/share/sounds/freedesktop/stereo/complete.oga",
	chimes: "/usr/share/sounds/freedesktop/stereo/complete.oga",
	chord: "/usr/share/sounds/freedesktop/stereo/service-login.oga",
	tada: "/usr/share/sounds/freedesktop/stereo/complete.oga",
	alert: "/usr/share/sounds/freedesktop/stereo/dialog-warning.oga",
	error: "/usr/share/sounds/freedesktop/stereo/dialog-error.oga",
	subtle: "/usr/share/sounds/freedesktop/stereo/audio-volume-change.oga",
	none: ""
};

const PRESETS = process.platform === "darwin" ? MAC_PRESETS : process.platform === "linux" ? LINUX_PRESETS : WIN_PRESETS;

/** 默认配置；每一项都能通过插件管理页或 profile 的 cordis.patch.yml 覆盖。 */
const DEFAULTS = {
	/** 总开关。 */
	enabled: true,
	/** 一轮任务结束时是否提醒。 */
	onTurnEnd: true,
	/** 哪些结束原因触发提醒：completed | max-tokens | blocked | aborted | error。 */
	turnEndReasons: ["completed"],
	/** 任务结束音效：预设名，或音频文件绝对路径，或 none。 */
	turnEndSound: "notify",
	/** Agent 请求授权时是否提醒。 */
	onApproval: true,
	/** 授权提醒音效：预设名 / 音频绝对路径 / none。 */
	approvalSound: "chime",
	/** 只对主会话提醒（忽略 subagent 子会话的结束与授权）。 */
	rootSessionsOnly: true,
	/** 一轮任务短于该毫秒数时不提醒（0 = 不限制）。 */
	minTurnMs: 0,
	/** 两条提醒的最小间隔毫秒数，用来合并同时发生的提醒（0 = 不限制）。 */
	cooldownMs: 300,
	/** 音量百分比：100 = 插件能给出的最大不失真响度，0 = 静音（0–100）。 */
	volume: 100,
	/** 音量放大倍数（Windows PCM wav 归一化上限，以不削波为准），1 = 原样。 */
	gain: 3,
	/** 插件加载后立刻播放一次任务结束音效（用于自检）。 */
	playOnStart: false,
	/** 是否把事件与播放结果写入临时目录的 sound-notify.log。 */
	debug: true
};

const REASON_LABEL = {
	completed: "完成",
	"max-tokens": "达到 token 上限",
	blocked: "被阻塞",
	aborted: "已中止",
	error: "出错"
};

const SOUND_CHOICES = ["notify", "notify2", "email", "messaging", "ding", "chime", "chord", "tada", "alert", "error", "subtle", "none"];

/**
 * 插件配置 schema。
 * DSH 的 `dsh-settings` 服务只把带 `.volatile()` 标记的字段暴露给 GUI 表单，
 * 并在保存后原地更新 `Volatile<T>` 引用而不重启插件。
 */
const Config = Schema.object({
	enabled: Schema.boolean().default(DEFAULTS.enabled).description("总开关").volatile(),
	onTurnEnd: Schema.boolean().default(DEFAULTS.onTurnEnd).description("一轮任务结束时提醒").volatile(),
	turnEndReasons: Schema.array(Schema.string()).default(DEFAULTS.turnEndReasons).description("触发提醒的结束原因").volatile(),
	turnEndSound: Schema.string().role("select", { options: SOUND_CHOICES }).default(DEFAULTS.turnEndSound).description("任务结束音效").volatile(),
	onApproval: Schema.boolean().default(DEFAULTS.onApproval).description("Agent 请求授权时提醒").volatile(),
	approvalSound: Schema.string().role("select", { options: SOUND_CHOICES }).default(DEFAULTS.approvalSound).description("授权提醒音效").volatile(),
	rootSessionsOnly: Schema.boolean().default(DEFAULTS.rootSessionsOnly).description("只对主会话提醒").volatile(),
	minTurnMs: Schema.number().min(0).default(DEFAULTS.minTurnMs).description("任务短于该毫秒数时不提醒").volatile(),
	cooldownMs: Schema.number().min(0).default(DEFAULTS.cooldownMs).description("两条提醒的最小间隔毫秒数").volatile(),
	gain: Schema.number().min(1).max(8).default(DEFAULTS.gain).description("归一化放大倍数（一般不用改）").volatile(),
	volume: Schema.number().min(0).max(100).step(1).role("slider").default(DEFAULTS.volume).description("播放音量百分比（100 = 最大不失真）").volatile(),
	playOnStart: Schema.boolean().default(DEFAULTS.playOnStart).description("插件加载时播放一次用于试听"),
	debug: Schema.boolean().default(DEFAULTS.debug).description("写调试日志到临时目录").volatile()
});
export { Config };

function oneLine(value) {
	return String(value ?? "").replace(/\s+/gu, " ").trim();
}

/** 解包 Cordis 的 Volatile<T> 引用（普通值则原样返回）。 */
function unwrap(value) {
	return value !== null && typeof value === "object" && typeof value.get === "function" ? value.get() : value;
}

function state(ctx, level, message) {
	try {
		ctx?.logger?.[level]?.(`dsh-sound-notify: ${message}`);
	} catch {}
}

/** 规范化插件配置：支持普通对象与 Cordis Volatile<T> 字段，未知字段忽略，类型不对时回落到默认值。 */
function normalizeConfig(config) {
	const source = config && typeof config === "object" ? config : {};
	const pick = (key) => {
		const raw = unwrap(source[key]);
		return raw === undefined || raw === null ? DEFAULTS[key] : raw;
	};
	const bool = (key) => {
		const value = pick(key);
		if (typeof value === "boolean") return value;
		const text = String(value).toLowerCase();
		return text === "true" || text === "1" || text === "yes" || text === "on";
	};
	const number = (key) => {
		const value = Number(pick(key));
		return Number.isFinite(value) && value >= 0 ? value : DEFAULTS[key];
	};
	const reasons = pick("turnEndReasons");
	const list = (Array.isArray(reasons) ? reasons : String(reasons ?? "").split(/[,\s]+/))
		.map((value) => oneLine(value))
		.filter(Boolean);

	return {
		enabled: bool("enabled"),
		onTurnEnd: bool("onTurnEnd"),
		turnEndReasons: list.length > 0 ? list : [...DEFAULTS.turnEndReasons],
		turnEndSound: oneLine(pick("turnEndSound")),
		onApproval: bool("onApproval"),
		approvalSound: oneLine(pick("approvalSound")),
		rootSessionsOnly: bool("rootSessionsOnly"),
		minTurnMs: number("minTurnMs"),
		cooldownMs: number("cooldownMs"),
		gain: Math.min(8, Math.max(1, number("gain") || 1)),
		volume: Number.isFinite(Number(pick("volume"))) ? Math.min(100, Math.max(0, Number(pick("volume")))) : DEFAULTS.volume,
		playOnStart: bool("playOnStart"),
		debug: bool("debug")
	};
}

/** 把配置里的音效写法解析成绝对路径；`none` 返回 null。 */
function resolveSound(value) {
	const text = oneLine(value);
	if (text === "" || text.toLowerCase() === "none") return null;

	const preset = PRESETS[text.toLowerCase()];
	if (preset !== undefined) {
		if (preset === "") return null;
		return existsSync(preset) ? preset : undefined;
	}

	const candidates = [];
	if (isAbsolute(text)) candidates.push(text);
	else candidates.push(resolvePath(HERE, text), resolvePath(process.cwd(), text));
	for (const candidate of candidates) {
		try {
			if (existsSync(candidate)) return candidate;
		} catch {}
	}
	return undefined;
}

/** 读取 16-bit PCM wav 的 `data` 区位置；不是未压缩 16-bit PCM 时返回 null。 */
function wavLayout(buffer) {
	if (buffer.length < 44) return null;
	if (buffer.toString("ascii", 0, 4) !== "RIFF" || buffer.toString("ascii", 8, 12) !== "WAVE") return null;
	let offset = 12;
	let fmt = null;
	let dataOffset = -1;
	let dataSize = 0;
	while (offset + 8 <= buffer.length) {
		const id = buffer.toString("ascii", offset, offset + 4);
		const size = buffer.readUInt32LE(offset + 4);
		const body = offset + 8;
		if (id === "fmt " && body + 16 <= buffer.length) {
			fmt = { format: buffer.readUInt16LE(body), bits: buffer.readUInt16LE(body + 14) };
		} else if (id === "data") {
			dataOffset = body;
			dataSize = Math.min(size, buffer.length - body);
		}
		offset = body + size + (size % 2);
	}
	if (fmt === null || dataOffset < 0 || dataSize <= 0) return null;
	if (fmt.format !== 1 || fmt.bits !== 16) return null;
	return { dataOffset, dataSize };
}

/**
 * 把 wav 的 PCM 采样按倍数放大，并自动把系数收到「不削波」的范围内
 * （峰值最多到满刻度的 98%），再按 volume 百分比缩放。
 */
function boostWav(source, gain, volume = 100) {
	const layout = wavLayout(source);
	if (layout === null) return null;
	let peak = 0;
	for (let i = 0; i + 1 < layout.dataSize; i += 2) {
		peak = Math.max(peak, Math.abs(source.readInt16LE(layout.dataOffset + i)));
	}
	if (peak === 0) return null;
	const ceiling = Math.min(gain, (32767 * 0.98) / peak);
	const scale = ceiling * (Math.min(100, Math.max(0, volume)) / 100);
	if (scale <= 0.01) return null;
	const buffer = Buffer.from(source);
	for (let i = 0; i + 1 < layout.dataSize; i += 2) {
		const value = Math.round(buffer.readInt16LE(layout.dataOffset + i) * scale);
		buffer.writeInt16LE(Math.max(-32768, Math.min(32767, value)), layout.dataOffset + i);
	}
	return { buffer, scale };
}

/** 拿到「按 volume 缩放后的」wav 路径（按源文件+参数缓存在系统临时目录）。 */
function boostedWav(ctx, file, gain, volume, log) {
	if (process.platform !== "win32") return file;
	try {
		const source = readFileSync(file);
		const stamp = `${file}|${gain}|${volume}|${source.length}|${statSync(file).mtimeMs}`;
		const hash = createHash("sha1").update(stamp).digest("hex").slice(0, 12);
		const target = join(CACHE_DIR, `${hash}.wav`);
		if (existsSync(target)) return target;
		const boosted = boostWav(source, gain, volume);
		if (boosted === null) {
			log("info", `volume ${volume}% / gain ${gain}: ${file} 不需要或不支持处理，按原样播放`);
			return file;
		}
		mkdirSync(CACHE_DIR, { recursive: true });
		writeFileSync(target, boosted.buffer);
		log("info", `volume ${volume}% (gain ${boosted.scale.toFixed(2)}x) -> ${target}`);
		return target;
	} catch (error) {
		log("warn", `volume failed: ${String(error)}`);
		return file;
	}
}

/** 播放一个音频文件；立即返回，不阻塞宿主。 */
function playFile(ctx, file, report, volume = 100) {
	try {
		if (process.platform === "win32") {
			const escaped = file.replace(/'/gu, "''");
			const script = [
				"$ErrorActionPreference = 'Stop'",
				"$ProgressPreference = 'SilentlyContinue'",
				`$player = New-Object System.Media.SoundPlayer '${escaped}'`,
				"$player.PlaySync()"
			].join("; ");
			const encoded = Buffer.from(script, "utf16le").toString("base64");
			const started = Date.now();
			const child = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-EncodedCommand", encoded], {
				stdio: ["ignore", "ignore", "pipe"],
				windowsHide: true
			});
			let stderr = "";
			child.stderr?.on("data", (chunk) => {
				stderr = `${stderr}${String(chunk)}`.slice(-2000);
			});
			child.once("error", (error) => report?.(`powershell 启动失败: ${String(error)}`));
			child.once("exit", (code) => {
				const detail = stderr.trim();
				const ms = Date.now() - started;
				report?.(detail ? `powershell exit=${code} (${ms}ms) stderr: ${detail}` : `powershell exit=${code} (${ms}ms)`);
			});
			return;
		}
		if (process.platform === "darwin") {
			const v = (Math.min(100, Math.max(0, volume)) / 100).toFixed(2);
			const child = spawn("afplay", ["-v", v, file], { stdio: "ignore" });
			child.once("error", (error) => report?.(`afplay 启动失败: ${String(error)}`));
			return;
		}
		const child = spawn("paplay", [file], { stdio: "ignore" });
		child.once("error", (error) => report?.(`paplay 启动失败: ${String(error)}`));
	} catch (error) {
		report?.(`play failed: ${String(error)}`);
	}
}

const PREVIEW_PATH = "/sound-notify/preview";
const PREVIEW_BODY_LIMIT = 4096;

function sendJson(res, status, payload) {
	const body = Buffer.from(JSON.stringify(payload), "utf8");
	res.statusCode = status;
	res.setHeader("content-type", "application/json; charset=utf-8");
	res.setHeader("cache-control", "no-store");
	res.end(body);
}

async function readJsonBody(req) {
	const chunks = [];
	let total = 0;
	for await (const chunk of req) {
		const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
		total += buf.length;
		if (total > PREVIEW_BODY_LIMIT) return { error: "too-large" };
		chunks.push(buf);
	}
	if (total === 0) return { body: {} };
	try {
		const parsed = JSON.parse(Buffer.concat(chunks, total).toString("utf8"));
		return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? { body: parsed } : { error: "invalid-json" };
	} catch {
		return { error: "invalid-json" };
	}
}

export function apply(ctx, config) {
	const readSettings = () => normalizeConfig(config);

	const log = (level, message) => {
		state(ctx, level, message);
		if (!readSettings().debug) return;
		try {
			mkdirSync(CACHE_DIR, { recursive: true });
			if (existsSync(LOG_PATH) && statSync(LOG_PATH).size > LOG_LIMIT) writeFileSync(LOG_PATH, "");
			appendFileSync(LOG_PATH, `${new Date().toISOString()} ${level.toUpperCase()} ${message}\n`);
		} catch {}
	};

	const turnStarts = new Map();
	let lastPlayedAt = 0;

	const play = (settings, kind, sound) => {
		const file = resolveSound(sound);
		if (file === undefined) {
			log("warn", `unknown sound "${sound}" for ${kind}; use a preset name or a valid audio path`);
			return;
		}
		if (file === null) {
			log("info", `${kind}: sound is off`);
			return;
		}
		const now = Date.now();
		if (settings.cooldownMs > 0 && now - lastPlayedAt < settings.cooldownMs) {
			log("info", `${kind}: skipped (cooldown ${settings.cooldownMs}ms)`);
			return;
		}
		if (settings.volume <= 0) {
			log("info", `${kind}: volume is 0%, skipped`);
			return;
		}
		lastPlayedAt = now;
		const played = boostedWav(ctx, file, settings.gain, settings.volume, log);
		log("info", `${kind}: playing ${played}`);
		playFile(ctx, played, (detail) => log("info", `${kind}: ${detail}`), settings.volume);
	};

	/** 供配置页「测试播放 / 试听」按钮调用：按传入的实时音量与音效立即播放，不写配置也不受冷却限制。 */
	const preview = (payload) => {
		const settings = readSettings();
		const sound = typeof payload?.sound === "string" && oneLine(payload.sound) !== "" ? oneLine(payload.sound) : settings.turnEndSound;
		const rawVol = payload?.volume !== undefined ? Number(payload.volume) : settings.volume;
		const volume = Number.isFinite(rawVol) ? Math.min(100, Math.max(0, Math.round(rawVol))) : settings.volume;
		const rawGain = payload?.gain !== undefined ? Number(payload.gain) : settings.gain;
		const gain = Number.isFinite(rawGain) ? Math.min(8, Math.max(1, rawGain)) : settings.gain;

		const file = resolveSound(sound);
		if (file === undefined) {
			log("warn", `preview: unknown sound "${sound}"`);
			return { status: 400, body: { ok: false, error: "unknown-sound", sound } };
		}
		if (file === null) {
			log("info", "preview: sound is off");
			return { status: 200, body: { ok: true, skipped: "sound-off", sound, volume } };
		}
		if (volume <= 0) {
			log("info", "preview: volume is 0%, skipped");
			return { status: 200, body: { ok: true, skipped: "muted", sound, volume } };
		}
		const played = boostedWav(ctx, file, gain, volume, log);
		log("info", `preview (${sound} @ ${volume}%): playing ${played}`);
		playFile(ctx, played, (detail) => log("info", `preview: ${detail}`), volume);
		return { status: 200, body: { ok: true, sound, volume } };
	};

	const stopWeb = ctx.inject?.(["webServer"], (webCtx) => {
		webCtx.effect(
			() =>
				webCtx.webServer.register({
					kind: "exact",
					path: PREVIEW_PATH,
					handler: async (req, res) => {
						const rejection = webCtx.get?.("connection")?.requestRejection?.(req);
						if (rejection !== undefined) {
							res.statusCode = rejection;
							res.end();
							return;
						}
						if (req.method !== "POST") {
							res.statusCode = 405;
							res.setHeader("allow", "POST");
							res.end();
							return;
						}
						const parsed = await readJsonBody(req);
						if (parsed.error === "too-large") {
							sendJson(res, 413, { ok: false, error: "payload-too-large" });
							return;
						}
						if (parsed.error) {
							sendJson(res, 400, { ok: false, error: "invalid-json" });
							return;
						}
						const outcome = preview(parsed.body);
						sendJson(res, outcome.status, outcome.body);
					}
				}),
			"sound-notify: POST /sound-notify/preview"
		);
	});

	const isRoot = (settings, session) => settings.rootSessionsOnly !== true || session?.header?.parentSession === undefined;

	const stopEvent = ctx.on?.("session/event", (session, event) => {
		try {
			const type = event?.type;
			if (type === "turn/start") {
				turnStarts.set(session?.id, Date.now());
				return;
			}
			const settings = readSettings();
			if (!settings.enabled) return;

			if (type === "approval/asked") {
				if (!settings.onApproval || !isRoot(settings, session)) return;
				const tool = oneLine(event?.data?.toolName);
				const reason = oneLine(event?.data?.reason);
				play(settings, "approval", settings.approvalSound);
				log("info", `approval requested${tool ? ` by ${tool}` : ""}${reason ? `: ${reason}` : ""}`);
				return;
			}
			if (type !== "turn/end") return;
			if (!settings.onTurnEnd || !isRoot(settings, session)) return;

			const reason = oneLine(event?.data?.reason?.kind ?? "unknown");
			const startedAt = turnStarts.get(session?.id);
			turnStarts.delete(session?.id);
			const turnEndReasons = new Set(settings.turnEndReasons.map((value) => oneLine(value)));
			if (!turnEndReasons.has(reason)) {
				log("info", `turn-end:${reason}: reason not in list, ignored`);
				return;
			}
			if (settings.minTurnMs > 0 && startedAt !== undefined && Date.now() - startedAt < settings.minTurnMs) {
				log("info", `turn-end:${reason}: shorter than ${settings.minTurnMs}ms, ignored`);
				return;
			}
			play(settings, `turn-end:${reason}`, settings.turnEndSound);
		} catch (error) {
			log("warn", `handler error: ${String(error)}`);
		}
	});

	const stopDisposed = ctx.on?.("session/disposed", (session) => {
		try {
			turnStarts.delete(session?.id);
		} catch {}
	});

	const stopVolatile = ctx.on?.("loader/volatile-update", (paths) => {
		try {
			const s = readSettings();
			const changed = Array.isArray(paths) ? paths.map((p) => (Array.isArray(p) ? p.join(".") : String(p))).join(", ") : "";
			log("info", `volatile update (${changed || "config"}): enabled=${s.enabled}, volume ${s.volume}%, turn-end: ${s.onTurnEnd ? s.turnEndSound : "off"}, approval: ${s.onApproval ? s.approvalSound : "off"}`);
		} catch {}
	});

	const initial = readSettings();
	log("info", `ready 1.2.0 (volatile-schema: schemastery, preview: ${PREVIEW_PATH}, enabled=${initial.enabled}, turn-end: ${initial.onTurnEnd ? initial.turnEndSound : "off"}, approval: ${initial.onApproval ? initial.approvalSound : "off"}, volume ${initial.volume}%, gain ${initial.gain}x, reasons: ${initial.turnEndReasons.join("/")})`);

	if (initial.enabled && initial.playOnStart) play(initial, "self-test", initial.turnEndSound);

	return () => {
		try {
			stopWeb?.dispose?.();
			stopEvent?.();
			stopDisposed?.();
			stopVolatile?.();
		} catch {}
		turnStarts.clear();
		log("info", "stopped listening");
	};
}

/** 供离线自检使用：不启动 cordis，直接跑一遍播放逻辑。 */
export const __test = { DEFAULTS, PRESETS, PREVIEW_PATH, LOG_PATH, Config, unwrap, normalizeConfig, resolveSound, boostWav, boostedWav, playFile, REASON_LABEL };
