import { Select } from "./Select";
import { useEffect, useRef, useState } from "react";
import { command, download } from "./bridge";
import { NetworkCanvas } from "./NetworkCanvas";
import { IconChevronRight } from "@tabler/icons-react";
import { latestRequest } from "./latest-request";
import { type RecordData, type Edge, type SavedView, savedViewsSchema, kinds } from "./contracts";
type Graph = {
  nodes: RecordData[];
  edges: Edge[];
  path?: string[] | null;
  truncated?: boolean;
};
export function Network({
  focus,
  workspace,
  onOpen,
  strategy = false,
}: {
  focus: string;
  workspace: string;
  onOpen: (r: RecordData) => void;
  strategy?: boolean;
}) {
  const [graph, setGraph] = useState<Graph>({ nodes: [], edges: [] });
  const [start, setStart] = useState(focus);
  const [target, setTarget] = useState("");
  const [pathTarget,setPathTarget] = useState("");
  const [depth, setDepth] = useState(1);
  const [verified, setVerified] = useState(false);
  const [directed, setDirected] = useState(false);
  const [type, setType] = useState("");
  const [confidence, setConfidence] = useState(0);
  const [relation, setRelation] = useState("");
  const [date, setDate] = useState("");
  const [exclude, setExclude] = useState("");
  const [error, setError] = useState("");
  const [loading,setLoading] = useState(false);
  const [canvasReady,setCanvasReady]=useState(false);
  const [edge, setEdge] = useState<Edge | null>(null);
  const [view, setView] = useState({ x: 0, y: 0, scale: 1 });

  const [saved, setSaved] = useState<SavedView[]>([]);
  const [restoreEpoch,setRestoreEpoch] = useState(0);
  const [viewName, setViewName] = useState("");
  const [savedReady,setSavedReady]=useState(false);
  const [saving,setSaving]=useState(false);
  const saveBusy=useRef(false);
  const savedSnapshot=useRef<unknown>(null);
  const [savedError,setSavedError]=useState("");
  const [viewsRequest]=useState(latestRequest);
  async function loadViews() {
    setSavedReady(false);setSavedError("");
    await viewsRequest.run(async()=>{
      const raw=await command<unknown>("settings_get",{key:"saved_views"});
      return {raw,parsed:savedViewsSchema.parse(raw??[])};
    },({raw,parsed})=>{savedSnapshot.current=raw;setSaved(parsed);setSavedReady(true);},
    e=>setSavedError(`Could not load saved views: ${String(e)}`));
  }
  useEffect(()=>{void loadViews();return ()=>viewsRequest.invalidate();},[viewsRequest]);
  async function saveView() {
    if(!savedReady||!canvasReady||loading||saveBusy.current)return;
    if (!viewName.trim()) {setSavedError("Name this view first."); return;}
    const value = {layout_version:2 as const,name:viewName.trim(), workspace, start, target, depth, verified, directed, type, confidence, relation, date, exclude, view, path_target:pathTarget};
    // Preserve extension fields in existing entries, including entries in other workspaces.
    const previous=(savedSnapshot.current??[]) as SavedView[];
    const same=(v:SavedView)=>v.name===value.name&&v.workspace===workspace;
    const next=[...previous.filter(v=>!same(v)),{...previous.find(same),...value}];
    saveBusy.current=true;setSaving(true);setSavedError("");
    try {
      const parsed=savedViewsSchema.parse(next);
      await command("settings_set",{key:"saved_views",value:next,expected_value:savedSnapshot.current});
      savedSnapshot.current=next;setSaved(parsed);setSavedError("View saved.");
    } catch(e){setSavedError(`View not saved: ${String(e)}. Reload views before retrying a conflict.`);}
    finally {saveBusy.current=false;setSaving(false);}
  }
  function restoreView(v:SavedView) {
    fittedFocus.current = v.layout_version===2 ? v.start : null;
    setRestoreEpoch(n=>n+1);
    setPathTarget(v.path_target??"");
    setStart(v.start); setTarget(v.target); setDepth(v.depth); setVerified(v.verified); setDirected(v.directed); setType(v.type); setConfidence(v.confidence); setRelation(v.relation); setDate(v.date); setExclude(v.exclude); setView({...v.view,scale:Math.max(.1,Math.min(2.5,v.view.scale))}); setViewName(v.name);
  }
  const fittedFocus = useRef<string | null>(null);
  useEffect(()=>{if(fittedFocus.current!==start)fittedFocus.current=null;},[start]);
  const [graphRequest] = useState(latestRequest);
  async function load() {
    setError("");
    setLoading(true);setCanvasReady(false);
    setGraph({nodes:[],edges:[]});
    setEdge(null);
    await graphRequest.run(async () => {
      if (!start) {
        const rows = await command<RecordData[]>("list", {kind:strategy?"move":"",workspace,limit:1});
        return {focus:rows[0]?.id, graph:{nodes:[],edges:[]} as Graph};
      }
      return {focus:undefined, graph:await command<Graph>("graph", {
        id:start, depth, verified, exclude,
        filter:{directed,min_confidence:confidence,kind:type||null,relationship:relation||null,since:date||null},
        ...(pathTarget ? {target:pathTarget} : {}),
      })};
    }, result=>{setLoading(false);setGraph(result.graph);if(result.focus)setStart(result.focus);}, e=>{setLoading(false);setError(String(e));});
  }
  useEffect(() => {
    setEdge(null);
    void load();
    return () => graphRequest.invalidate();
  }, [start, depth, verified, exclude, directed, confidence, type, relation, date, workspace, strategy, graphRequest, restoreEpoch, pathTarget]);
  useEffect(() => {
    if (focus) setStart(focus);
  }, [focus]);
  useEffect(() => {
    if (!graph.nodes.length) return;
    let cancelled = false;
    let frame = 0;
    void command<{enabled:boolean}>("graph_benchmark").then(({enabled}) => {
      if (!enabled || cancelled) return;
      const intervals:number[] = [];
      let previous = 0;
      const tick = (time:number) => {
        if (cancelled) return;
        if (previous) intervals.push(time-previous);
        previous = time;
        if (intervals.length < 120) frame=requestAnimationFrame(tick);
        else void command("graph_benchmark", {nodes:graph.nodes.length, edges:graph.edges.length, intervals_ms:intervals, scope:"120 requestAnimationFrame intervals with a rendered graph; not input-to-paint latency"});
      };
      frame=requestAnimationFrame(tick);
    }).catch(()=>{});
    return ()=>{cancelled=true;cancelAnimationFrame(frame);};
  }, [graph]);
  // The core filters traversal and retains its focus anchor. Do not apply a
  // second, incompatible node-confidence filter or export a different graph.
  const {nodes,edges}=graph;
  return (
    <section className="network">
      <details className="network-options"><summary><IconChevronRight className="disclosure-icon" size={16}/> Views & lenses</summary><div className="toolbar">
        <label>View name<input value={viewName} onChange={e=>setViewName(e.target.value)} /></label>
        <button disabled={!savedReady||saving||loading||!canvasReady} onClick={()=>void saveView()}>Save view</button>
        <button disabled={saving} onClick={()=>void loadViews()}>Reload views</button>
        <label>Saved views<Select value="" onChange={e=>{const v=saved.find(v=>v.workspace===workspace && v.name===e.target.value); if(v) restoreView(v);}}><option value="">Load a view…</option>{saved.filter(v=>v.workspace===workspace).map(v=><option key={v.name}>{v.name}</option>)}</Select></label>
        <label>Network lens<Select value={relation} onChange={e=>{setRelation(e.target.value);setType("");setDirected(false);}}>
          <option value="">All connections</option><option value="works_for">Organizational hierarchy</option><option value="distribut">Distribution pathways</option><option value="introduc">Introductions</option><option value="depends">Product dependencies</option><option value="competes">Competitive landscape</option><option value="unlocks">Opportunity network</option><option value="supports">Strategic support</option>
        </Select></label>
      </div></details>
      <div className="toolbar network-primary">
        <label>
          Focus ID
          <input value={start} onChange={(e) => setStart(e.target.value)} />
        </label>
        <label>
          Hops
          <Select value={depth} onChange={(e) => setDepth(+e.target.value)}>
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </Select>
        </label>
        <label>
          Type
          <Select value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">All</option>
            {kinds.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </Select>
        </label>
        <label>
          <input
            type="checkbox"
            checked={verified}
            onChange={(e) => setVerified(e.target.checked)}
          />{" "}
          Verified only
        </label>
        <label>
          <input
            type="checkbox"
            checked={directed}
            onChange={(e) => setDirected(e.target.checked)}
          />
          Follow direction
        </label>
        <button
          disabled={loading}
          onClick={() =>
            download("digidex-graph.json", JSON.stringify(graph, null, 2))
          }
        >
          Export
        </button>

      </div>
      <details className="network-options"><summary><IconChevronRight className="disclosure-icon" size={16}/> Path & advanced filters</summary><div className="toolbar">
        <label>
          Target ID
          <input value={target} onChange={(e) => setTarget(e.target.value)} />
        </label>
        <button disabled={!start.trim()||!target.trim()} onClick={() => {setPathTarget(target.trim());setRestoreEpoch(n=>n+1);}}>Find path</button>
        <button disabled={!pathTarget} onClick={()=>setPathTarget("")}>Show neighborhood</button>
        <label>
          Exclude node
          <input value={exclude} onChange={(e) => setExclude(e.target.value)} />
        </label>
        <label>
          Relationship
          <input
            value={relation}
            onChange={(e) => setRelation(e.target.value)}
          />
        </label>
        <label>
          Confidence ≥
          <input
            type="number"
            min="0"
            max="100"
            value={confidence}
            onChange={(e) => setConfidence(+e.target.value)}
          />
        </label>
        <label>
          Updated since
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
      </div></details>
      {savedError && <p role="status">{savedError}</p>}
      {error && <p role="alert">{error}</p>}
      {loading && <p role="status">Loading network…</p>}
      <p className="muted">
        {nodes.length} nodes · {edges.length} connections · solid: verified /
        dashed: unverified · scroll to zoom; drag to pan; double-click to
        focus
      </p>
      <NetworkCanvas key={restoreEpoch} nodes={nodes} edges={edges} directed={directed} focus={start} path={graph.path} view={view} onView={setView} onFocus={setStart} onOpen={onOpen} onEdge={setEdge} selectedEdgeId={edge?.id??null} onReady={setCanvasReady} preserveViewport={fittedFocus.current===start} />
      {!loading && !error && !nodes.length && (
        <p className="empty">
          Create records and relationships, then choose a focus.
        </p>
      )}
      {graph.truncated && (
        <p>
          Neighborhood limited to 500 nodes or 1,000 connections per node. Narrow filters or reduce depth.
        </p>
      )}
      {!loading && !error && pathTarget && !graph.path && <p role="status">No path to {pathTarget} found within the current filters and hop limit{graph.truncated ? "; search was truncated" : ""}.</p>}
      {graph.path && <p>Path: {graph.path.join(" → ")}</p>}
      {edge && (
        <aside className="edge-detail">
          <button onClick={() => setEdge(null)}>Close connection</button>
          <h3>{edge.relationship}</h3>
          <p>
            {edge.verified
              ? "Verified relationship"
              : "Unverified relationship"}{" "}
            · {edge.confidence}% confidence · {edge.direction}
          </p>
          <p>{edge.notes}</p>
          {edge.evidence.map((id) => (
            <button
              key={id}
              onClick={() =>
                command<RecordData>("show", { id })
                  .then(onOpen)
                  .catch((e) => setError(String(e)))
              }
            >
              Inspect evidence {id.slice(0, 8)}
            </button>
          ))}
        </aside>
      )}
    </section>
  );
}
