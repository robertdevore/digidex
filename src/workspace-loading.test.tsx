// @vitest-environment jsdom
import { act } from "react";
import type { Root } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { command } from "./bridge";
import { blank } from "./contracts";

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

it("isolates workspace reads and keeps connection saves scoped to the active dossier", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.useFakeTimers();
  const settings = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => settings.get(key) ?? null,
    setItem: (key: string, value: string) => settings.set(key, value),
  });
  const element = document.createElement("div");
  element.id = "root";
  document.body.append(element);
  const commands = vi.mocked(command);
  const edge = {
    id: "connection", source: "person", target: "second", relationship: "collaborates",
    direction: "directed", status: "active", verified: true, confidence: 93,
    evidence: ["evidence"], notes: "Stored connection", revision: 4,
  };
  let failHistory = true;
  let finishSave!: (value: unknown) => void;
  const saved = new Promise(resolve => { finishSave = resolve; });
  commands.mockImplementation(async (action, args) => {
    if (action === "proposals") throw new Error("Proposal list unavailable");
    if (action === "dashboard") return { counts: {}, attention: [] } as never;
    if (action === "runtime_status") return { warnings: [] } as never;
    if (action === "list") {
      const { kind, workspace } = args as { kind: string; workspace: string };
      const name = kind === "person" ? "People loaded" : "Initial dossiers loaded";
      return [
        { ...blank("person", workspace), id: "person", name, revision: 1 },
        { ...blank("person", workspace), id: "second", name: "Second dossier", revision: 1 },
      ] as never;
    }
    if (action === "history") {
      if (failHistory) throw new Error("History unavailable");
      const { seq } = args as { seq?: number };
      return (seq === 7
        ? [{ seq, after: { revision: 1, notes: "Full snapshot" } }]
        : [{ seq: 7, after: { revision: 1 } }]) as never;
    }
    if (action === "edges") return ((args as { id: string }).id === "person" ? [edge] : []) as never;
    if (action === "mutate") return await saved as never;
    if (action === "dossier_conversations") return [] as never;
    return null as never;
  });
  try {
    await act(async () => { await import("./main"); });
    await act(async () => { await vi.advanceTimersByTimeAsync(150); });
    expect(element.textContent).toContain("Initial dossiers loaded");
    expect(element.textContent).toContain("Proposal list unavailable");
    expect(commands.mock.calls.map(([action]) => action).filter(action => action === "list")).toHaveLength(1);

    const people = [...element.querySelectorAll("nav button")].find(button => button.textContent?.includes("People"));
    expect(people).toBeDefined();
    await act(async () => { (people as HTMLButtonElement).click(); });
    await act(async () => { await vi.advanceTimersByTimeAsync(150); });
    expect(element.textContent).toContain("People loaded");
    expect(commands.mock.calls.filter(([action]) => action === "list")).toHaveLength(2);
    expect(commands.mock.calls.filter(([action]) => action === "dashboard")).toHaveLength(1);
    expect(commands.mock.calls.filter(([action]) => action === "proposals")).toHaveLength(1);

    const buttonWith = (label: string) => {
      const button = [...element.querySelectorAll("button")].find(item =>
        item.textContent?.trim() === label || item.getAttribute("aria-label") === label
        || item.querySelector("strong")?.textContent === label,
      );
      expect(button, label).toBeDefined();
      return button!;
    };
    await act(async () => { buttonWith("People loaded").click(); });
    expect(commands.mock.calls.some(([action]) => action === "history")).toBe(false);
    expect(element.textContent).toContain("collaborates");
    await act(async () => { buttonWith("Timeline").click(); });
    expect(element.textContent).toContain("History unavailable");
    expect(commands).toHaveBeenCalledWith("history", { id: "person", operation: "record", summary: true });
    await act(async () => { buttonWith("Connections").click(); });
    failHistory = false;
    await act(async () => { buttonWith("Timeline").click(); });
    expect(commands.mock.calls.filter(([action]) => action === "history")).toHaveLength(2);
    const entry = element.querySelector<HTMLDetailsElement>("details");
    expect(entry?.querySelector("summary")?.textContent).toContain("Revision 1");
    expect(element.textContent).not.toContain("Full snapshot");
    await act(async () => {
      entry!.open = true;
      entry!.dispatchEvent(new Event("toggle", { bubbles: true }));
    });
    expect(commands).toHaveBeenCalledWith("history", { id: "person", operation: "record", seq: 7 });
    expect(entry?.textContent).toContain("Full snapshot");
    await act(async () => { buttonWith("Connections").click(); });
    expect(element.textContent).toContain("collaborates");
    await act(async () => { buttonWith("Edit connection").click(); });
    await act(async () => {
      const save = buttonWith("Save connection");
      save.click();
      save.click();
    });
    expect(buttonWith("Save connection").disabled).toBe(true);
    expect(commands.mock.calls.filter(([action]) => action === "mutate")).toHaveLength(1);
    expect(commands).toHaveBeenCalledWith("mutate", {
      expected_revision: 4,
      edge: expect.objectContaining({ confidence: 93, evidence: ["evidence"] }),
    });
    await act(async () => { buttonWith("Second dossier").click(); });
    await act(async () => { finishSave(edge); });
    expect(element.querySelector('[aria-label="Edit connection"]')).toBeNull();
    expect(commands.mock.calls.filter(([action, args]) =>
      action === "edges" && (args as { id: string }).id === "person",
    )).toHaveLength(1);
  } finally {
    await act(async () => mounted.root?.unmount());
    element.remove();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
