/// <reference lib="webworker" />

import { FilesetResolver } from "@mediapipe/tasks-vision";
import { MEDIAPIPE_WASM_ROOT } from "../runtime-assets.js";

type WasmFileset = Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>;

type MediaPipeWorkerGlobal = typeof globalThis & {
  import?: (url: string) => Promise<void>;
  ModuleFactory?: unknown;
  custom_dbg?: (...args: unknown[]) => void;
};

/**
 * Resolve the MediaPipe vision WASM fileset from inside a module worker.
 *
 * MediaPipe loads its WASM glue with `importScripts()`. Module workers (which
 * Vite emits for `new Worker(..., { type: "module" })`) do not allow that, so
 * MediaPipe falls back to calling `self.import(url)`, which it expects the host
 * to provide, and then reads `self.ModuleFactory`. With no shim, init fails
 * with "self.import is not a function" and the task is skipped.
 *
 * We install that shim and request the ES-module build of the glue
 * (`useModule: true` -> vision_wasm_module_internal.js, which ends in
 * `export default ModuleFactory`), then publish its default export where
 * MediaPipe looks for it.
 */
export function resolveVisionFilesetInWorker(): Promise<WasmFileset> {
  const scope = self as MediaPipeWorkerGlobal;
  // The module build's logging path calls a bare global `custom_dbg` that it
  // never defines; without this, the first debug log throws a ReferenceError.
  scope.custom_dbg ??= (...args: unknown[]) => console.debug(...args);
  scope.import ??= async (url: string) => {
    const mod = (await import(/* @vite-ignore */ url)) as { default: unknown };
    scope.ModuleFactory = mod.default;
  };
  return FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_ROOT, true);
}
