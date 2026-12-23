# Background Remover

Local, offline background removal for TodoDesk.

## Model

| Item | Value |
|------|--------|
| Model | **u2netp** (U²-Net portable) |
| Format | ONNX (~4.6 MB) |
| License | **Apache-2.0** (Qin et al., [U-2-Net](https://github.com/xuebinqin/U-2-Net)) |
| ONNX source | [rembg](https://github.com/danielgatis/rembg) release asset (MIT tooling) |
| SHA-256 | `309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8` |
| Storage | `%APPDATA%/TodoDesk/bg-remove/models/` (not in the installer) |

Rejected alternatives for this app: `@imgly/background-removal-node` (AGPL), BRIA RMBG weights (CC BY-NC).

## Runtime

- `onnxruntime-web` — WASM inference (avoids fragile native ORT DLLs on Windows/Electron)
- `sharp` — decode / mask / compose / export

Images never leave the machine. Original files are never overwritten.
