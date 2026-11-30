use digidex_core::*;
use serde_json::{json, Value};
use std::time::Instant;
fn main() {
    let args: Vec<String> = std::env::args().collect();
    let profile = std::path::PathBuf::from(args.get(1).expect("profile required"));
    let scale = args
        .get(2)
        .and_then(|s| s.parse::<usize>().ok())
        .unwrap_or(1);
    if args.get(2).is_some_and(|s| s == "--query-only") {
        let store = Store::open(&profile).unwrap();
        let mut samples = vec![];
        for _ in 0..20 {
            let t = Instant::now();
            let graph = store.graph("person-42", None, 2, false, "").unwrap();
            samples.push((
                t.elapsed().as_secs_f64() * 1000.,
                graph["nodes"].as_array().unwrap().len(),
            ));
        }
        samples.sort_by(|a, b| a.0.total_cmp(&b.0));
        println!(
            "{}",
            json!({"graph_median_ms":samples[10].0,"graph_p95_ms":samples[19].0,"nodes":samples[10].1,"profile":profile})
        );
        return;
    }
    assert!(!profile.exists(), "benchmark requires a new profile");
    let mut store = Store::open(&profile).unwrap();
    let mut records = vec![];
    let stamp = now();
    for (kind, count) in [
        ("person", 1000),
        ("organization", 1000),
        ("product", 5000),
        ("evidence", 100000),
        ("conversation", 10000),
        ("task", 5000),
        ("opportunity", 5000),
    ] {
        for i in 0..count * scale {
            let fields = if kind == "evidence" {
                json!({"claim":"Synthetic benchmark evidence, never user data","source_document":"benchmark fixture"})
            } else {
                json!({})
            };
            records.push(json!({"id":format!("{kind}-{i}"),"kind":kind,"name":format!("Benchmark {kind} {i}"),"workspace":"benchmark","classification":"hypothesis","notes":"Representative synthetic benchmark record for search and storage measurements.","status":"active","confidence":0,"tags":[],"fields":fields,"sources":[],"revision":1,"created_at":stamp,"updated_at":stamp}));
        }
    }
    let edges:Vec<Value>=(0..25000*scale).map(|i|json!({"id":format!("edge-{i}"),"source":format!("person-{}",i%(1000*scale)),"target":format!("product-{}",(i*17+i/1000)%(5000*scale)),"relationship":"evaluates","confidence":0,"revision":1})).collect();
    let count = records.len();
    let edge_count = edges.len();
    let start = Instant::now();
    store
        .execute(
            Request {
                action: "import".into(),
                args: json!({"records":records,"edges":edges}),
                dry_run: false,
            },
            &Principal::admin(),
        )
        .unwrap();
    let import_ms = start.elapsed().as_secs_f64() * 1000.;
    let mut searches = vec![];
    let mut dossiers = vec![];
    for _ in 0..30 {
        let t = Instant::now();
        store
            .list("person", "benchmark", "Benchmark person 42", 50, 0)
            .unwrap();
        searches.push(t.elapsed().as_secs_f64() * 1000.);
        let t = Instant::now();
        store.get("person-42").unwrap();
        dossiers.push(t.elapsed().as_secs_f64() * 1000.);
    }
    let t = Instant::now();
    let graph = store.graph("person-42", None, 2, false, "").unwrap();
    let graph_ms = t.elapsed().as_secs_f64() * 1000.;
    let backup = profile.join("benchmark-backup.db");
    let t = Instant::now();
    store.backup(&backup).unwrap();
    let backup_ms = t.elapsed().as_secs_f64() * 1000.;
    drop(store);
    let clean = profile.join("restored");
    let t = Instant::now();
    restore(&clean, &backup, true).unwrap();
    let restore_ms = t.elapsed().as_secs_f64() * 1000.;
    Store::open(&clean).unwrap().integrity().unwrap();
    searches.sort_by(f64::total_cmp);
    dossiers.sort_by(f64::total_cmp);
    println!("{}",serde_json::to_string_pretty(&json!({"scale":scale,"records":count,"relationships":edge_count,"import_ms":import_ms,"search_median_ms":searches[15],"search_p95_ms":searches[28],"dossier_median_ms":dossiers[15],"graph_ms":graph_ms,"graph_nodes":graph["nodes"].as_array().unwrap().len(),"backup_ms":backup_ms,"restore_ms":restore_ms,"database_bytes":std::fs::metadata(backup).unwrap().len(),"hardware":std::env::consts::ARCH})).unwrap());
}
