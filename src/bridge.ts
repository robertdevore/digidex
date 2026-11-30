import { invoke } from "@tauri-apps/api/core";
export async function command<T = unknown>(
  action: string,
  args: unknown = {},
  dry_run = false,
): Promise<T> {
  try {
    return await invoke<T>("execute", { request: { action, args, dry_run } });
  } catch (e) {
    throw new Error(
      typeof e === "object" && e !== null && "message" in e
        ? String(e.message)
        : String(e),
    );
  }
}
export async function download(name: string, text: string, _type = "application/json") {
  try {
    const result = await command<{path:string}>("save_export", {name,text});
    window.dispatchEvent(new CustomEvent("digidex-notice", {detail:`Export saved: ${result.path}`}));
  } catch(e) {
    window.dispatchEvent(new CustomEvent("digidex-notice", {detail:String(e)}));
  }
}
