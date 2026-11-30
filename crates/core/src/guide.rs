use crate::{Error, Result};
use serde_json::{json, Value};

const GUIDE: &str = include_str!("../../../HOW_TO.md");

/// Only the bundled operator guide is accessible; never accepts a filesystem path.
pub fn guide(args: &Value) -> Result<Value> {
    let sections: Vec<_> = GUIDE
        .split("\n## ")
        .skip(1)
        .filter_map(|part| {
            let title = part.lines().next()?;
            let (id, _) = title.split_once(". ")?;
            id.parse::<u32>().ok()?;
            Some((id, title, format!("## {part}")))
        })
        .collect();
    if let Some(id) = args
        .get("section")
        .and_then(Value::as_str)
        .filter(|s| !s.is_empty())
    {
        let (_, title, markdown) = sections
            .iter()
            .find(|(key, _, _)| *key == id)
            .ok_or(Error::NotFound)?;
        return Ok(json!({"title":title,"markdown":markdown}));
    }
    if args.get("full").and_then(Value::as_bool) == Some(true) {
        return Ok(json!({"title":"Digidex how-to","markdown":GUIDE}));
    }
    Ok(
        json!({"title":"Digidex how-to","sections":sections.iter().map(|(id,title,_)|json!({"id":id,"title":title})).collect::<Vec<_>>(),"usage":"Request guide with section (1–19), or full:true for the complete Markdown guide"}),
    )
}
