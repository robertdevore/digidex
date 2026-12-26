import { WindowControls } from "./WindowControls";
import { IconPencil, IconPlus, IconArrowUpRight, IconChevronRight, IconX } from "@tabler/icons-react";
import { Select } from "./Select";
import {readListViews,saveListView} from "./list-views";
import React, { useEffect, useLayoutEffect, useState, useCallback, useRef, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { command, download } from "./bridge";
import {
  blank,
  fieldText,
  historyLabel,
  kinds,
  recordSchema,
  stages,
  type RecordData,
  type Edge,
} from "./contracts";
import { Editor } from "./Editor";
import { DossierActivity } from "./DossierActivity";
import { activityKeys, contactStatuses, supportsActivity } from "./dossier-activity";
const Network = lazy(() => import("./Network").then(m=>({default:m.Network})));
import { latestRequest } from "./latest-request";
import "./style.css";
const Help = lazy(() => import("./Help"));
const sections = [
  "Command Center",
  "People",
  "Organizations",
  "Products & Platforms",
  "Network",
  "Distribution",
  "Integrations",
  "Opportunities",
  "Intelligence",
  "Strategy",
  "Operations",
  "Settings",
  "Help",
];
const sectionKinds: Record<string, string[]> = {
  People: ["person"],
  Organizations: ["organization"],
  "Products & Platforms": ["product", "platform"],
  Distribution: ["opportunity", "channel", "campaign"],
  Integrations: ["integration"],
  Opportunities: ["opportunity", "problem"],
  Intelligence: ["source", "evidence", "signal", "risk"],
  Strategy: ["move", "scenario", "decision", "experiment"],
  Operations: [
    "task",
    "conversation",
    "event",
    "milestone",
    "outcome",
    "resource",
    "community",
  ],
};
type ProposalSummary = {
  id: string;
  status: string;
  created_at: string;
};
type Proposal = ProposalSummary & {
  mutation: unknown;
  before: unknown;
};
type Review = {
  id: string;
  created_at: string;
  items: {
    id: string;
    name: string;
    kind: string;
    reason: string;
    status: string;
    due: string | null;
  }[];
};
type HistorySummary = { seq: number };

function HistoryEntry({ recordId, event }: { recordId: string; event: HistorySummary }) {
  const [expanded, setExpanded] = useState(false);
  const [detail, setDetail] = useState<unknown>();
  const [error, setError] = useState("");
  const [request] = useState(latestRequest);
  useEffect(() => {
    if (!expanded) return;
    void request.run(async () => {
      const [entry] = await command<unknown[]>("history", {
        id: recordId, operation: "record", seq: event.seq,
      });
      return entry;
    }, setDetail, (failure) => setError(String(failure)));
    return () => request.invalidate();
  }, [expanded, recordId, event.seq, request]);
  return (
    <details onToggle={(change) => {
      const open = change.currentTarget.open;
      if (!open) {
        request.invalidate();
        setDetail(undefined);
        setError("");
      }
      setExpanded(open);
    }}>
      <summary><IconChevronRight className="disclosure-icon" size={16} />{historyLabel(event)}</summary>
      {expanded && (error
        ? <p role="alert">{error}</p>
        : detail !== undefined
          ? <pre>{JSON.stringify(detail, null, 2)}</pre>
          : <p role="status">Loading history event…</p>)}
    </details>
  );
}
type ImportDraft = { text: string; name: string } & (
  { format: "json"; data: object } | { format: "csv" | "text" }
);

function ProposalCard({ proposal, resolve }: {
  proposal: ProposalSummary;
  resolve: (id: string, approve: boolean) => Promise<void>;
}) {
  const [expanded, setExpanded] = useState(false);
  const [pending, setPending] = useState(false);
  const [details, setDetails] = useState<Proposal>();
  const [detailError, setDetailError] = useState("");
  const [request] = useState(latestRequest);
  const inFlight = useRef(false);
  useEffect(() => {
    if (!expanded) return;
    void request.run(() => command<Proposal>("proposal", { id: proposal.id }),
      setDetails, (error) => setDetailError(String(error)));
    return () => request.invalidate();
  }, [expanded, proposal.id, request]);
  async function decide(approved: boolean) {
    if (!details || inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    try {
      await resolve(proposal.id, approved);
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }
  return (
    <details onToggle={(event) => {
      const open = event.currentTarget.open;
      if (!open) {
        request.invalidate();
        setDetails(undefined);
        setDetailError("");
      }
      setExpanded(open);
    }}>
      <summary><IconChevronRight className="disclosure-icon" size={16} />
        {proposal.id.slice(0, 8)} · captured {proposal.created_at.slice(0, 10)}
      </summary>
      {expanded && detailError && <p role="alert">{detailError}</p>}
      {expanded && !details && !detailError && <p role="status">Loading proposal…</p>}
      {expanded && details && (
        <>
          <div className="diff">
            <div><h3>Before</h3><pre>{JSON.stringify(details.before, null, 2)}</pre></div>
            <div><h3>Proposed</h3><pre>{JSON.stringify(details.mutation, null, 2)}</pre></div>
          </div>
          <button disabled={pending} onClick={() => void decide(false)}>Reject</button>
          <button className="primary" disabled={pending} onClick={() => void decide(true)}>Approve change</button>
        </>
      )}
    </details>
  );
}

function App() {
  useEffect(() => {
    void command("frontend_ready").catch(() => {});
  }, []);
  const [section, setSection] = useState("Command Center");
  const [workspace, setWorkspace] = useState(
    localStorage.getItem("workspace") ?? "default",
  );
  const [kind, setKind] = useState("");
  const [rows, setRows] = useState<RecordData[]>([]);
  const [attention, setAttention] = useState<RecordData[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [selected, setSelectedState] = useState<RecordData | null>(null);
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<{ record: RecordData; activity?: "edit" | "log" }>();
  const [edges, setEdges] = useState<Edge[]>([]);
  const [history, setHistory] = useState<{ recordId: string; events: HistorySummary[] }>();
  const [proposals, setProposals] = useState<ProposalSummary[]>([]);
  const [review, setReview] = useState<Review | null>(null);
  const [error, setError] = useState("");
  const [palette, setPalette] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState("");
  const [paletteRows, setPaletteRows] = useState<RecordData[]>([]);
  const [mode, setMode] = useState("table");
  const [columns, setColumns] = useState<string[]>(["kind", "status", "confidence", "revision"]);
  const [listViewName, setListViewName] = useState("");
  const [listCatalog,setListCatalog]=useState(()=>{
    try {return {views:readListViews(localStorage),error:""};}
    catch(e){return {views:{},error:`Could not load list views: ${String(e)}`};}
  });
  const listViews=listCatalog.views;
  const [theme, setTheme] = useState(localStorage.getItem("theme") ?? "system");
  const [offset, setOffset] = useState(0);
  const [relationship, setRelationship] = useState(false);
  const [editingEdge, setEditingEdge] = useState<Edge | null>(null);
  const [edgeNotes, setEdgeNotes] = useState("");
  const [edgeStatus, setEdgeStatus] = useState("active");
  const [target, setTarget] = useState("");
  const [relation, setRelation] = useState("");
  const [evidence, setEvidence] = useState("");
  const [verified, setVerified] = useState(false);
  const [apiEnabled, setApiEnabled] = useState(false);
  const [serviceWarnings, setServiceWarnings] = useState<string[]>([]);
  const [token, setToken] = useState("");
  const [importPreview, setImportPreview] = useState<ImportDraft | null>(null);
  const [importNotice, setImportNotice] = useState<{ text: string; error?: true } | null>(null);
  const [csvMapping, setCsvMapping] = useState("{}");
  const [busy, setBusy] = useState(false);
  const importPending = useRef(false);
  const [contextTab, setContextTab] = useState("Connections");
  const fail = useCallback((e: unknown) => setError(String(e)), []);
  const [listRequest] = useState(latestRequest);
  const [dashboardRequest] = useState(latestRequest);
  const [proposalRequest] = useState(latestRequest);
  const [paletteRequest] = useState(latestRequest);
  const [reviewRequest] = useState(latestRequest);
  const [fileRequest] = useState(latestRequest);
  const [edgeRequest] = useState(latestRequest);
  const [historyRequest] = useState(latestRequest);
  const [connectionRequest] = useState(latestRequest);
  const [savingConnection, setSavingConnection] = useState(false);
  const connectionPending = useRef(false);
  const currentSelection = useRef<RecordData | null>(null);
  const closeRelationship = useCallback(() => {
    connectionRequest.invalidate();
    connectionPending.current = false;
    setSavingConnection(false);
    setRelationship(false);
  }, [connectionRequest]);
  const [dossierRequest] = useState(latestRequest);
  const selectRecord = useCallback((record: RecordData | null) => {
    dossierRequest.invalidate();
    if (currentSelection.current === record) return;
    currentSelection.current = record;
    edgeRequest.invalidate();
    historyRequest.invalidate();
    setEdges([]);
    setHistory(undefined);
    closeRelationship();
    setSelectedState(record);
  }, [dossierRequest, edgeRequest, historyRequest, closeRelationship]);
  const loadList = useCallback(() => listRequest.run(async () => {
    const data = await command<unknown[]>("list", {kind, workspace, query, limit:100, offset});
    return data.map(row => recordSchema.parse(row));
  }, setRows, fail), [kind, workspace, query, offset, listRequest, fail]);
  const loadDashboard = useCallback(() => dashboardRequest.run(
    () => command<{counts:Record<string,number>;attention:RecordData[]}>("dashboard", {workspace}),
    ({counts, attention}) => { setCounts(counts); setAttention(attention); },
    fail,
  ), [workspace, dashboardRequest, fail]);
  const loadProposals = useCallback(() => proposalRequest.run(
    () => command<ProposalSummary[]>("proposals", { status: "pending", summary: true }),
    setProposals,
    fail,
  ), [proposalRequest, fail]);

  const load = useCallback(() => Promise.all([loadList(), loadDashboard(), loadProposals()]),
    [loadList, loadDashboard, loadProposals]);
  const currentLoad = useRef(load);
  useLayoutEffect(() => { currentLoad.current = load; }, [load]);
  useEffect(() => {
    const timer = setTimeout(() => void loadList(), 150);
    return () => { clearTimeout(timer); listRequest.invalidate(); };
  }, [loadList, listRequest]);
  useEffect(() => {
    void loadDashboard();
    return () => dashboardRequest.invalidate();
  }, [loadDashboard, dashboardRequest]);
  useEffect(() => {
    void loadProposals();
    return () => proposalRequest.invalidate();
  }, [loadProposals, proposalRequest]);
  useEffect(() => {
    setPaletteRows([]);
    if (!palette) return;
    const timer = setTimeout(() => {
      void paletteRequest.run(async () => {
        const data = await command<unknown[]>("list", { workspace, query: paletteQuery, limit: 20 });
        return data.map(row => recordSchema.parse(row));
      }, setPaletteRows, fail);
    }, 150);
    return () => { paletteRequest.invalidate(); clearTimeout(timer); };
  }, [palette, paletteQuery, workspace, paletteRequest, fail]);
  useEffect(() => () => fileRequest.invalidate(), [fileRequest]);
  useEffect(() => {
    localStorage.setItem("workspace", workspace);
    setOffset(0);
    selectRecord(null);
    setReview(null);
    return () => reviewRequest.invalidate();
  }, [workspace, selectRecord, reviewRequest]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("theme", theme);
  }, [theme]);
  useEffect(() => {
    const notice = (event: Event) => setError(String((event as CustomEvent).detail));
    window.addEventListener("digidex-notice", notice);
    return () => window.removeEventListener("digidex-notice", notice);
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setPalette((v) => !v);
      }
      if (e.key === "Escape" && !e.defaultPrevented) {
        setPalette(false);
        setEditing(undefined);
        closeRelationship();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [closeRelationship]);
  useEffect(() => {
    let active = true;
    const refresh = () => command<{warnings:string[]}>("runtime_status")
      .then(status => { if (active) setServiceWarnings(status.warnings); })
      .catch(error => { if (active) fail(error); });
    void refresh();
    const timer = window.setInterval(refresh, 60000);
    return () => { active = false; window.clearInterval(timer); };
  }, [section]);
  useEffect(() => {
    command<boolean>("settings_get", { key: "api_enabled" })
      .then((v) => setApiEnabled(!!v))
      .catch(fail);
  }, []);
  const loadEdges = useCallback((id: string) => edgeRequest.run(
    () => command<Edge[]>("edges", {id}), setEdges, fail,
  ), [edgeRequest, fail]);
  useEffect(() => {
    if (selected) void loadEdges(selected.id);
    return () => edgeRequest.invalidate();
  }, [selected, loadEdges, edgeRequest]);
  useEffect(() => {
    setHistory(undefined);
    if (!selected || contextTab !== "Timeline") return;
    void historyRequest.run(
      () => command<HistorySummary[]>("history", { id: selected.id, operation: "record", summary: true }),
      (events) => setHistory({ recordId: selected.id, events }),
      fail,
    );
    return () => historyRequest.invalidate();
  }, [selected, contextTab, historyRequest, fail]);
  useEffect(() => () => dossierRequest.invalidate(), [workspace, dossierRequest]);
  function navigate(name: string) {
    setSection(name);
    setKind(sectionKinds[name]?.[0] ?? "");
    setQuery("");
    setOffset(0);
    setMode("table");
    setPalette(false);
  }
  async function openId(id: string) {
    await dossierRequest.run(()=>command<RecordData>("show",{id}),selectRecord,fail);
  }
  function openRelationship(edge: Edge | null = null) {
    closeRelationship();
    setEditingEdge(edge);
    setTarget(edge?.target ?? "");
    setRelation(edge?.relationship ?? "");
    setEvidence(edge?.evidence.join("\n") ?? "");
    setVerified(edge?.verified ?? false);
    setEdgeNotes(edge?.notes ?? "");
    setEdgeStatus(edge?.status ?? "active");
    setError("");
    setRelationship(true);
  }
  async function saveEdge() {
    if (!selected || connectionPending.current) return;
    const id = selected.id;
    connectionPending.current = true;
    setSavingConnection(true);
    await connectionRequest.run(() => command("mutate", {
      expected_revision: editingEdge?.revision ?? null,
      edge: {
        ...editingEdge,
        source: editingEdge?.source ?? id,
        notes: edgeNotes,
        status: edgeStatus,
        target,
        relationship: relation,
        verified,
        evidence: evidence.split("\n").filter(Boolean),
        confidence: editingEdge?.confidence ?? (verified ? 80 : 0),
      },
    }), () => {
      closeRelationship();
      void loadEdges(id);
    }, error => {
      connectionPending.current = false;
      setSavingConnection(false);
      fail(error);
    });
  }
  async function approve(id: string, yes: boolean) {
    try {
      await command(yes ? "approve" : "reject", { id, confirm: true });
      await currentLoad.current();
    } catch (e) {
      fail(e);
    }
  }
  function briefing(period: string) {
    return reviewRequest.run(() => command<Review>("review", { period, workspace }), setReview, fail);
  }
  async function importFile(file: File) {
    if (importPending.current) return;
    setImportPreview(null);
    setImportNotice(null);
    setError("");
    await fileRequest.run(async (): Promise<ImportDraft> => {
      if (file.size > 16 * 1024 * 1024) {
        throw new Error("Import limited to 16 MiB in desktop; use CLI for larger exports.");
      }
      const text = await file.text();
      const name = file.name;
      const lower = name.toLowerCase();
      if (lower.endsWith(".json")) {
        const data: unknown = JSON.parse(text);
        if (!data || typeof data !== "object" || Array.isArray(data)) {
          throw new Error("Portable JSON must be an object.");
        }
        return { text, name, format: "json", data };
      }
      return { text, name, format: lower.endsWith(".csv") ? "csv" : "text" };
    }, setImportPreview, fail);
  }
  async function applyImport(dry = false) {
    if (!importPreview || importPending.current) return;
    importPending.current = true;
    setBusy(true);
    setImportNotice(null);
    try {
      let message;
      if (importPreview.format === "csv") {
        const mapping: unknown = JSON.parse(csvMapping);
        if (!mapping || typeof mapping !== "object" || Array.isArray(mapping)
          || Object.values(mapping).some(value => typeof value !== "string")) {
          throw new Error("CSV column mapping must be an object with text values.");
        }
        const v = await command(
          "ingest",
          {
            text: importPreview.text,
            format: "csv",
            kind: kind || "person",
            workspace,
            mapping,
          },
          dry,
        );
        message = JSON.stringify(v);
      } else if (importPreview.format === "json") {
        const v = await command("import", importPreview.data, dry);
        message = JSON.stringify(v);
      } else {
        const source = {
          ...blank("source", workspace),
          name: importPreview.name,
          classification: "reported_claim",
          notes: importPreview.text,
          fields: { source_document: importPreview.name },
        };
        await command("propose", { record: source }, dry);
        message = dry ? "Proposal validation passed." : "Research submitted for review.";
      }
      if (dry) {
        setImportNotice({ text: message });
      } else {
        setImportPreview(null);
        setError(message);
        await currentLoad.current();
      }
    } catch (e) {
      setImportNotice({ text: String(e), error: true });
    } finally {
      importPending.current = false;
      setBusy(false);
    }
  }
  async function updateStage(r: RecordData, stage: string) {
    try {
      await command("mutate", {
        record: { ...r, fields: { ...r.fields, stage } },
        expected_revision: r.revision,
      });
      await currentLoad.current();
    } catch (e) {
      fail(e);
    }
  }
  return (
    <div
      className="app"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const f = e.dataTransfer.files[0];
        if (f) void importFile(f);
      }}
    >
      <WindowControls />
      <nav className="sidebar">
        <div className="brand">
          <span className="mark">
            D<IconArrowUpRight size={16} />
          </span>
          <div>
            DIGIDEX<small>INTELLIGENCE / OPERATIONS</small>
          </div>
        </div>
        <label className="workspace">
          WORKSPACE
          <input
            aria-label="Workspace"
            value={workspace}
            onChange={(e) => setWorkspace(e.target.value || "default")}
          />
        </label>
        <button className="search-trigger" onClick={() => setPalette(true)}>
          Search & commands <kbd>⌘ K</kbd>
        </button>
        <div className="nav-items">
          {sections.map((s, i) => (
            <button
              key={s}
              className={section === s ? "active" : ""}
              onClick={() => navigate(s)}
            >
              <span>{String(i + 1).padStart(2, "0")}</span>
              {s}
              {s === "Intelligence" &&
                proposals.filter((p) => p.status === "pending").length > 0 && (
                  <b>
                    {proposals.filter((p) => p.status === "pending").length}
                  </b>
                )}
            </button>
          ))}
        </div>
        <div className="sidebar-bottom">
          <span className="dot" /> LOCAL / OFFLINE READY
          <small>Your evidence. Your decisions.</small>
        </div>
      </nav>
      <main>
        <header className="topbar" data-tauri-drag-region>
          <div>
            <span className="eyebrow">{workspace} / STRATEGIC WORKSPACE</span>
            <h1>{section}</h1>
          </div>
          <div className="actions">
            <label className="file-button">
              Import
              <input
                type="file"
                disabled={busy}
                accept=".json,.csv,.md,.txt"
                onChange={(e) => {
                  if (e.target.files?.[0]) void importFile(e.target.files[0]);
                  e.target.value = "";
                }}
              />
            </label>
            <button
              className="primary"
              onClick={() =>
                setEditing({
                  record: blank((kind || "person") as RecordData["kind"], workspace),
                })
              }
            >
              <IconPlus size={16} /> New record
            </button>
          </div>
        </header>
        {serviceWarnings.map(warning => <div className="notice" role="status" key={warning}>{warning}</div>)}
        {error && (
          <div className="notice" role="alert">
            {error}
            <button
              aria-label="Dismiss notification"
              onClick={() => setError("")}
            >
              <IconX size={16} />
            </button>
          </div>
        )}
        {section === "Help" ? (
          <Suspense fallback={<p>Loading help…</p>}><Help /></Suspense>
        ) : section === "Settings" ? (
          <section className="settings">
            <h2>Workspace preferences</h2>
            <label>
              Appearance
              <Select value={theme} onChange={(e) => setTheme(e.target.value)}>
                {["system", "light", "dark"].map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </Select>
            </label>
            <h2>Local API</h2>
            <p>
              Authenticated access on 127.0.0.1 (default port 47831). Browser origins are
              rejected. Same-user filesystem access remains trusted.
            </p>
            <label>
              <input
                type="checkbox"
                checked={apiEnabled}
                onChange={(e) => {
                  const value = e.target.checked;
                  command("settings_set", { key: "api_enabled", value })
                    .then(() => setApiEnabled(value))
                    .catch(fail);
                }}
              />{" "}
              Enable with desktop application
            </label>
            <button
              onClick={() =>
                command<{ token: string }>("token_rotate")
                  .then((v) => setToken(v.token))
                  .catch(fail)
              }
            >
              Create / rotate administrator token
            </button>
            {token && (
              <label>
                Copy now; stored in macOS Keychain
                <input
                  readOnly
                  type="password"
                  value={token}
                  onFocus={(e) => e.target.select()}
                />
                <button
                  onClick={() => {
                    void navigator.clipboard.writeText(token).catch(fail);
                  }}
                >
                  Copy token
                </button>
              </label>
            )}
            <h2>Data & recovery</h2>
            <button
              onClick={() =>
                command("backup")
                  .then((v) => setError(JSON.stringify(v)))
                  .catch(fail)
              }
            >
              Create verified backup
            </button>
            <button
              onClick={() =>
                command("doctor")
                  .then((v) => setError(JSON.stringify(v)))
                  .catch(fail)
              }
            >
              Check integrity
            </button>
            <button
              onClick={() =>
                command("export")
                  .then((v) =>
                    download("digidex-export.json", JSON.stringify(v, null, 2)),
                  )
                  .catch(fail)
              }
            >
              Export complete JSON
            </button>
            <p>
              Restore requires all Digidex processes closed. Use{" "}
              <code>digidex backup restore PATH --confirm</code>. A pre-restore
              recovery point is retained.
            </p>
            <h2>Scheduled backups & menu bar</h2>
            <p>
              Automatic local backups run daily while the app is open; the
              latest seven are retained by default.
            </p>
            <button
              onClick={() =>
                command("settings_set", { key: "backup_daily", value: false })
                  .then(() => setError("Automatic backups disabled."))
                  .catch(fail)
              }
            >
              Disable daily backups
            </button>
            <button
              onClick={() =>
                command("settings_set", { key: "backup_daily", value: true })
                  .then(() => setError("Automatic backups enabled."))
                  .catch(fail)
              }
            >
              Enable daily backups
            </button>
            <button
              onClick={() =>
                command("settings_set", { key: "tray_enabled", value: true })
                  .then(() => setError("Menu bar enabled after restart."))
                  .catch(fail)
              }
            >
              Enable menu bar
            </button>
            <button
              onClick={() =>
                command("settings_set", { key: "tray_enabled", value: false })
                  .then(() => setError("Menu bar disabled after restart."))
                  .catch(fail)
              }
            >
              Disable menu bar
            </button>
            <h2>Privacy</h2>
            <p>
              No telemetry or remote AI requests. Imports remain inert text. No
              outreach is sent by this application.
            </p>
          </section>
        ) : section === "Network" ||
          (section === "Strategy" && mode === "map") ? (
          <>
            {section === "Strategy" && <div className="toolbar"><button onClick={() => setMode("table")}>Dossiers</button></div>}
            <Suspense fallback={<p className="empty">Loading network…</p>}><Network
              key={`${workspace}:${section}`}
              workspace={workspace}
              focus={selected?.workspace === workspace ? selected.id : ""}
              onOpen={selectRecord}
              strategy={section === "Strategy"}
            /></Suspense>
            {selected && (
              <div className="graph-dossier">
                <h2>{selected.name}</h2>
                <p>{selected.notes}</p>
                <button onClick={() => setEditing({ record: selected })}>
                  Edit dossier
                </button>
                <button onClick={() => openRelationship()}>
                  Add relationship
                </button>
                <code>{selected.id}</code>
                {supportsActivity(selected.kind) && (
                  <DossierActivity
                    key={selected.id}
                    record={selected}
                    onOpen={(id) => void openId(id)}
                    onEdit={() => setEditing({ record: selected, activity: "edit" })}
                    onLog={() => setEditing({ record: selected, activity: "log" })}
                  />
                )}
              </div>
            )}
          </>
        ) : (
          <>
            {section === "Command Center" && (
              <section className="command-center">
                <div className="section-heading">
                  <div>
                    <span className="eyebrow">OPERATIONAL BRIEF</span>
                    <h2>What deserves your attention?</h2>
                  </div>
                  <div>
                    <button onClick={() => void briefing("daily")}>
                      Daily briefing
                    </button>
                    <button onClick={() => void briefing("weekly")}>
                      Weekly review
                    </button>
                  </div>
                </div>
                <div className="summary-strip">
                  <button onClick={() => navigate("Operations")}>
                    <strong>{attention.length}</strong> due / blocked
                  </button>
                  <button onClick={() => navigate("Intelligence")}>
                    <strong>
                      {proposals.filter((p) => p.status === "pending").length}
                    </strong>{" "}
                    awaiting review
                  </button>
                  <button onClick={() => navigate("Integrations")}>
                    <strong>{counts.integration ?? 0}</strong> integration
                    dossiers
                  </button>
                  <button onClick={() => navigate("Strategy")}>
                    <strong>{counts.move ?? 0}</strong> strategic moves
                  </button>
                </div>
                {attention.slice(0, 8).map((r) => (
                  <button
                    className="attention"
                    key={r.id}
                    onClick={() => selectRecord(r)}
                  >
                    <span className="badge">{r.kind}</span>
                    <strong>{r.name}</strong>
                    <span>{fieldText(r.fields.next_action) || r.status}</span>
                    <IconArrowUpRight size={16} />
                  </button>
                ))}
                {review && (
                  <details open>
                    <summary><IconChevronRight className="disclosure-icon" size={16} />
                      Stored {review.created_at.slice(0, 10)} review ·{" "}
                      {review.items.length} records
                    </summary>
                    {review.items.map((item) => (
                      <button
                        className="review-row"
                        key={item.id}
                        onClick={() => void openId(item.id)}
                      >
                        {item.name}
                        <span>{item.reason}</span>
                      </button>
                    ))}
                  </details>
                )}
              </section>
            )}
            {section === "Intelligence" && (
              <section className="proposal-queue">
                <h2>Review queue</h2>
                {proposals.map((p) => <ProposalCard key={p.id} proposal={p} resolve={approve} />)}
                {!proposals.length && (
                  <p className="muted">
                    No pending proposals. Import research or submit from the
                    CLI.
                  </p>
                )}
                <button
                  onClick={() =>
                    command("duplicates", { workspace })
                      .then((v) => setError(JSON.stringify(v)))
                      .catch(fail)
                  }
                >
                  Review duplicate names
                </button>
              </section>
            )}
            <div className="toolbar">
              <input
                aria-label="Search records"
                className="search"
                placeholder="Search names and notes…"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setOffset(0);
                }}
              />
              <Select
                aria-label="Entity type"
                value={kind}
                onChange={(e) => {
                  setKind(e.target.value);
                  setOffset(0);
                }}
              >
                <option value="">All entities</option>
                {kinds.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </Select>
              <button onClick={()=>setMode(mode === "grid" ? "table" : "grid")}>{mode === "grid" ? "Dossier list" : "Columns & table"}</button>
              {section === "Distribution" && (
                <button
                  onClick={() => setMode(mode === "board" ? "table" : "board")}
                >
                  {mode === "board" ? "Table" : "Board"}
                </button>
              )}
              {section === "Strategy" && (
                <button onClick={() => setMode("map")}>Strategic map</button>
              )}
              <span className="muted">
                {offset + 1}–{offset + rows.length}
              </span>
              <button
                disabled={!offset}
                onClick={() => setOffset(Math.max(0, offset - 100))}
              >
                Previous
              </button>
              <button
                disabled={rows.length < 100}
                onClick={() => setOffset(offset + 100)}
              >
                Next
              </button>
            </div>
            {mode === "grid" && <section className="record-table">
              <details><summary><IconChevronRight className="disclosure-icon" size={16} />Configure columns and saved views</summary>
                <div className="toolbar">{["kind","status","classification","confidence","revision","updated_at","next_action","follow_up","stage","contact_status","relationship_stage"].map(c=><label key={c}><input type="checkbox" checked={columns.includes(c)} onChange={()=>setColumns(prev=>prev.includes(c)?prev.filter(x=>x!==c):[...prev,c])}/>{c}</label>)}</div>
                <div className="toolbar"><label>List view name<input value={listViewName} onChange={e=>setListViewName(e.target.value)}/></label><button onClick={()=>{try {const views=saveListView(localStorage,listViewName,{workspace,kind,query,columns});setListCatalog({views,error:""});}catch(e){setListCatalog(previous=>({...previous,error:`List view not saved: ${String(e)}`}));}}}>Save list view</button>
                {listCatalog.error&&<p role="alert">{listCatalog.error}</p>}<label>Saved list views<Select value="" onChange={e=>{const v=listViews[e.target.value];if(v){setKind(v.kind);setQuery(v.query);setColumns(v.columns);setOffset(0);}}}><option value="">Load a view…</option>{Object.entries(listViews).filter(([,v])=>v.workspace===workspace).map(([key])=><option key={key} value={key}>{key.slice(workspace.length+1)}</option>)}</Select></label></div>
              </details>
              <table><thead><tr><th>Name</th>{columns.map(c=><th key={c}>{c.replaceAll("_"," ")}</th>)}</tr></thead><tbody>{rows.map(r=><tr key={r.id}><td><button onClick={()=>selectRecord(r)}>{r.name}</button></td>{columns.map(c=><td key={c}>{c === "contact_status" ? contactStatuses[r.fields.contact_status as keyof typeof contactStatuses] ?? "" : fieldText(c in r ? r[c as keyof RecordData] : r.fields[c])}</td>)}</tr>)}</tbody></table>
            </section>}
            {mode === "board" ? (
              <div className="board">
                {stages.map((stage) => (
                  <section key={stage}>
                    <h3>{stage}</h3>
                    {rows
                      .filter((r) => (r.fields.stage ?? stages[0]) === stage)
                      .map((r) => (
                        <article key={r.id}>
                          <button onClick={() => selectRecord(r)}>
                            {r.name}
                          </button>
                          <p>{fieldText(r.fields.next_action)}</p>
                          <Select
                            aria-label={`Stage for ${r.name}`}
                            value={fieldText(r.fields.stage) || stages[0]}
                            onChange={(e) =>
                              void updateStage(r, e.target.value)
                            }
                          >
                            {stages.map((s) => (
                              <option key={s}>{s}</option>
                            ))}
                          </Select>
                        </article>
                      ))}
                  </section>
                ))}
              </div>
            ) : null}
            <div className="dossier-layout">
              <section className="entity-list" aria-label="Entity list">
                {rows.map((r) => (
                  <button
                    key={r.id}
                    className={selected?.id === r.id ? "selected" : ""}
                    onClick={() => selectRecord(r)}
                  >
                    <span className="entity-icon">
                      {r.kind.slice(0, 2).toUpperCase()}
                    </span>
                    <span>
                      <strong>{r.name}</strong>
                      <small>
                        {r.kind} · {r.status}
                      </small>
                    </span>
                    <span className="revision">r{r.revision}</span>
                  </button>
                ))}
                {rows.length === 0 && (
                  <p className="empty">
                    No records match this view. Create a dossier or import
                    research.
                  </p>
                )}
              </section>
              <section className="dossier">
                {selected ? (
                  <>
                    <div className="dossier-header">
                      <span className="eyebrow">
                        {selected.kind} / {selected.status}
                      </span>
                      <h2>{selected.name}</h2>
                      <div className="chips">
                        <span className={"badge " + selected.classification}>
                          {selected.classification.replaceAll("_", " ")}
                        </span>
                        <span className="badge">
                          Confidence {selected.confidence}%
                        </span>
                        {selected.tags.map((t) => (
                          <span className="badge" key={t}>
                            #{t}
                          </span>
                        ))}
                      </div>
                      <div className="toolbar">
                        <button onClick={() => setEditing({ record: selected })}>
                          Edit dossier
                        </button>
                        <button
                          onClick={() => {
                            setSection("Network");
                          }}
                        >
                          Explore network
                        </button>
                        <button
                          onClick={() =>
                            navigator.clipboard
                              .writeText(selected.id)
                              .catch(fail)
                          }
                        >
                          Copy ID
                        </button>
                      </div>
                    </div>
                    <h3>Overview</h3>
                    <p className="notes">{selected.notes || "No notes yet."}</p>
                    {supportsActivity(selected.kind) && (
                      <DossierActivity
                        key={selected.id}
                        record={selected}
                        onOpen={(id) => void openId(id)}
                        onEdit={() => setEditing({ record: selected, activity: "edit" })}
                        onLog={() => setEditing({ record: selected, activity: "log" })}
                      />
                    )}
                    <dl>
                      {Object.entries(selected.fields)
                        .filter(([key]) => !supportsActivity(selected.kind) || !activityKeys.includes(key))
                        .map(([key, value]) => (
                          <React.Fragment key={key}>
                            <dt>{key.replaceAll("_", " ")}</dt>
                            <dd>
                              {key.endsWith("_id") &&
                              typeof value === "string" ? (
                                <button onClick={() => void openId(value)}>
                                  {value}
                                </button>
                              ) : (
                                <span className="notes">{fieldText(value)}</span>
                              )}
                            </dd>
                          </React.Fragment>
                        ))}
                    </dl>
                    <div className="record-meta">
                      Created {selected.created_at.slice(0, 10)} · Updated{" "}
                      {selected.updated_at.slice(0, 10)} · Revision{" "}
                      {selected.revision}
                      <br />
                      {selected.id}
                    </div>
                  </>
                ) : (
                  <div className="empty dossier-empty">
                    <IconPlus className="large-cross" size={36} />
                    <h2>Every connection starts with a record.</h2>
                    <p>
                      Select a dossier to inspect its evidence, context and next
                      actions.
                    </p>
                    <button
                      onClick={() =>
                        setEditing({
                          record: blank((kind || "person") as RecordData["kind"], workspace),
                        })
                      }
                    >
                      Create first record
                    </button>
                  </div>
                )}
              </section>
              <aside className="context">
                <div className="tabs">
                  {["Connections", "Evidence", "Timeline"].map((t) => (
                    <button
                      key={t}
                      className={contextTab === t ? "active" : ""}
                      onClick={() => setContextTab(t)}
                    >
                      {t}
                    </button>
                  ))}
                </div>
                {selected && contextTab === "Connections" ? (
                  <>
                    <button onClick={() => openRelationship()}>
                      <IconPlus size={16} /> Add connection
                    </button>
                    {edges.map((e) => (
                      <div key={e.id} className="connection-card">
                        <button
                          className="connection"
                          key={e.id}
                          onClick={() =>
                            void openId(
                              e.source === selected.id ? e.target : e.source,
                            )
                          }
                        >
                          <strong>{e.relationship}</strong>
                          <small>
                            {e.verified ? "Verified" : "Unverified"} ·{" "}
                            {e.confidence}%
                          </small>
                          <code>
                            {(e.source === selected.id
                              ? e.target
                              : e.source
                            ).slice(0, 8)}{" "}
                            <IconArrowUpRight size={13} />
                          </code>
                        </button>
                        <button className="icon-button connection-edit" aria-label="Edit connection" title="Edit connection" onClick={() => openRelationship(e)}>
                          <IconPencil size={17} />
                        </button>
                      </div>
                    ))}
                  </>
                ) : contextTab === "Evidence" ? (
                  <>
                    {selected?.sources.map((id) => (
                      <button
                        className="connection"
                        key={id}
                        onClick={() => void openId(id)}
                      >
                        Evidence {id.slice(0, 8)} <IconArrowUpRight size={13} />
                      </button>
                    ))}
                    {!selected?.sources.length && (
                      <p className="muted">
                        No evidence linked. Treat unsupported assertions as
                        hypotheses.
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    {selected && history?.recordId === selected.id && history.events.map(event => (
                      <HistoryEntry key={`${selected.id}:${event.seq}`} recordId={selected.id} event={event} />
                    ))}
                  </>
                )}
              </aside>
            </div>
          </>
        )}
      </main>
      {editing !== undefined && (
        <Editor
          key={editing.record.id || "new"}
          record={editing.record}
          initialActivity={editing.activity === "edit"}
          logCommunication={editing.activity === "log"}
          workspace={workspace}
          onClose={() => {
            setEditing(undefined);
            void load();
          }}
          onSaved={(r) => {
            selectRecord(r);
            setEditing(undefined);
            void load();
          }}
        />
      )}
      {palette && (
        <div className="modal-backdrop" onClick={() => setPalette(false)}>
          <section
            className="palette"
            role="dialog"
            aria-label="Command palette"
            onClick={(e) => e.stopPropagation()}
          >
            <input
              autoFocus
              placeholder="Search records or navigate…"
              value={paletteQuery}
              onChange={(e) => setPaletteQuery(e.target.value)}
            />
            {sections
              .filter((s) => s.toLowerCase().includes(paletteQuery.toLowerCase()))
              .map((s) => (
                <button key={s} onClick={() => navigate(s)}>
                  {s} <IconArrowUpRight size={13} />
                </button>
              ))}
            {paletteRows.map((r) => (
              <button
                key={r.id}
                onClick={() => {
                  navigate(Object.keys(sectionKinds).find(s => sectionKinds[s].includes(r.kind)) ?? "Command Center");
                  selectRecord(r);
                  setPaletteQuery("");
                }}
              >
                {r.name}
                <small>{r.kind}</small>
              </button>
            ))}
          </section>
        </div>
      )}
      {relationship && selected && (
        <div className="modal-backdrop">
          <section
            className="small-dialog"
            role="dialog"
            aria-label="New connection"
          >
            <h2>
              {editingEdge ? "Edit connection" : "Connect " + selected.name}
            </h2>
            {error && <p role="alert">{error}</p>}
            <label>
              Target entity ID
              <input
                value={target}
                onChange={(e) => setTarget(e.target.value)}
              />
            </label>
            <label>
              Relationship
              <input
                placeholder="maintains, works_for, unlocks…"
                value={relation}
                onChange={(e) => setRelation(e.target.value)}
              />
            </label>
            <label>
              Evidence IDs
              <textarea
                value={evidence}
                onChange={(e) => setEvidence(e.target.value)}
              />
            </label>
            <label>
              <input
                type="checkbox"
                checked={verified}
                onChange={(e) => setVerified(e.target.checked)}
              />{" "}
              Verified (requires evidence)
            </label>
            <label>
              Notes
              <textarea
                value={edgeNotes}
                onChange={(e) => setEdgeNotes(e.target.value)}
              />
            </label>
            <label>
              Status
              <Select
                value={edgeStatus}
                onChange={(e) => setEdgeStatus(e.target.value)}
              >
                <option>active</option>
                <option>hypothetical</option>
                <option>inactive</option>
                <option>archived</option>
              </Select>
            </label>
            <button onClick={closeRelationship}>Cancel</button>
            <button className="primary" disabled={savingConnection} onClick={() => void saveEdge()}>
              Save connection
            </button>
          </section>
        </div>
      )}
      {importPreview && (
        <div className="modal-backdrop">
          <section className="editor" role="dialog" aria-label="Import preview">
            <h2>Review import: {importPreview.name}</h2>
            {importNotice && <p role={importNotice.error ? "alert" : "status"}>{importNotice.text}</p>}
            <p>
              {importPreview.format === "json"
                ? "Portable data will be inserted atomically; existing IDs cause rejection."
                : "Text is untrusted research and will become a proposal for review."}
            </p>
            {importPreview.format === "csv" && (
              <label>
                CSV column mapping (JSON: source header → name, notes, supported
                field, or ignore)
                <textarea
                  value={csvMapping}
                  onChange={(e) => setCsvMapping(e.target.value)}
                />
              </label>
            )}
            <pre>{importPreview.text.slice(0, 12000)}</pre>
            <button disabled={busy} onClick={() => setImportPreview(null)}>Cancel</button>
            <button disabled={busy} onClick={() => void applyImport(true)}>
              Validate / dry-run
            </button>
            <button
              className="primary"
              disabled={busy}
              onClick={() => void applyImport()}
            >
              Apply import
            </button>
          </section>
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
