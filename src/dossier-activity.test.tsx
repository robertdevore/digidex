// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { Editor } from "./Editor";
import { DossierActivity } from "./DossierActivity";
import { blank } from "./contracts";
import { command } from "./bridge";

vi.mock("./bridge", () => ({ command: vi.fn() }));

it("saves repeatable contact edits from the dossier and renders linked and logged activity", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const element = document.createElement("div");
  document.body.append(element);
  const root = createRoot(element);
  const record = {
    ...blank("product", "test"),
    id: "product",
    name: "Example",
    revision: 4,
    fields: {
      contact: "Legacy contact",
      contact_channels: [{ kind: "social", label: "Community", value: "@team" }],
      interactions: [
        { date: "2026-10-03", direction: "two_way", channel: "Call", summary: "Earlier call" },
        { date: "2026-11-20", direction: "inbound", channel: "Support", summary: "Newer report",
          subject: "Support update", status: "communicated" },
      ],
    },
  };
  const saved = vi.fn();
  const open = vi.fn();
  const log = vi.fn();
  vi.mocked(command).mockImplementation(async (action, args) => (
    action === "dossier_conversations"
      ? [{ ...blank("conversation", "test"), id: "thread", name: "Intro call", fields: { last_contact: "2026-11-20" } }]
      : (args as { record: unknown }).record
  ) as never);
  const click = (text: string) => {
    const button = Array.from(element.querySelectorAll("button")).find(
      node => node.textContent?.trim() === text || node.getAttribute("aria-label") === text,
    );
    expect(button, text).toBeDefined();
    button!.click();
  };
  try {
    await act(async () => root.render(
      <Editor record={record} workspace="test" initialActivity onClose={() => {}} onSaved={saved} />,
    ));
    act(() => click("Add contact channel"));
    const email = Array.from(element.querySelectorAll("input")).find(input => input.labels?.[0].textContent?.trim() === "Email address")!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(email, " team@example.com ");
      email.dispatchEvent(new Event("input", { bubbles: true }));
      click("Remove communication 1");
    });
    await act(async () => click("Save dossier"));
    const updated = saved.mock.calls[0][0];
    expect(updated.fields.contact_channels).toEqual([
      { kind: "social", label: "Community", value: "@team" },
      { kind: "email", value: "team@example.com" },
    ]);
    expect(updated.fields.contact).toBe("Legacy contact");
    expect(updated.fields.interactions.map((row: { summary: string }) => row.summary)).toEqual(["Newer report"]);
    expect(command).toHaveBeenCalledWith("mutate", { record: updated, expected_revision: 4 }, false);

    await act(async () => root.render(<DossierActivity record={record} onEdit={() => {}} onLog={log} onOpen={open} />));
    const text = element.textContent!;
    expect(text).toContain("Community · Social account");
    expect(text).toContain("Legacy contact");
    expect(text).toContain("Support update");
    expect(text).toContain("Communicated");
    expect(text.indexOf("Newer report")).toBeLessThan(text.indexOf("Earlier call"));
    const toggle = element.querySelector("button[aria-controls]")!;
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    act(() => click("Communication history"));
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(element.textContent).not.toContain("Newer report");
    act(() => click("Log communication"));
    expect(log).toHaveBeenCalledOnce();
    act(() => click("Communication history"));
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(element.textContent).toContain("Newer report");
    act(() => click("Intro call"));
    expect(open).toHaveBeenCalledWith("thread");

    await act(async () => root.render(
      <Editor record={record} workspace="test" logCommunication onClose={() => {}} onSaved={saved} />,
    ));
    const newCommunication = Array.from(element.querySelectorAll("fieldset")).find(
      group => group.querySelector(":scope > legend")?.textContent === "Communication 3",
    )!;
    const controls = Array.from(newCommunication.querySelectorAll("input, textarea"));
    expect(document.activeElement).toBe(controls[0]);
    act(() => {
      ["Investor intro", "2026-11-21", "Video call", "Sent product overview"].forEach((value, index) => {
        const control = controls[index];
        const proto = control instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(control, value);
        control.dispatchEvent(new Event("input", { bubbles: true }));
      });
    });
    await act(async () => click("Save dossier"));
    expect(saved.mock.calls[1][0].fields.interactions).toEqual([
      ...record.fields.interactions,
      {date: "2026-11-21", direction: "outbound", channel: "Video call",
        summary: "Sent product overview", subject: "Investor intro"},
    ]);
  } finally {
    act(() => root.unmount());
    element.remove();
  }
});
