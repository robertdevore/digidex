import { IconChevronRight, IconX } from "@tabler/icons-react";
import { Select } from "./Select";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  arrayFields,
  blank,
  classes,
  fields,
  fieldText,
  kinds,
  objectFields,
  parseField,
  stages,
  type RecordData,
} from "./contracts";
import { command } from "./bridge";
import { ActivityFields } from "./DossierActivity";
import { activityKeys, blankCommunication, readActivity, supportsActivity } from "./dossier-activity";
export function Editor({
  record,
  workspace,
  onClose,
  onSaved,
  initialActivity = false,
  logCommunication = false,
}: {
  record: RecordData | null;
  workspace: string;
  onClose: () => void;
  onSaved: (r: RecordData) => void;
  initialActivity?: boolean;
  logCommunication?: boolean;
}) {
  const [draft, setDraft] = useState<RecordData>(() => {
    const initial = record ?? blank("person", workspace);
    if (!logCommunication) return initial;
    const interactions = [...readActivity(initial.fields).interactions, blankCommunication];
    return { ...initial, fields: { ...initial.fields, interactions } };
  });
  const [showActivity, setShowActivity] = useState(initialActivity || logCommunication);
  const activityTab = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (initialActivity && !logCommunication) activityTab.current?.focus();
  }, [initialActivity, logCommunication]);
  const hasActivity = supportsActivity(draft.kind);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const saveInFlight = useRef(false);
  const mounted = useRef(false);
  useLayoutEffect(() => {
    mounted.current = true;
    const preventPendingDismissal = (event: KeyboardEvent) => {
      if (event.key === "Escape" && saveInFlight.current) event.preventDefault();
    };
    document.addEventListener("keydown", preventPendingDismissal, true);
    return () => {
      mounted.current = false;
      document.removeEventListener("keydown", preventPendingDismissal, true);
    };
  }, []);
  const [editedActivityFields, setEditedActivityFields] = useState<string[]>(logCommunication ? ["interactions"] : []);
  const [extra, setExtra] = useState("");
  const [custom, setCustom] = useState<Record<string, string>>({});
  const set = (k: keyof RecordData, v: unknown) =>
    setDraft((r) => ({ ...r, [k]: v }));
  function setField(key: string, value: unknown) {
    setEditedActivityFields((keys) => keys.includes(key) ? keys : [...keys, key]);
    setDraft((r) => ({ ...r, fields: { ...r.fields, [key]: value } }));
  }

  async function save(propose = false, dry = false) {
    if (saveInFlight.current) return;
    saveInFlight.current = true;
    setPending(true);
    setError("");
    try {
      const next = { ...draft, fields: { ...draft.fields } };
      for (const [k, v] of Object.entries(custom)) {
        if (v.trim()) next.fields[k] = parseField(k, v);
        else delete next.fields[k];
      }
      if (hasActivity) {
        const { channels, interactions } = readActivity(next.fields);
        if (editedActivityFields.includes("contact_channels")) {
          next.fields.contact_channels = channels.map((row) => ({
            ...row,
            value: row.value.trim(),
            ...(row.label === undefined ? {} : { label: row.label.trim() }),
          }));
        }
        if (editedActivityFields.includes("interactions")) {
          next.fields.interactions = interactions.map(({ subject, ...row }) => ({
            ...row,
            channel: row.channel.trim(),
            summary: row.summary.trim(),
            ...(subject?.trim() ? { subject: subject.trim() } : {}),
          }));
        }
        for (const key of editedActivityFields) {
          if (next.fields[key] === "") delete next.fields[key];
        }
      }
      const value = await command<RecordData>(
        propose ? "propose" : "mutate",
        {
          record: next,
          expected_revision: record?.id ? record.revision : null,
        },
        dry,
      );
      if (!mounted.current) return;
      if (dry) {
        setError("Validation passed. No changes saved.");
      } else if (propose) {
        onClose();
      } else onSaved(value);
    } catch (e) {
      if (!mounted.current) return;
      if (hasActivity && /contact_channels:|contact_status:|interactions:|follow_up requires/.test(String(e))) {
        setShowActivity(true);
      }
      setError(String(e));
    } finally {
      saveInFlight.current = false;
      if (mounted.current) setPending(false);
    }
  }
  const keys = Array.from(
    new Set([
      ...(fields[draft.kind] ?? ["url", "next_action", "review_date"]),
      ...Object.keys(draft.fields),
      ...(extra ? [extra] : []),
    ]),
  ).filter((k) => k !== "notes" && !(hasActivity && activityKeys.includes(k)));
  return (
    <div className="modal-backdrop">
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Edit dossier"
        className="editor"
      >
        <header>
          <div>
            <span className="eyebrow">
              {record?.id ? "REVISION " + record.revision : "NEW RECORD"}
            </span>
            <h2>{record?.id ? "Edit dossier" : "Create dossier"}</h2>
          </div>
          <button onClick={onClose} aria-label="Close editor" disabled={pending}>
            <IconX size={18} />
          </button>
        </header>
        {hasActivity && (
          <div className="tabs editor-tabs" aria-label="Dossier editor sections">
            <button type="button" className={!showActivity ? "active" : ""} aria-pressed={!showActivity} onClick={() => setShowActivity(false)}>Dossier</button>
            <button ref={activityTab} type="button" className={showActivity ? "active" : ""} aria-pressed={showActivity} onClick={() => setShowActivity(true)}>Contacts &amp; activity</button>
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          {hasActivity && showActivity ? (
            <ActivityFields fields={draft.fields} setField={setField} focusCommunication={logCommunication} />
          ) : (
            <>
              <div className="form-grid">
                <label>
                  Type
                  <Select
                    value={draft.kind}
                    disabled={!!record?.id}
                    onChange={(e) => {
                      set("kind", e.target.value);
                      set("fields", {});
                      setCustom({});
                      setExtra("");
                      setEditedActivityFields([]);
                      setShowActivity(false);
                    }}
                  >
                    {kinds.map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                  </Select>
                </label>
                <label>
                  Name
                  <input
                    autoFocus
                    required
                    value={draft.name}
                    onChange={(e) => set("name", e.target.value)}
                  />
                </label>
                <label>
                  Classification
                  <Select
                    value={draft.classification}
                    onChange={(e) => set("classification", e.target.value)}
                  >
                    {classes.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </Select>
                </label>
                <label>
                  Status
                  <Select
                    value={draft.status}
                    onChange={(e) => set("status", e.target.value)}
                  >
                    {[
                      "active",
                      "planned",
                      "under investigation",
                      "confirmed",
                      "unsupported",
                      "blocked",
                      "completed",
                      "archived",
                      "dormant",
                      "captured",
                      "parsed",
                      "reviewed",
                      "approved",
                      "linked",
                    ].map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </Select>
                </label>
                <label>
                  Confidence (0–100)
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={draft.confidence}
                    onChange={(e) => set("confidence", +e.target.value)}
                  />
                </label>
                <label>
                  Tags (comma separated)
                  <input
                    value={draft.tags.join(", ")}
                    onChange={(e) =>
                      set(
                        "tags",
                        e.target.value
                          .split(",")
                          .map((v) => v.trim())
                          .filter(Boolean),
                      )
                    }
                  />
                </label>
              </div>
              <label>
                Notes
                <textarea
                  rows={5}
                  value={draft.notes}
                  onChange={(e) => set("notes", e.target.value)}
                />
              </label>
              <label>
                Evidence IDs (one per line)
                <textarea
                  rows={2}
                  value={draft.sources.join("\n")}
                  onChange={(e) =>
                    set(
                      "sources",
                      e.target.value
                        .split("\n")
                        .map((v) => v.trim())
                        .filter(Boolean),
                    )
                  }
                />
              </label>
              <details>
                <summary><IconChevronRight className="disclosure-icon" size={16} />Domain details</summary>
                <div className="form-grid">
                  {keys.map((k) => (
                    <label key={k}>
                      {k.replaceAll("_", " ")}{" "}
                      {arrayFields.includes(k) && <small>(one per line)</small>}
                      {objectFields.includes(k) && <small>(JSON components)</small>}
                      {k === "stage" ? (
                        <Select
                          value={custom[k] ?? fieldText(draft.fields[k])}
                          onChange={(e) =>
                            setCustom((v) => ({ ...v, [k]: e.target.value }))
                          }
                        >
                          <option value="">Select stage</option>
                          {stages.map((s) => (
                            <option key={s}>{s}</option>
                          ))}
                        </Select>
                      ) : (
                        <textarea
                          rows={objectFields.includes(k) ? 3 : 2}
                          value={
                            custom[k] ??
                            (arrayFields.includes(k) &&
                            Array.isArray(draft.fields[k])
                              ? (draft.fields[k] as string[]).join("\n")
                              : fieldText(draft.fields[k]))
                          }
                          onChange={(e) =>
                            setCustom((v) => ({ ...v, [k]: e.target.value }))
                          }
                        />
                      )}
                    </label>
                  ))}
                </div>
                <label>
                  Add a supported field
                  <input
                    placeholder="e.g. custom_fields, review_date"
                    value={extra}
                    onChange={(e) => setExtra(e.target.value)}
                  />
                </label>
              </details>
            </>
          )}
          {error && (
            <p role="alert" className="notice">
              {error}
            </p>
          )}
          <footer>
            <button
              type="button"
              onClick={() => void save(false, true)}
              disabled={pending}
            >
              Validate only
            </button>
            <button
              type="button"
              onClick={() => void save(true)}
              disabled={pending}
            >
              Submit proposal
            </button>
            <button className="primary" disabled={pending}>
              {pending ? "Saving…" : "Save dossier"}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}
