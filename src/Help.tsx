import { useEffect, useState } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { command, download } from "./bridge";

export default function Help() {
  const [markdown, setMarkdown] = useState("");
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState("1");
  useEffect(() => {
    let active = true;
    command<{markdown:string}>("guide", {full:true}).then(v => {
      if (active) setMarkdown(v.markdown);
    }).catch(e => {if (active) setError(String(e));});
    return () => {active = false;};
  }, []);
  const sections = markdown.split("\n## ").slice(1).flatMap(part => {
    const title = part.split("\n")[0];
    const match = /^(\d+)\. /.exec(title);
    return match ? [{id:match[1], title, content:`## ${part}`}] : [];
  });
  const matches = sections.filter(s => s.content.toLowerCase().includes(query.toLowerCase()));
  const current = matches.find(s => s.id === selected) ?? matches[0];
  return <section className="help-guide" aria-label="Digidex how-to guide">
    <p>Offline instructions for humans and agents: UI, CLI and API workflows.</p>
    <p>Agents: <code>digidex guide</code> lists topics; <code>digidex guide --section 5</code> reads one.
      API: <code>{'{"action":"guide","args":{"section":"5"}}'}</code>.</p>
    <div className="toolbar">
      <label>Search help<input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Try evidence, archive or API…" /></label>
      <button disabled={!markdown} onClick={()=>void download("digidex-how-to.md",markdown)}>Export guide</button>
    </div>
    {error && <p role="alert">{error}</p>}
    {!markdown && !error && <p>Loading guide…</p>}
    <div className="help-layout">
      <nav aria-label="Help topics">{matches.map(s=><button key={s.id} aria-current={s.id===current?.id ? "page" : undefined} onClick={()=>setSelected(s.id)}>{s.title}</button>)}</nav>
      <article className="help-content" aria-label={current?.title ?? "Help results"}>
        {current ? <Markdown remarkPlugins={[remarkGfm]} skipHtml components={{
          a:({children,href}) => href?.startsWith("#")
            ? <button className="help-link" onClick={()=>{const id=/^#(\d+)-/.exec(href)?.[1];if(id){setQuery("");setSelected(id);}}}>{children}</button>
            : <span title={`Repository reference: ${href ?? ""}`}>{children}</span>,
          table:({children})=><div className="help-table"><table>{children}</table></div>,
        }}>{current.content}</Markdown> : markdown && <p>No matching topics. Try another search.</p>}
      </article>
    </div>
  </section>;
}
