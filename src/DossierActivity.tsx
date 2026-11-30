import { IconArrowUpRight, IconChevronRight, IconPlus, IconTrash } from "@tabler/icons-react";
import { Fragment, useEffect, useId, useState } from "react";
import { command } from "./bridge";
import { fieldText, type RecordData } from "./contracts";
import {
  blankCommunication,
  communicationResults,
  contactKinds,
  contactStatuses,
  interactionDirections,
  legacyFields,
  readActivity,
  relationshipFields,
  relationshipStages,
  type ContactChannel,
  type Interaction,
} from "./dossier-activity";
import { Select } from "./Select";

function options(labels: Record<string, string>) {
  return Object.entries(labels).map(([value, label]) => (
    <option key={value} value={value}>{label}</option>
  ));
}

export function DossierActivity({ record, onEdit, onLog, onOpen }: {
  record: RecordData;
  onEdit: () => void;
  onLog: () => void;
  onOpen: (id: string) => void;
}) {
  const { fields } = record;
  const historyId = useId();
  const [historyOpen, setHistoryOpen] = useState(true);
  const [conversations, setConversations] = useState<RecordData[]>([]);
  const [loadError, setLoadError] = useState(false);
  useEffect(() => {
    let active = true;
    command<RecordData[]>("dossier_conversations", { id: record.id })
      .then((rows) => { if (active) setConversations(rows); })
      .catch(() => { if (active) setLoadError(true); });
    return () => { active = false; };
  }, [record.id]);
  const { channels, interactions } = readActivity(fields);
  const newest = historyOpen ? [...interactions].sort((a, b) => b.date.localeCompare(a.date)) : [];
  const contactStatus = fieldText(fields.contact_status) as keyof typeof contactStatuses;

  return (
    <section className="dossier-activity" aria-label="Contacts and activity">
      <div className="activity-heading">
        <h3>Contacts &amp; activity</h3>
        <button onClick={onEdit}>Edit contacts &amp; activity</button>
      </div>
      <dl className="activity-facts">
        {contactStatus && (
          <>
            <dt>Overall contact status</dt>
            <dd>{contactStatuses[contactStatus]}</dd>
          </>
        )}
        <dt>Relationship stage</dt>
        <dd>{fieldText(fields.relationship_stage) || "Unknown"}</dd>
        {Object.entries({ ...relationshipFields, ...legacyFields }).map(([key, label]) =>
          fields[key] ? (
            <Fragment key={key}>
              <dt>{label}</dt>
              <dd className="notes">{fieldText(fields[key])}</dd>
            </Fragment>
          ) : null,
        )}
      </dl>
      <h4>Contact channels</h4>
      {channels.length ? (
        <ul className="activity-list">
          {channels.map((channel, index) => (
            <li key={index}>
              <strong>
                {channel.label ? `${channel.label} · ${contactKinds[channel.kind]}` : contactKinds[channel.kind]}
              </strong>
              <span className="activity-value">{channel.value}</span>
              {channel.notes && <span className="muted notes">{channel.notes}</span>}
            </li>
          ))}
        </ul>
      ) : <p className="muted">No contact channels added.</p>}
      <div className="activity-heading communication-heading">
        <h4>
          <button
            type="button"
            className="communication-toggle"
            aria-expanded={historyOpen}
            aria-controls={historyId}
            onClick={() => setHistoryOpen(open => !open)}
          >
            <IconChevronRight className="disclosure-icon" size={16} aria-hidden="true" />
            Communication history
          </button>
        </h4>
        <button onClick={onLog}><IconPlus size={15} /> Log communication</button>
      </div>
      <div id={historyId} hidden={!historyOpen}>
        {historyOpen && (newest.length ? (
            <ol className="activity-list">
              {newest.map((item, index) => (
                <li key={index}>
                  {item.subject && <strong>{item.subject}</strong>}
                  <span className="muted">
                    <time dateTime={item.date}>{item.date}</time> · {item.channel} · {interactionDirections[item.direction]}
                    {item.status && ` · ${communicationResults[item.status]}`}
                  </span>
                  <span className="notes">{item.summary}</span>
                </li>
              ))}
            </ol>
        ) : <p className="muted">No communications logged.</p>)}
      </div>
      {conversations.length > 0 && (
        <>
          <h4>Linked conversations</h4>
          <ul className="activity-list">
            {conversations.map((row) => (
              <li key={row.id}>
                <div className="activity-heading">
                  <button onClick={() => onOpen(row.id)}>{row.name} <IconArrowUpRight size={13} /></button>
                  <span className="muted">{fieldText(row.fields.last_contact)}</span>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      {loadError && <p role="status" className="muted">Linked conversations unavailable.</p>}
    </section>
  );
}

export function ActivityFields({ fields, setField, focusCommunication }: {
  fields: RecordData["fields"];
  setField: (key: string, value: unknown) => void;
  focusCommunication: boolean;
}) {
  const { channels, interactions } = readActivity(fields);
  function setChannel(index: number, change: Partial<ContactChannel>) {
    setField("contact_channels", channels.map((row, i) => i === index ? { ...row, ...change } : row));
  }
  function setInteraction(index: number, change: Partial<Interaction>) {
    setField("interactions", interactions.map((row, i) => i === index ? { ...row, ...change } : row));
  }

  return (
    <>
      <div className="form-grid">
        <label>
          Overall contact status
          <Select value={fieldText(fields.contact_status) || "unknown"} onChange={e => setField("contact_status", e.target.value)}>
            {options(contactStatuses)}
          </Select>
        </label>
        <label>
          Relationship stage
          <Select value={fieldText(fields.relationship_stage)} onChange={e => setField("relationship_stage", e.target.value)}>
            <option value="">Select stage</option>
            {relationshipStages.map(stage => <option key={stage}>{stage}</option>)}
          </Select>
        </label>
        <label>
          Next action
          <input value={fieldText(fields.next_action)} onChange={e => setField("next_action", e.target.value)} />
        </label>
        <label>
          Follow-up date
          <input type="date" value={fieldText(fields.follow_up)} onChange={e => setField("follow_up", e.target.value)} />
        </label>
      </div>
      <label>
        Working relationship
        <textarea rows={3} value={fieldText(fields.collaboration)} onChange={e => setField("collaboration", e.target.value)} />
      </label>
      <fieldset className="activity-fieldset">
        <legend>Contact channels</legend>
        {channels.map((channel, index) => (
          <fieldset className="activity-row" key={index}>
            <legend>Channel {index + 1}</legend>
            <div className="form-grid">
              <label>Type
                <Select value={channel.kind} onChange={e => setChannel(index, { kind: e.target.value as ContactChannel["kind"] })}>
                  {options(contactKinds)}
                </Select>
              </label>
              <label>{channel.kind === "social" ? "Network" : "Label"}
                <input value={channel.label ?? ""} maxLength={160} placeholder={channel.kind === "social" ? "e.g. LinkedIn, Mastodon" : undefined} onChange={e => setChannel(index, { label: e.target.value })} />
              </label>
              <label className="activity-wide">{{
                email: "Email address", social: "Handle or profile URL", website: "Website URL",
                phone: "Phone number", other: "Contact details",
              }[channel.kind]}
                <input value={channel.value} maxLength={2048} onChange={e => setChannel(index, { value: e.target.value })} />
              </label>
              <label className="activity-wide">Notes
                <input value={channel.notes ?? ""} maxLength={4000} onChange={e => setChannel(index, { notes: e.target.value })} />
              </label>
            </div>
            <button type="button" aria-label={`Remove channel ${index + 1}`} onClick={() => setField("contact_channels", channels.filter((_, i) => i !== index))}>
              <IconTrash size={15} /> Remove
            </button>
          </fieldset>
        ))}
        <button type="button" onClick={() => setField("contact_channels", [...channels, { kind: "email", value: "" }])}>
          <IconPlus size={15} /> Add contact channel
        </button>
      </fieldset>
      <fieldset className="activity-fieldset">
        <legend>Communication history</legend>
        {interactions.map((item, index) => (
          <fieldset className="activity-row" key={index}>
            <legend>Communication {index + 1}</legend>
            <div className="form-grid">
              <label className="activity-wide">Subject
                <input autoFocus={focusCommunication && index === interactions.length - 1} value={item.subject ?? ""} maxLength={300} onChange={e => setInteraction(index, { subject: e.target.value })} />
              </label>
              <label>Date
                <input type="date" value={item.date} onChange={e => setInteraction(index, { date: e.target.value })} />
              </label>
              <label>Direction
                <Select value={item.direction} onChange={e => setInteraction(index, { direction: e.target.value as Interaction["direction"] })}>
                  {options(interactionDirections)}
                </Select>
              </label>
              <label>Channel
                <input value={item.channel} maxLength={160} placeholder="e.g. Email, meeting, support ticket" onChange={e => setInteraction(index, { channel: e.target.value })} />
              </label>
              <label>Result
                <Select value={item.status ?? ""} onChange={e => setInteraction(index, { status: (e.target.value || undefined) as Interaction["status"] })}>
                  <option value="">Select result</option>
                  {options(communicationResults)}
                </Select>
              </label>
              <label className="activity-wide">Summary
                <textarea rows={2} value={item.summary} maxLength={4000} onChange={e => setInteraction(index, { summary: e.target.value })} />
              </label>
            </div>
            <button type="button" aria-label={`Remove communication ${index + 1}`} onClick={() => setField("interactions", interactions.filter((_, i) => i !== index))}>
              <IconTrash size={15} /> Remove
            </button>
          </fieldset>
        ))}
        <button type="button" onClick={() => setField("interactions", [...interactions, blankCommunication])}>
          <IconPlus size={15} /> Add communication
        </button>
      </fieldset>
      {Object.keys(legacyFields).some(key => Object.hasOwn(fields, key)) && (
        <details>
          <summary>Earlier contact fields</summary>
          {Object.entries(legacyFields).filter(([key]) => Object.hasOwn(fields, key)).map(([key, label]) => (
            <label key={key}>
              {label}
              <textarea rows={2} value={fieldText(fields[key])} onChange={e => setField(key, e.target.value)} />
            </label>
          ))}
        </details>
      )}
    </>
  );
}
