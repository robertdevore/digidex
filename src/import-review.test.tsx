// @vitest-environment jsdom
import { act } from "react";
import type { Root } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { command } from "./bridge";

const mounted = vi.hoisted(() => ({ root: null as Root | null }));
vi.mock("react-dom/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-dom/client")>();
  return {
    ...actual,
    createRoot: (...args: Parameters<typeof actual.createRoot>) => {
      const root = actual.createRoot(...args);
      mounted.root = root;
      return root;
    },
  };
});
vi.mock("./bridge", () => ({ command: vi.fn() }));
vi.mock("./WindowControls", () => ({ WindowControls: () => null }));

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return { promise, resolve, reject };
}

it("isolates file and workspace requests and loads pending proposal details on demand", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.useFakeTimers();
  const settings = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => settings.get(key) ?? null,
    setItem: (key: string, value: string) => settings.set(key, value),
  });
  const root = document.createElement("div");
  root.id = "root";
  document.body.append(root);
  const commands = vi.mocked(command);
  const slowFile = deferred<string>();
  const apply = deferred<{ records: number }>();
  const palette = deferred<never>();
  const review = deferred<unknown>();
  const approval = deferred<unknown>();
  const proposal = { id: "pending-1", status: "pending", created_at: "2026-01-01" };
  commands.mockImplementation(async (action, args) => {
    if (action === "runtime_status") return { warnings: [] } as never;
    if (action === "dashboard") return { counts: {}, attention: [] } as never;
    if (action === "list") {
      if ((args as { limit?: number }).limit === 20) return palette.promise;
      return [] as never;
    }
    if (action === "proposals") return [proposal] as never;
    if (action === "proposal") return { ...proposal, before: null, mutation: { notes: "Detail to review" } } as never;
    if (action === "import") return await apply.promise as never;
    if (action === "review") return await review.promise as never;
    if (action === "approve") return await approval.promise as never;
    return null as never;
  });
  const drop = (name: string, text: Promise<string>) => {
    const event = new Event("drop", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "dataTransfer", { value: { files: [{ name, size: 20, text: () => text }] } });
    root.querySelector(".app")!.dispatchEvent(event);
  };
  const button = (label: string) => {
    const found = Array.from(root.querySelectorAll("button")).find(item => item.textContent?.trim() === label);
    expect(found, label).toBeDefined();
    return found!;
  };
  try {
    await act(async () => { await import("./main"); });
    expect(commands).toHaveBeenCalledWith("proposals", { status: "pending", summary: true });

    await act(async () => {
      drop("slow.txt", slowFile.promise);
      drop("portable.JSON", Promise.resolve('{"records":[]}'));
    });
    await act(async () => { slowFile.resolve("Obsolete selection"); });
    expect(root.querySelector('[aria-label="Import preview"]')?.textContent).toContain("portable.JSON");
    act(() => {
      button("Apply import").click();
      button("Apply import").click();
      drop("ignored.txt", Promise.resolve("Do not replace an active import."));
    });
    expect(commands.mock.calls.filter(([action]) => action === "import")).toHaveLength(1);
    expect(commands).toHaveBeenCalledWith("import", { records: [] }, false);
    expect(button("Cancel").disabled).toBe(true);
    await act(async () => { apply.resolve({ records: 0 }); });
    expect(root.querySelector('[aria-label="Import preview"]')).toBeNull();

    await act(async () => { drop("invalid.json", Promise.resolve("null")); });
    expect(root.textContent).toContain("Portable JSON must be an object");
    expect(root.querySelector('[aria-label="Import preview"]')).toBeNull();
    expect(commands.mock.calls.some(([action]) => action === "propose")).toBe(false);

    act(() => root.querySelector<HTMLButtonElement>(".search-trigger")!.click());
    await act(async () => { await vi.advanceTimersByTimeAsync(150); });
    expect(commands.mock.calls.some(([action, args]) => action === "list"
      && (args as { limit?: number }).limit === 20)).toBe(true);
    act(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
    await act(async () => { palette.reject(new Error("Obsolete palette error")); });
    expect(root.textContent).not.toContain("Obsolete palette error");

    act(() => button("Daily briefing").click());
    const workspace = root.querySelector<HTMLInputElement>('[aria-label="Workspace"]')!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(workspace, "Other");
      workspace.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      review.resolve({ id: "daily", created_at: "2026-01-01", items: [{
        id: "old", name: "Old workspace item", kind: "person", reason: "Earlier review", status: "active",
      }] });
    });
    expect(root.textContent).not.toContain("Old workspace item");

    const intelligence = Array.from(root.querySelectorAll<HTMLButtonElement>("nav button"))
      .find(item => item.textContent?.includes("Intelligence"))!;
    act(() => { intelligence.click(); });
    const card = Array.from(root.querySelectorAll("details")).find(item => item.textContent?.includes("pending-"));
    expect(card).toBeDefined();
    expect(card!.querySelectorAll("pre")).toHaveLength(0);
    expect(commands.mock.calls.some(([action]) => action === "proposal")).toBe(false);
    await act(async () => {
      card!.open = true;
      card!.dispatchEvent(new Event("toggle"));
    });
    expect(commands).toHaveBeenCalledWith("proposal", { id: proposal.id });
    expect(card!.textContent).toContain("Detail to review");
    act(() => {
      button("Approve change").click();
      button("Reject").click();
    });
    expect(commands.mock.calls.filter(([action]) => ["approve", "reject"].includes(action))).toHaveLength(1);
    await act(async () => { approval.resolve({}); });
  } finally {
    await act(async () => mounted.root?.unmount());
    root.remove();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
