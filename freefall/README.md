# Freefall for Orca

Freefall's voice-and-screen agent systems, integrated into the main **Orca** Android app. The app
still ships as Orca (`dev.orca.app`); Freefall is a feature inside it, reachable from the ✨ button
in the Home feed header or the `/freefall` route. "Orcadive" was only a working name and is not used.

This directory vendors the upstream Freefall source verbatim for reference and parity:

| Path | Upstream |
|---|---|
| `freefall-src/` | `src/freefall/**/*.py` — brain loop, voice/VAD/STT, capture, act/executor, decide backends, safety gate, telemetry, live mode, providers, tasks, server |
| `freefall-protocol/` | `protocol/freefall-protocol.v1.json` + protocol README (brain-server wire schema) |
| `freefall-clients/` | `clients/**` — Rust brain/gate, brain/lines, brain/pycompat, core, linux |
| `FREEFALL-README.md` | Full upstream README (install, features, command grammar, safety, privacy, benchmarks) |

## Where each system lives in the app

The Android client cannot inject native mouse/keyboard events or use ScreenCaptureKit the way the
macOS app does. Those systems are driven through Orca's paired-desktop RPC instead, so the phone
acts on the computer that Orca is running on.

| Freefall subsystem | In-app implementation |
|---|---|
| Brain loop (`brain/loop.py`), stream guard, prompt | `mobile/src/freefall/freefall-engine.ts` — streamed line loop, per-turn dispatch, abort, six clocks |
| Command grammar (`commands.py`), instant commands (`instant.py`), draw/point verbs | `mobile/src/freefall/freefall-command-grammar.ts` — line parser, instant grammar, aliases, safety gate |
| Safety (`safety/gate.py`, acting, killswitch) + four modes | `freefall-command-grammar.ts::safetyGate` + `freefall-types.ts` (`dry-run`/`background`/`drive`/`guide`), Esc/abort in engine |
| Decide backends (`decide/*`) | decision phase in `freefall-engine.ts` + configurable `decisionModel` |
| Providers (`providers/*`) | `plannerModel`/`decisionModel` `vendor:model` strings sent to the paired agent |
| Audio / VAD / STT / voice (`audio/*`, `live/*`) | `mobile/src/freefall/freefall-voice.ts` + Orca `speech.dictation.*` RPC; local STT and STT language in settings |
| Screen / elements (`capture/*`, `elements.py`) | `freefall-rpc.ts` best-effort `screen.capture` + agent accessibility text; element `#N` addressing in the grammar |
| Act / executor (`act/*`, `point/*`) | `freefall-rpc.ts::freefallExecute` forwards command lines to the paired agent |
| Companion, modes, settings, history, routines | `FreefallScreen.tsx`, `FreefallCompanion.tsx`, `FreefallSettingsSheet.tsx`, `FreefallHistorySheet.tsx` |
| Telemetry six clocks (`telemetry.py`, `clock.py`) | `freefall-types.ts::FreefallClock`, recorded per session and shown in the history sheet |
| Protocol v1, brain server, MCP server, Rust clients | Vendored verbatim under `freefall-src`, `freefall-protocol`, `freefall-clients` |

## Notes

- The command line stays dry-run by default; Drive mode is an explicit opt-in inside the app.
- Sending, deleting, paying and credentials are gated for confirmation; pass `confirmRisky` in
  settings to require it. Private mode restricts capture and never reads password fields.
- All settings and session history are stored locally on the phone (`freefall-storage.ts`).

## Build

```bash
cd /workspace/orca
ANDROID_HOME=/opt/android-sdk ORCA_METRO_WORKERS=2 ./scripts/build-android.sh arm64-v8a
```

APK: `mobile/android/app/build/outputs/apk/release/app-release.apk`
