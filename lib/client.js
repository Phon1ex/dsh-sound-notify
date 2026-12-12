// 浏览器半区：在「插件 → 已安装插件 → 音效提醒 (dsh-sound-notify)」详情页里
// 直接通过 `plugins.bundle.config` 渲染音量滑动条、自定义主题下拉框、测试播放按钮与开关。
// - 配置读写：走 `ctx.configForms.get("sound-notify")`，保存后通过 Host 的 volatile config 原地生效。
// - 测试播放：POST `sound-notify/preview`，按当前滑块实时音量与选中音效立即试听，无需先点保存。
window.__ModuleLoader__.load({
	id: "dsh-sound-notify",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

		var React = require("react");
		var h = React.createElement;

		var BUNDLE_NAME = "dsh-sound-notify";
		var ENTRY_ID = "sound-notify";
		var PREVIEW_ROUTE = "sound-notify/preview";

		/** 与宿主插件里的 PRESETS 对应；`none` 表示静音。 */
		var SOUNDS = [
			["notify", "系统通知音（默认·完成）"],
			["notify2", "Windows 通知（旧版）"],
			["email", "邮件提示"],
			["messaging", "消息提示"],
			["ding", "叮（短）"],
			["chime", "风铃（默认·授权）"],
			["chord", "和弦"],
			["tada", "Tada（庆祝）"],
			["alert", "惊叹号（较响）"],
			["error", "错误提示"],
			["subtle", "轻微提示"],
			["none", "静音"]
		];

		var VOLUME_PRESETS = [0, 25, 50, 75, 100];

		var DEFAULTS = {
			enabled: true,
			onTurnEnd: true,
			turnEndSound: "notify",
			onApproval: true,
			approvalSound: "chime",
			rootSessionsOnly: true,
			volume: 100,
			minTurnMs: 0,
			cooldownMs: 300
		};

		var EDITABLE_KEYS = [
			"enabled",
			"onTurnEnd",
			"turnEndSound",
			"onApproval",
			"approvalSound",
			"rootSessionsOnly",
			"volume",
			"minTurnMs",
			"cooldownMs"
		];

		var STYLE = {
			card: {
				display: "flex",
				flexDirection: "column",
				gap: "14px",
				padding: "16px",
				borderRadius: "10px",
				border: "1px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.22))",
				background: "var(--dsw-alias-bg-layer-2, var(--dsw-alias-bg-base, transparent))",
				color: "var(--dsw-alias-label-primary, inherit)",
				fontSize: "13px"
			},
			headingRow: {
				display: "flex",
				alignItems: "center",
				justifyContent: "space-between",
				gap: "12px",
				flexWrap: "wrap"
			},
			heading: {
				margin: 0,
				fontSize: "14px",
				fontWeight: 600,
				lineHeight: "20px",
				color: "var(--dsw-alias-label-primary, inherit)"
			},
			divider: {
				height: "1px",
				background: "var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.16))",
				border: "none",
				margin: "2px 0"
			},
			row: {
				display: "flex",
				alignItems: "center",
				justifyContent: "space-between",
				gap: "16px",
				flexWrap: "wrap"
			},
			label: {
				display: "flex",
				flexDirection: "column",
				gap: "2px",
				minWidth: "160px",
				flex: "1 1 200px"
			},
			labelTitle: {
				fontWeight: 500,
				lineHeight: "18px",
				color: "var(--dsw-alias-label-primary, inherit)"
			},
			hint: {
				color: "var(--dsw-alias-label-tertiary, #6b7280)",
				fontSize: "12px",
				lineHeight: "16px"
			},
			control: {
				display: "flex",
				alignItems: "center",
				gap: "8px",
				flex: "0 0 auto"
			},
			volumeCol: {
				display: "flex",
				flexDirection: "column",
				alignItems: "flex-end",
				gap: "8px",
				flex: "0 0 auto"
			},
			slider: {
				width: "210px",
				cursor: "pointer",
				accentColor: "var(--dsw-alias-state-business-primary, #4176e6)"
			},
			valueBadge: {
				minWidth: "44px",
				textAlign: "right",
				fontVariantNumeric: "tabular-nums",
				fontSize: "13px",
				fontWeight: 600,
				color: "var(--dsw-alias-label-primary, inherit)"
			},
			presets: {
				display: "flex",
				alignItems: "center",
				gap: "6px",
				flexWrap: "wrap",
				justifyContent: "flex-end"
			},
			presetBtn: {
				padding: "3px 8px",
				borderRadius: "999px",
				border: "1px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.28))",
				background: "var(--dsw-alias-bg-layer-1, transparent)",
				color: "var(--dsw-alias-label-secondary, inherit)",
				fontSize: "11px",
				lineHeight: "16px",
				cursor: "pointer"
			},
			presetBtnActive: {
				padding: "3px 8px",
				borderRadius: "999px",
				border: "1px solid var(--dsw-alias-state-business-primary, #4176e6)",
				background: "var(--dsw-alias-state-business-primary, #4176e6)",
				color: "#ffffff",
				fontSize: "11px",
				lineHeight: "16px",
				cursor: "pointer"
			},
			testBtn: {
				display: "inline-flex",
				alignItems: "center",
				gap: "5px",
				padding: "5px 11px",
				borderRadius: "6px",
				border: "1px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.3))",
				background: "var(--dsw-alias-bg-layer-1, transparent)",
				color: "var(--dsw-alias-label-primary, inherit)",
				font: "inherit",
				fontSize: "12px",
				lineHeight: "18px",
				cursor: "pointer",
				whiteSpace: "nowrap"
			},
			testBtnDisabled: {
				display: "inline-flex",
				alignItems: "center",
				gap: "5px",
				padding: "5px 11px",
				borderRadius: "6px",
				border: "1px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.2))",
				background: "var(--dsw-alias-bg-layer-1, transparent)",
				color: "var(--dsw-alias-label-tertiary, #6b7280)",
				font: "inherit",
				fontSize: "12px",
				lineHeight: "18px",
				cursor: "not-allowed",
				opacity: 0.6,
				whiteSpace: "nowrap"
			},
			selectWrap: {
				position: "relative",
				minWidth: "204px"
			},
			selectTrigger: {
				display: "flex",
				alignItems: "center",
				justifyContent: "space-between",
				gap: "8px",
				width: "100%",
				padding: "6px 10px",
				borderRadius: "6px",
				border: "1px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.3))",
				background: "var(--dsw-alias-bg-layer-1, var(--dsw-alias-bg-base, transparent))",
				color: "var(--dsw-alias-label-primary, inherit)",
				font: "inherit",
				textAlign: "left",
				cursor: "pointer"
			},
			selectTriggerDisabled: {
				display: "flex",
				alignItems: "center",
				justifyContent: "space-between",
				gap: "8px",
				width: "100%",
				padding: "6px 10px",
				borderRadius: "6px",
				border: "1px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.2))",
				background: "var(--dsw-alias-bg-layer-1, var(--dsw-alias-bg-base, transparent))",
				color: "var(--dsw-alias-label-tertiary, #6b7280)",
				font: "inherit",
				textAlign: "left",
				cursor: "not-allowed",
				opacity: 0.65
			},
			selectLabel: {
				overflow: "hidden",
				textOverflow: "ellipsis",
				whiteSpace: "nowrap"
			},
			selectMenu: {
				position: "absolute",
				top: "calc(100% + 4px)",
				right: 0,
				minWidth: "100%",
				maxHeight: "240px",
				overflowY: "auto",
				zIndex: 60,
				padding: "4px",
				borderRadius: "8px",
				border: "1px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.35))",
				background: "var(--dsw-alias-bg-layer-1, var(--dsw-alias-bg-base))",
				boxShadow: "var(--dsw-elevation-panel, 0 8px 24px rgba(0, 0, 0, 0.28))",
				display: "flex",
				flexDirection: "column",
				gap: "2px"
			},
			selectOption: {
				display: "flex",
				alignItems: "center",
				justifyContent: "space-between",
				gap: "10px",
				width: "100%",
				padding: "6px 10px",
				borderRadius: "6px",
				border: "none",
				background: "transparent",
				color: "var(--dsw-alias-label-primary, inherit)",
				font: "inherit",
				textAlign: "left",
				cursor: "pointer",
				whiteSpace: "nowrap"
			},
			selectOptionHover: {
				display: "flex",
				alignItems: "center",
				justifyContent: "space-between",
				gap: "10px",
				width: "100%",
				padding: "6px 10px",
				borderRadius: "6px",
				border: "none",
				background: "var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.16))",
				color: "var(--dsw-alias-label-primary, inherit)",
				font: "inherit",
				textAlign: "left",
				cursor: "pointer",
				whiteSpace: "nowrap"
			},
			selectOptionSelected: {
				color: "var(--dsw-alias-state-business-primary, #4176e6)",
				fontWeight: 600
			},
			numberInput: {
				width: "108px",
				padding: "5px 8px",
				borderRadius: "6px",
				border: "1px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.3))",
				background: "var(--dsw-alias-bg-layer-1, var(--dsw-alias-bg-base, transparent))",
				color: "var(--dsw-alias-label-primary, inherit)",
				font: "inherit",
				textAlign: "right",
				fontVariantNumeric: "tabular-nums"
			},
			footer: {
				display: "flex",
				alignItems: "center",
				gap: "10px",
				flexWrap: "wrap",
				paddingTop: "4px"
			},
			buttonPrimary: {
				padding: "6px 16px",
				borderRadius: "6px",
				border: "1px solid transparent",
				background: "var(--dsw-alias-state-business-primary, #4176e6)",
				color: "#ffffff",
				font: "inherit",
				fontWeight: 500,
				cursor: "pointer"
			},
			buttonDisabled: {
				padding: "6px 16px",
				borderRadius: "6px",
				border: "1px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.25))",
				background: "transparent",
				color: "var(--dsw-alias-label-tertiary, #6b7280)",
				font: "inherit",
				cursor: "not-allowed",
				opacity: 0.65
			},
			buttonGhost: {
				padding: "6px 14px",
				borderRadius: "6px",
				border: "1px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.3))",
				background: "var(--dsw-alias-bg-layer-1, transparent)",
				color: "var(--dsw-alias-label-primary, inherit)",
				font: "inherit",
				cursor: "pointer"
			},
			notice: {
				color: "var(--dsw-alias-label-tertiary, #6b7280)",
				fontSize: "12px",
				lineHeight: "18px",
				margin: 0
			},
			saved: {
				color: "var(--dsw-alias-state-success-primary, #22c55e)",
				fontSize: "12px",
				lineHeight: "18px"
			},
			error: {
				color: "var(--dsw-alias-state-error-primary, #cf222e)",
				fontSize: "12px",
				lineHeight: "18px"
			}
		};

		/** 调用宿主 POST /sound-notify/preview，兼容桌面端 __DSH_TRANSPORT__.fetch 与浏览器 fetch。 */
		function previewSound(sound, volume) {
			var transport = typeof globalThis !== "undefined" ? globalThis.__DSH_TRANSPORT__ : undefined;
			var fetcher =
				transport && typeof transport.fetch === "function"
					? function (url, init) {
							return transport.fetch(url, init);
					  }
					: function (url, init) {
							return fetch(url, init);
					  };
			return fetcher(PREVIEW_ROUTE, {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ sound: sound, volume: volume })
			}).then(function (res) {
				return res
					.json()
					.catch(function () {
						return null;
					})
					.then(function (data) {
						if (!res.ok) {
							var msg = (data && data.error) || "HTTP " + res.status;
							throw new Error(msg);
						}
						return data || { ok: true };
					});
			});
		}

		function useFormSnapshot(form) {
			if (typeof React.useSyncExternalStore === "function") {
				return React.useSyncExternalStore(
					function (listener) {
						return form.subscribe(listener);
					},
					function () {
						return form.getSnapshot();
					},
					function () {
						return form.getSnapshot();
					}
				);
			}
			var state = React.useState(function () {
				return form.getSnapshot();
			});
			var snapshot = state[0];
			var setSnapshot = state[1];
			React.useEffect(
				function () {
					setSnapshot(form.getSnapshot());
					return form.subscribe(function () {
						setSnapshot(form.getSnapshot());
					});
				},
				[form]
			);
			return snapshot;
		}

		function ToggleSwitch(props) {
			var checked = Boolean(props.checked);
			var disabled = Boolean(props.disabled);
			var trackStyle = {
				position: "relative",
				display: "inline-flex",
				alignItems: "center",
				width: "36px",
				height: "20px",
				padding: "2px",
				borderRadius: "999px",
				border: "none",
				background: checked
					? "var(--dsw-alias-state-business-primary, #4176e6)"
					: "var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.35))",
				cursor: disabled ? "not-allowed" : "pointer",
				opacity: disabled ? 0.55 : 1,
				transition: "background 120ms ease"
			};
			var thumbStyle = {
				width: "16px",
				height: "16px",
				borderRadius: "50%",
				background: "#ffffff",
				boxShadow: "0 1px 2px rgba(0, 0, 0, 0.25)",
				transform: checked ? "translateX(16px)" : "translateX(0)",
				transition: "transform 120ms ease"
			};
			return h(
				"button",
				{
					type: "button",
					role: "switch",
					"aria-checked": checked,
					"aria-label": props.label,
					disabled: disabled,
					style: trackStyle,
					onClick: function () {
						if (!disabled) props.onChange(!checked);
					}
				},
				h("span", { style: thumbStyle })
			);
		}

		function PlayIcon() {
			return h(
				"svg",
				{
					width: 12,
					height: 12,
					viewBox: "0 0 12 12",
					fill: "currentColor",
					"aria-hidden": "true"
				},
				h("path", { d: "M2.5 1.8a.6.6 0 0 1 .9-.52l7 4.2a.6.6 0 0 1 0 1.04l-7 4.2a.6.6 0 0 1-.9-.52V1.8z" })
			);
		}

		function ChevronIcon(props) {
			return h(
				"svg",
				{
					width: 12,
					height: 12,
					viewBox: "0 0 12 12",
					fill: "none",
					stroke: "currentColor",
					strokeWidth: 1.6,
					strokeLinecap: "round",
					strokeLinejoin: "round",
					"aria-hidden": "true",
					style: {
						flex: "0 0 auto",
						transform: props.open ? "rotate(180deg)" : "rotate(0deg)",
						transition: "transform 120ms ease"
					}
				},
				h("path", { d: "M2.5 4.5 6 8l3.5-3.5" })
			);
		}

		/** 自定义主题感知下拉框：深浅色主题下均使用不透明面板与高对比文字。 */
		function SoundSelect(props) {
			var openState = React.useState(false);
			var open = openState[0];
			var setOpen = openState[1];

			var hoverState = React.useState(-1);
			var hoverIdx = hoverState[0];
			var setHoverIdx = hoverState[1];

			var wrapRef = React.useRef(null);

			var options = SOUNDS.slice();
			var known = options.some(function (item) {
				return item[0] === props.value;
			});
			if (!known && props.value) {
				options.unshift([props.value, "自定义：" + props.value]);
			}

			var selectedIdx = options.findIndex(function (item) {
				return item[0] === props.value;
			});
			var currentLabel = selectedIdx >= 0 ? options[selectedIdx][1] : props.value || "未选择";

			React.useEffect(
				function () {
					if (props.disabled && open) setOpen(false);
				},
				[props.disabled, open]
			);

			React.useEffect(
				function () {
					if (!open || typeof document === "undefined") return;
					function onMouseDown(event) {
						if (wrapRef.current && !wrapRef.current.contains(event.target)) {
							setOpen(false);
						}
					}
					function onKeyDown(event) {
						if (event.key === "Escape") {
							setOpen(false);
						}
					}
					document.addEventListener("mousedown", onMouseDown);
					document.addEventListener("keydown", onKeyDown);
					return function () {
						document.removeEventListener("mousedown", onMouseDown);
						document.removeEventListener("keydown", onKeyDown);
					};
				},
				[open]
			);

			function toggleOpen() {
				if (props.disabled) return;
				setOpen(function (prev) {
					var next = !prev;
					if (next) setHoverIdx(selectedIdx >= 0 ? selectedIdx : 0);
					return next;
				});
			}

			function choose(id) {
				setOpen(false);
				if (id !== props.value) props.onChange(id);
			}

			function onTriggerKeyDown(event) {
				if (props.disabled) return;
				if (event.key === "ArrowDown" || event.key === "ArrowUp") {
					event.preventDefault();
					if (!open) {
						setOpen(true);
						setHoverIdx(selectedIdx >= 0 ? selectedIdx : 0);
						return;
					}
					var delta = event.key === "ArrowDown" ? 1 : -1;
					setHoverIdx(function (prev) {
						var base = prev < 0 ? Math.max(0, selectedIdx) : prev;
						return (base + delta + options.length) % options.length;
					});
				} else if (event.key === "Enter" || event.key === " ") {
					if (open && hoverIdx >= 0 && hoverIdx < options.length) {
						event.preventDefault();
						choose(options[hoverIdx][0]);
					}
				} else if (event.key === "Escape" && open) {
					event.preventDefault();
					setOpen(false);
				}
			}

			return h(
				"div",
				{ ref: wrapRef, style: STYLE.selectWrap },
				h(
					"button",
					{
						type: "button",
						"aria-label": props.label,
						"aria-haspopup": "listbox",
						"aria-expanded": open,
						disabled: props.disabled,
						style: props.disabled ? STYLE.selectTriggerDisabled : STYLE.selectTrigger,
						onClick: toggleOpen,
						onKeyDown: onTriggerKeyDown
					},
					h("span", { style: STYLE.selectLabel }, currentLabel),
					h(ChevronIcon, { open: open })
				),
				open
					? h(
							"div",
							{
								role: "listbox",
								"aria-label": props.label,
								style: STYLE.selectMenu
							},
							options.map(function (item, index) {
								var id = item[0];
								var text = item[1];
								var isSelected = id === props.value;
								var isHovered = index === hoverIdx;
								var optStyle = Object.assign(
									{},
									isHovered ? STYLE.selectOptionHover : STYLE.selectOption,
									isSelected ? STYLE.selectOptionSelected : null
								);
								return h(
									"button",
									{
										type: "button",
										role: "option",
										"aria-selected": isSelected,
										key: id,
										style: optStyle,
										onMouseEnter: function () {
											setHoverIdx(index);
										},
										onMouseLeave: function () {
											setHoverIdx(-1);
										},
										onClick: function () {
											choose(id);
										}
									},
									h("span", null, text),
									isSelected ? h("span", { "aria-hidden": "true" }, "✓") : null
								);
							})
					  )
					: null
			);
		}

		function toggleRow(label, hintText, checked, disabled, onChange) {
			return h(
				"div",
				{ style: STYLE.row, key: label },
				h(
					"div",
					{ style: STYLE.label },
					h("span", { style: STYLE.labelTitle }, label),
					hintText ? h("span", { style: STYLE.hint }, hintText) : null
				),
				h("div", { style: STYLE.control }, h(ToggleSwitch, { label: label, checked: checked, disabled: disabled, onChange: onChange }))
			);
		}

		function numberRow(label, hintText, value, step, disabled, onChange) {
			return h(
				"div",
				{ style: STYLE.row, key: label },
				h(
					"div",
					{ style: STYLE.label },
					h("span", { style: STYLE.labelTitle }, label),
					hintText ? h("span", { style: STYLE.hint }, hintText) : null
				),
				h(
					"div",
					{ style: STYLE.control },
					h("input", {
						type: "number",
						"aria-label": label,
						min: 0,
						step: step,
						value: value,
						disabled: disabled,
						style: STYLE.numberInput,
						onChange: function (event) {
							var parsed = Number(event.target.value);
							onChange(Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed) : 0);
						}
					}),
					h("span", { style: STYLE.hint }, "ms")
				)
			);
		}

		function normalizeView(raw) {
			var src = raw && typeof raw === "object" ? raw : {};
			var vol = Number(src.volume);
			var minTurn = Number(src.minTurnMs);
			var cooldown = Number(src.cooldownMs);
			return {
				enabled: src.enabled !== undefined ? Boolean(src.enabled) : DEFAULTS.enabled,
				onTurnEnd: src.onTurnEnd !== undefined ? Boolean(src.onTurnEnd) : DEFAULTS.onTurnEnd,
				turnEndSound: typeof src.turnEndSound === "string" && src.turnEndSound.trim() !== "" ? src.turnEndSound.trim() : DEFAULTS.turnEndSound,
				onApproval: src.onApproval !== undefined ? Boolean(src.onApproval) : DEFAULTS.onApproval,
				approvalSound: typeof src.approvalSound === "string" && src.approvalSound.trim() !== "" ? src.approvalSound.trim() : DEFAULTS.approvalSound,
				rootSessionsOnly: src.rootSessionsOnly !== undefined ? Boolean(src.rootSessionsOnly) : DEFAULTS.rootSessionsOnly,
				volume: Number.isFinite(vol) ? Math.min(100, Math.max(0, Math.round(vol))) : DEFAULTS.volume,
				minTurnMs: Number.isFinite(minTurn) && minTurn >= 0 ? Math.round(minTurn) : DEFAULTS.minTurnMs,
				cooldownMs: Number.isFinite(cooldown) && cooldown >= 0 ? Math.round(cooldown) : DEFAULTS.cooldownMs
			};
		}

		function makeConfigPage(form) {
			return function SoundNotifyConfigPage(props) {
				var snapshot = useFormSnapshot(form);
				var serverView = normalizeView(snapshot && snapshot.value);
				var statusKind = snapshot ? snapshot.status : "loading";
				var writable = statusKind === "ready" && snapshot.writable !== false;

				var draftState = React.useState(null);
				var draft = draftState[0];
				var setDraft = draftState[1];

				var saveState = React.useState("idle");
				var saveStatus = saveState[0];
				var setSaveStatus = saveState[1];

				var previewState = React.useState({ busy: false, kind: "idle", text: "" });
				var preview = previewState[0];
				var setPreview = previewState[1];

				var savingRef = React.useRef(false);
				var previewTimerRef = React.useRef(null);
				var revision = snapshot ? snapshot.revision : undefined;

				React.useEffect(
					function () {
						if (!savingRef.current) {
							setDraft(null);
							setSaveStatus("idle");
						}
					},
					[revision]
				);

				React.useEffect(function () {
					return function () {
						if (previewTimerRef.current !== null) clearTimeout(previewTimerRef.current);
					};
				}, []);

				var view = draft || serverView;
				var dirty = EDITABLE_KEYS.some(function (key) {
					return view[key] !== serverView[key];
				});

				if (props && props.view === "summary") {
					return h("span", null, "结束 " + view.turnEndSound + " · 授权 " + view.approvalSound + " · 音量 " + view.volume + "%");
				}

				function update(key, value) {
					var next = Object.assign({}, view);
					next[key] = value;
					setDraft(next);
					if (saveStatus !== "idle") setSaveStatus("idle");
				}

				function showPreviewFeedback(kind, text) {
					if (previewTimerRef.current !== null) clearTimeout(previewTimerRef.current);
					setPreview({ busy: false, kind: kind, text: text });
					previewTimerRef.current = setTimeout(function () {
						previewTimerRef.current = null;
						setPreview({ busy: false, kind: "idle", text: "" });
					}, 2600);
				}

				function triggerPreview(soundName) {
					if (preview.busy) return;
					if (view.volume <= 0) {
						showPreviewFeedback("notice", "当前音量为静音（0%），调高后再试听");
						return;
					}
					if (!soundName || soundName === "none") {
						showPreviewFeedback("notice", "当前音效已设为静音");
						return;
					}
					if (previewTimerRef.current !== null) {
						clearTimeout(previewTimerRef.current);
						previewTimerRef.current = null;
					}
					setPreview({ busy: true, kind: "notice", text: "正在播放…" });
					previewSound(soundName, view.volume).then(
						function (res) {
							if (res && res.skipped === "muted") {
								showPreviewFeedback("notice", "当前音量为静音（0%）");
							} else if (res && res.skipped === "sound-off") {
								showPreviewFeedback("notice", "当前音效已设为静音");
							} else {
								showPreviewFeedback("ok", "已试听（" + view.volume + "%）");
							}
						},
						function (err) {
							showPreviewFeedback("error", "试听失败：" + (err && err.message ? err.message : "请确认插件已启用"));
						}
					);
				}

				function save() {
					if (!writable || saveStatus === "saving") return;
					var ops = EDITABLE_KEYS.filter(function (key) {
						return view[key] !== serverView[key];
					}).map(function (key) {
						return {
							op: "set",
							path: [key],
							value: view[key]
						};
					});
					if (ops.length === 0) {
						setDraft(null);
						return;
					}
					savingRef.current = true;
					setSaveStatus("saving");
					form.mutate(ops).then(
						function (ok) {
							savingRef.current = false;
							if (ok) {
								setDraft(null);
								setSaveStatus("saved");
							} else {
								setSaveStatus("failed");
							}
						},
						function () {
							savingRef.current = false;
							setSaveStatus("failed");
						}
					);
				}

				function discard() {
					setDraft(null);
					setSaveStatus("idle");
				}

				if (statusKind === "loading") {
					return h(
						"div",
						{ style: STYLE.card },
						h("h4", { style: STYLE.heading }, "音效与音量设置"),
						h("p", { style: STYLE.notice }, "正在读取当前配置…")
					);
				}

				if (statusKind === "unavailable") {
					return h(
						"div",
						{ style: STYLE.card },
						h("h4", { style: STYLE.heading }, "音效与音量设置"),
						h(
							"p",
							{ style: STYLE.notice },
							"未能从 Host 读取到 sound-notify 的实时配置表单。请确认插件已启用；若刚安装或升级插件，重启一次 DeepSeek Harness 后即可在此调节音量和音效。"
						)
					);
				}

				var controlsDisabled = !writable || saveStatus === "saving";
				var volumePreviewTarget =
					view.turnEndSound && view.turnEndSound !== "none"
						? view.turnEndSound
						: view.approvalSound && view.approvalSound !== "none"
							? view.approvalSound
							: "notify";

				return h(
					"div",
					{ style: STYLE.card, "data-sound-notify-config": "true" },
					h(
						"div",
						{ style: STYLE.headingRow },
						h("h4", { style: STYLE.heading }, "音效与音量设置"),
						preview.text
							? h(
									"span",
									{
										role: preview.kind === "error" ? "alert" : "status",
										style: preview.kind === "error" ? STYLE.error : preview.kind === "ok" ? STYLE.saved : STYLE.notice
									},
									preview.text
							  )
							: null
					),
					toggleRow(
						"启用音效提醒",
						"关闭后完全不响（插件仍保持运行，可随时重新打开）",
						view.enabled,
						controlsDisabled,
						function (value) {
							update("enabled", value);
						}
					),
					h("hr", { style: STYLE.divider }),
					h(
						"div",
						{ style: STYLE.row },
						h(
							"div",
							{ style: STYLE.label },
							h("span", { style: STYLE.labelTitle }, "播放音量"),
							h("span", { style: STYLE.hint }, "100% = 不削波的最大响度，0% = 静音（拖动后可直接点「测试播放」试听）")
						),
						h(
							"div",
							{ style: STYLE.volumeCol },
							h(
								"div",
								{ style: STYLE.control },
								h("input", {
									type: "range",
									"aria-label": "播放音量",
									min: 0,
									max: 100,
									step: 1,
									value: view.volume,
									disabled: controlsDisabled,
									style: STYLE.slider,
									onChange: function (event) {
										update("volume", Number(event.target.value));
									}
								}),
								h("span", { style: STYLE.valueBadge }, view.volume === 0 ? "静音" : view.volume + "%"),
								h(
									"button",
									{
										type: "button",
										"aria-label": "测试播放当前音量",
										disabled: preview.busy,
										style: preview.busy ? STYLE.testBtnDisabled : STYLE.testBtn,
										onClick: function () {
											triggerPreview(volumePreviewTarget);
										}
									},
									h(PlayIcon),
									"测试播放"
								)
							),
							h(
								"div",
								{ style: STYLE.presets },
								VOLUME_PRESETS.map(function (pct) {
									var active = view.volume === pct;
									return h(
										"button",
										{
											type: "button",
											key: pct,
											disabled: controlsDisabled,
											style: active ? STYLE.presetBtnActive : STYLE.presetBtn,
											onClick: function () {
												update("volume", pct);
											}
										},
										pct === 0 ? "静音" : pct + "%"
									);
								})
							)
						)
					),
					h("hr", { style: STYLE.divider }),
					toggleRow(
						"任务完成时提醒",
						"一轮任务正常结束时播放提示音",
						view.onTurnEnd,
						controlsDisabled,
						function (value) {
							update("onTurnEnd", value);
						}
					),
					h(
						"div",
						{ style: STYLE.row },
						h(
							"div",
							{ style: STYLE.label },
							h("span", { style: STYLE.labelTitle }, "任务完成音效"),
							h("span", { style: STYLE.hint }, "任务完成时播放的系统音效")
						),
						h(
							"div",
							{ style: STYLE.control },
							h(SoundSelect, {
								label: "任务完成音效",
								value: view.turnEndSound,
								disabled: controlsDisabled || !view.onTurnEnd,
								onChange: function (value) {
									update("turnEndSound", value);
								}
							}),
							h(
								"button",
								{
									type: "button",
									"aria-label": "试听任务完成音效",
									disabled: preview.busy || view.turnEndSound === "none",
									style: preview.busy || view.turnEndSound === "none" ? STYLE.testBtnDisabled : STYLE.testBtn,
									onClick: function () {
										triggerPreview(view.turnEndSound);
									}
								},
								h(PlayIcon),
								"试听"
							)
						)
					),
					h("hr", { style: STYLE.divider }),
					toggleRow(
						"需要授权时提醒",
						"Agent 请求批准操作（如提权或危险命令）时播放提示音",
						view.onApproval,
						controlsDisabled,
						function (value) {
							update("onApproval", value);
						}
					),
					h(
						"div",
						{ style: STYLE.row },
						h(
							"div",
							{ style: STYLE.label },
							h("span", { style: STYLE.labelTitle }, "需要授权音效"),
							h("span", { style: STYLE.hint }, "请求授权时播放的系统音效")
						),
						h(
							"div",
							{ style: STYLE.control },
							h(SoundSelect, {
								label: "需要授权音效",
								value: view.approvalSound,
								disabled: controlsDisabled || !view.onApproval,
								onChange: function (value) {
									update("approvalSound", value);
								}
							}),
							h(
								"button",
								{
									type: "button",
									"aria-label": "试听需要授权音效",
									disabled: preview.busy || view.approvalSound === "none",
									style: preview.busy || view.approvalSound === "none" ? STYLE.testBtnDisabled : STYLE.testBtn,
									onClick: function () {
										triggerPreview(view.approvalSound);
									}
								},
								h(PlayIcon),
								"试听"
							)
						)
					),
					h("hr", { style: STYLE.divider }),
					toggleRow(
						"仅对主会话提醒",
						"忽略 subagent 子会话的结束与授权事件",
						view.rootSessionsOnly,
						controlsDisabled,
						function (value) {
							update("rootSessionsOnly", value);
						}
					),
					numberRow(
						"短任务不提醒",
						"一轮任务短于该时长时不响；0 表示一律提醒",
						view.minTurnMs,
						500,
						controlsDisabled,
						function (value) {
							update("minTurnMs", value);
						}
					),
					numberRow(
						"提醒最小间隔",
						"两条提醒间隔小于该值时合并，避免叠音",
						view.cooldownMs,
						100,
						controlsDisabled,
						function (value) {
							update("cooldownMs", value);
						}
					),
					h(
						"div",
						{ style: STYLE.footer },
						h(
							"button",
							{
								type: "button",
								style: writable && dirty && saveStatus !== "saving" ? STYLE.buttonPrimary : STYLE.buttonDisabled,
								disabled: !writable || !dirty || saveStatus === "saving",
								onClick: save
							},
							saveStatus === "saving" ? "保存中…" : "保存"
						),
						h(
							"button",
							{
								type: "button",
								style: dirty && !controlsDisabled ? STYLE.buttonGhost : STYLE.buttonDisabled,
								disabled: !dirty || controlsDisabled,
								onClick: discard
							},
							"撤销修改"
						),
						saveStatus === "saved" ? h("span", { style: STYLE.saved, role: "status" }, "已保存，立即生效") : null,
						saveStatus === "failed" ? h("span", { style: STYLE.error, role: "alert" }, "保存失败，请重试或查看日志") : null,
						!writable ? h("span", { style: STYLE.notice }, "当前 profile 配置为只读，无法在此修改") : null
					)
				);
			};
		}

		var name = "dsh-sound-notify";
		var inject = ["slots", "configForms"];

		function apply(ctx) {
			var form = ctx.configForms.get(ENTRY_ID);
			var ConfigPage = makeConfigPage(form);
			ctx.slots.inject("plugins.bundle.config", function () {
				return ctx.slots.register(
					{
						name: "plugins.bundle.config",
						key: BUNDLE_NAME
					},
					ConfigPage
				);
			});
		}

		exports.name = name;
		exports.apply = apply;
		exports.inject = inject;
		return module.exports;
	}
});
