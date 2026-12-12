use clap::{Args, Parser, Subcommand};
use digidex_core::*;
use serde_json::{json, Value};
use std::fs::OpenOptions;
use std::io::{self, BufWriter, Read, Write};
use std::path::{Path, PathBuf};
#[derive(Parser)]
#[command(
    name = "digidex",
    version,
    about = "Local strategic intelligence. Standalone native CLI; all output is JSON.",
    after_help = "Examples:\n  digidex people list --json\n  digidex people create --input person.json --dry-run\n  digidex command --input request.json\n  digidex api token --label analyst --role researcher\n  digidex backup restore snapshot.db --confirm"
)]
struct Cli {
    #[arg(long, global = true)]
    profile: Option<PathBuf>,
    #[arg(long, global = true)]
    json: bool,
    #[command(subcommand)]
    command: Command,
}
#[derive(Subcommand)]
enum Command {
    /// Read the bundled how-to guide (index by default)
    Guide {
        #[arg(long, conflicts_with = "full")]
        section: Option<String>,
        #[arg(long)]
        full: bool,
    },
    Doctor,
    Status,
    Capabilities,
    #[command(visible_aliases=["organizations","products","platforms","integrations","opportunities","signals","evidence","tasks","moves","scenarios","sources","conversations","campaigns","resources","risks","decisions","experiments","communities","events","channels","milestones","outcomes","problems"])]
    People {
        #[command(subcommand)]
        operation: EntityOp,
    },
    Relationships {
        #[command(subcommand)]
        operation: EdgeOp,
    },
    Graph {
        #[command(subcommand)]
        operation: GraphOp,
    },
    Proposals {
        #[command(subcommand)]
        operation: ProposalOp,
    },
    Research {
        #[command(subcommand)]
        operation: ResearchOp,
    },
    Strategy {
        #[arg(value_parser=["moves","scenarios"])]
        kind: String,
    },
    Review {
        #[arg(value_parser=["daily","weekly"])]
        period: String,
        #[arg(long, default_value = "")]
        workspace: String,
    },
    Export {
        #[arg(long,default_value="json",value_parser=["json","csv","markdown","graph"])]
        format: String,
        #[arg(long)]
        out: PathBuf,
        #[arg(long, default_value = "")]
        kind: String,
    },
    Import {
        input: PathBuf,
        #[arg(long)]
        dry_run: bool,
    },
    Backup {
        #[command(subcommand)]
        operation: BackupOp,
    },
    Api {
        #[command(subcommand)]
        operation: ApiOp,
    },
    /// Execute the shared versioned domain request contract
    Command {
        #[arg(long)]
        input: PathBuf,
        #[arg(long)]
        dry_run: bool,
    },
}
#[derive(Args)]
struct Input {
    #[arg(long)]
    input: PathBuf,
    #[arg(long)]
    dry_run: bool,
}
#[derive(Subcommand)]
enum EntityOp {
    List {
        #[arg(long, default_value = "100")]
        limit: usize,
        #[arg(long, default_value = "0")]
        offset: usize,
        #[arg(long, default_value = "")]
        workspace: String,
    },
    Show {
        id: String,
    },
    Search {
        query: String,
    },
    Create(Input),
    Add(Input),
    Update {
        id: String,
        #[arg(long)]
        patch: PathBuf,
        #[arg(long)]
        expected_revision: i64,
        #[arg(long)]
        dry_run: bool,
    },
    Rank,
}
#[derive(Subcommand)]
enum EdgeOp {
    List {
        #[arg(long, default_value = "")]
        id: String,
    },
    Create(Input),
}
#[derive(Subcommand)]
enum GraphOp {
    Neighbors {
        id: String,
        #[arg(long, default_value = "2")]
        depth: usize,
        #[arg(long)]
        verified: bool,
    },
    Path {
        source: String,
        target: String,
        #[arg(long, default_value = "6")]
        depth: usize,
        #[arg(long)]
        verified: bool,
        #[arg(long, default_value = "")]
        exclude: String,
    },
}
#[derive(Subcommand)]
enum ProposalOp {
    List,
    Show {
        id: String,
    },
    Create(Input),
    Approve {
        id: String,
        #[arg(long)]
        confirm: bool,
        #[arg(long)]
        dry_run: bool,
    },
    Reject {
        id: String,
        #[arg(long)]
        confirm: bool,
    },
}
#[derive(Subcommand)]
enum ResearchOp {
    Ingest {
        path: PathBuf,
        #[arg(long)]
        dry_run: bool,
        #[arg(long)]
        propose: bool,
    },
}
#[derive(Subcommand)]
enum BackupOp {
    Create,
    Verify {
        path: PathBuf,
    },
    Restore {
        path: PathBuf,
        #[arg(long)]
        confirm: bool,
    },
}
#[derive(Subcommand)]
enum ApiOp {
    Serve {
        #[arg(long, default_value = "47831")]
        port: u16,
    },
    Token {
        #[arg(long)]
        label: String,
        #[arg(long,value_parser=["observer","researcher","editor","administrator"])]
        role: String,
        #[arg(long, value_delimiter = ',')]
        records: Vec<String>,
        #[arg(long, value_delimiter = ',')]
        fields: Vec<String>,
    },
}
fn read_bounded_text(path: &Path, max_bytes: u64, size_error: &str) -> Result<String> {
    let mut options = OpenOptions::new();
    options.read(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        // A named pipe can block on open, before we can inspect the handle.
        options.custom_flags(libc::O_NONBLOCK);
    }
    let file = options.open(path)?;
    let metadata = file.metadata()?;
    if !metadata.is_file() {
        return Err(Error::Invalid("Input must be a regular file".into()));
    }
    if metadata.len() > max_bytes {
        return Err(Error::Invalid(size_error.into()));
    }
    let mut bytes = Vec::new();
    file.take(max_bytes + 1).read_to_end(&mut bytes)?;
    if bytes.len() as u64 > max_bytes {
        return Err(Error::Invalid(size_error.into()));
    }
    Ok(String::from_utf8(bytes)
        .map_err(|error| io::Error::new(io::ErrorKind::InvalidData, error))?)
}
fn read(path: &Path) -> Result<Value> {
    let text = read_bounded_text(path, 64 * 1024 * 1024, "Input exceeds 64 MiB")?;
    Ok(serde_json::from_str(&text)?)
}
fn csv_cell(value: &str) -> String {
    let first_visible =
        value.trim_start_matches(|c: char| c.is_whitespace() || c.is_control() || c == '\u{feff}');
    let needs_text_prefix = value.starts_with(['\t', '\r', '\n'])
        || first_visible.starts_with(['=', '+', '-', '@', '＝', '＋', '－', '＠']);
    let prefix = if needs_text_prefix { "'" } else { "" };
    format!("\"{prefix}{}\"", value.replace('"', "\"\""))
}
fn write_export(store: &Store, format: &str, kind: &str, out: &mut impl Write) -> Result<()> {
    match format {
        "json" => serde_json::to_writer_pretty(out, &store.export()?)?,
        "graph" => serde_json::to_writer_pretty(out, &store.export_edges()?)?,
        "markdown" => {
            let mut first = true;
            store.visit_export_records(kind, |record| {
                if !first {
                    out.write_all(b"\n\n---\n\n")?;
                }
                first = false;
                write!(
                    out,
                    "# {}\n\nID: {} · revision {} · {}\n\n{}\n\n```json\n",
                    record.name, record.id, record.revision, record.classification, record.notes
                )?;
                serde_json::to_writer_pretty(&mut *out, &record.fields)?;
                out.write_all(b"\n```")?;
                Ok(())
            })?;
        }
        _ => {
            out.write_all(b"id,kind,name,notes,revision\n")?;
            store.visit_export_records(kind, |record| {
                writeln!(
                    out,
                    "{},{},{},{},{}",
                    csv_cell(&record.id),
                    csv_cell(&record.kind),
                    csv_cell(&record.name),
                    csv_cell(&record.notes),
                    record.revision
                )?;
                Ok(())
            })?;
        }
    }
    Ok(())
}
fn execute(s: &mut Store, action: &str, args: Value, dry_run: bool) -> Result<Value> {
    s.execute(
        Request {
            action: action.into(),
            args,
            dry_run,
        },
        &Principal::admin(),
    )
}
fn kind() -> String {
    let mut args = std::env::args().skip(1);
    let mut command = String::new();
    while let Some(arg) = args.next() {
        if arg == "--profile" {
            args.next();
            continue;
        }
        if arg.starts_with('-') {
            continue;
        }
        command = arg;
        break;
    }
    let names = [
        ("people", "person"),
        ("organizations", "organization"),
        ("products", "product"),
        ("platforms", "platform"),
        ("integrations", "integration"),
        ("opportunities", "opportunity"),
        ("evidence", "evidence"),
        ("communities", "community"),
    ];
    for a in [command] {
        if let Some((_, k)) = names.iter().find(|(n, _)| *n == a) {
            return k.to_string();
        }
        let singular = a.trim_end_matches('s');
        if KINDS.contains(&singular) {
            return singular.into();
        }
    }
    "person".into()
}
fn run(c: Cli) -> Result<Value> {
    if let Command::Guide { section, full } = &c.command {
        return digidex_core::guide::guide(&json!({"section":section,"full":full}));
    }
    if let Command::Backup {
        operation: BackupOp::Verify { path },
    } = &c.command
    {
        return verify_backup(path);
    }
    let profile = c.profile.unwrap_or_else(default_profile);
    if let Command::Backup {
        operation: BackupOp::Restore { path, confirm },
    } = &c.command
    {
        return restore(&profile, path, *confirm);
    }
    let mut s = Store::open(&profile)?;
    match c.command {
        Command::Guide { .. } => unreachable!(),
        Command::Doctor => execute(&mut s, "doctor", json!({}), false),
        Command::Status => execute(&mut s, "status", json!({}), false),
        Command::Capabilities => execute(&mut s, "capabilities", json!({}), false),
        Command::People { operation } => {
            let k = kind();
            match operation {
                EntityOp::List {
                    limit,
                    offset,
                    workspace,
                } => execute(
                    &mut s,
                    "list",
                    json!({"kind":k,"limit":limit,"offset":offset,"workspace":workspace}),
                    false,
                ),
                EntityOp::Show { id } => execute(&mut s, "show", json!({"id":id}), false),
                EntityOp::Search { query } => {
                    execute(&mut s, "list", json!({"kind":k,"query":query}), false)
                }
                EntityOp::Create(i) | EntityOp::Add(i) => {
                    let mut r = read(&i.input)?;
                    r.as_object_mut()
                        .ok_or_else(|| Error::Invalid("Entity input must be an object".into()))?
                        .insert("kind".into(), json!(k));
                    execute(&mut s, "mutate", json!({"record":r}), i.dry_run)
                }
                EntityOp::Update {
                    id,
                    patch,
                    expected_revision,
                    dry_run,
                } => {
                    let mut r = serde_json::to_value(s.get(&id)?)?;
                    let patch = read(&patch)?;
                    for (k, v) in patch
                        .as_object()
                        .ok_or_else(|| Error::Invalid("Patch must be object".into()))?
                    {
                        if [
                            "id",
                            "revision",
                            "created_at",
                            "updated_at",
                            "kind",
                            "workspace",
                        ]
                        .contains(&k.as_str())
                        {
                            return Err(Error::Invalid("Immutable patch field".into()));
                        }
                        r[k] = v.clone();
                    }
                    execute(
                        &mut s,
                        "mutate",
                        json!({"record":r,"expected_revision":expected_revision}),
                        dry_run,
                    )
                }
                EntityOp::Rank => execute(&mut s, "rank", json!({}), false),
            }
        }
        Command::Relationships { operation } => match operation {
            EdgeOp::List { id } => execute(&mut s, "edges", json!({"id":id}), false),
            EdgeOp::Create(i) => {
                execute(&mut s, "mutate", json!({"edge":read(&i.input)?}), i.dry_run)
            }
        },
        Command::Graph { operation } => match operation {
            GraphOp::Neighbors {
                id,
                depth,
                verified,
            } => execute(
                &mut s,
                "graph",
                json!({"id":id,"depth":depth,"verified":verified}),
                false,
            ),
            GraphOp::Path {
                source,
                target,
                depth,
                verified,
                exclude,
            } => execute(
                &mut s,
                "graph",
                json!({"id":source,"target":target,"depth":depth,"verified":verified,"exclude":exclude}),
                false,
            ),
        },
        Command::Proposals { operation } => match operation {
            ProposalOp::List => execute(&mut s, "proposals", json!({}), false),
            ProposalOp::Show { id } => execute(&mut s, "proposal", json!({"id":id}), false),
            ProposalOp::Create(i) => execute(&mut s, "propose", read(&i.input)?, i.dry_run),
            ProposalOp::Approve {
                id,
                confirm,
                dry_run,
            } => execute(
                &mut s,
                "approve",
                json!({"id":id,"confirm":confirm}),
                dry_run,
            ),
            ProposalOp::Reject { id, confirm } => {
                execute(&mut s, "reject", json!({"id":id,"confirm":confirm}), false)
            }
        },
        Command::Research {
            operation:
                ResearchOp::Ingest {
                    path,
                    dry_run,
                    propose,
                },
        } => {
            if !dry_run && !propose {
                return Err(Error::Invalid("Choose --dry-run or --propose".into()));
            }
            let text = read_bounded_text(&path, 1_000_000, "Research exceeds 1 MB")?;
            if path.extension().is_some_and(|ext| ext == "csv") {
                return execute(
                    &mut s,
                    "ingest",
                    json!({"text":text,"format":"csv","kind":"person","name":path.display().to_string()}),
                    dry_run,
                );
            }

            let r = json!({"kind":"source","name":path.file_name().unwrap_or_default().to_string_lossy(),"notes":text,"classification":"reported_claim","fields":{"source_document":path.display().to_string()}});
            execute(&mut s, "propose", json!({"record":r}), dry_run)
        }
        Command::Strategy { kind } => execute(
            &mut s,
            "list",
            json!({"kind":kind.trim_end_matches('s')}),
            false,
        ),
        Command::Review { period, workspace } => execute(
            &mut s,
            "review",
            json!({"period":period,"workspace":workspace}),
            false,
        ),
        Command::Export { format, out, kind } => {
            let mut options = std::fs::OpenOptions::new();
            options.write(true).create_new(true);
            #[cfg(unix)]
            {
                use std::os::unix::fs::OpenOptionsExt;
                options.mode(0o600);
            }
            let mut file = BufWriter::new(options.open(&out)?);
            let result = write_export(&s, &format, &kind, &mut file).and_then(|()| {
                file.flush()?;
                file.get_ref().sync_all()?;
                Ok(())
            });
            // Once a write fails, discard any buffered bytes without writing again.
            let (file, _) = file.into_parts();
            drop(file);
            if let Err(error) = result {
                std::fs::remove_file(&out)?;
                return Err(error);
            }
            Ok(json!({"path":out,"format":format}))
        }
        Command::Import { input, dry_run } => execute(&mut s, "import", read(&input)?, dry_run),
        Command::Backup {
            operation: BackupOp::Create,
        } => execute(&mut s, "backup", json!({}), false),
        Command::Backup { .. } => unreachable!(),
        Command::Api {
            operation:
                ApiOp::Token {
                    label,
                    role,
                    records,
                    fields,
                },
        } => {
            let role: Role = serde_json::from_value(json!(role))?;
            let token = api::issue_token(
                &s,
                Principal {
                    role,
                    records,
                    fields,
                },
                &label,
            )?;
            Ok(
                json!({"token":token,"label":label,"rotation":"Previous token with this label revoked"}),
            )
        }
        Command::Api {
            operation: ApiOp::Serve { port },
        } => {
            let server = api::Server::start(profile, port)?;
            eprintln!("Digidex API listening on 127.0.0.1:{}", server.port);
            loop {
                std::thread::sleep(std::time::Duration::from_secs(60));
            }
        }
        Command::Command { input, dry_run } => {
            let mut req: Request = serde_json::from_value(read(&input)?)?;
            req.dry_run |= dry_run;
            s.execute(req, &Principal::admin())
        }
    }
}
fn main() {
    let c = Cli::parse();
    match run(c) {
        Ok(value) => println!(
            "{}",
            serde_json::to_string_pretty(&json!({"ok":true,"data":value})).unwrap()
        ),
        Err(e) => {
            eprintln!(
                "{}",
                json!({"ok":false,"error":{"code":e.code(),"message":e.to_string()}})
            );
            std::process::exit(1);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn csv_protects_formula_prefixes_and_preserves_quoted_text() {
        for text in [
            "= heading",
            "+ label",
            "- note",
            "@handle",
            "  ＠handle",
            "\nheading",
        ] {
            assert_eq!(csv_cell(text), format!("\"'{text}\""));
        }
        assert_eq!(csv_cell("a, \"label\""), "\"a, \"\"label\"\"\"");
    }

    #[test]
    fn text_input_checks_byte_limit_and_file_type() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("input.txt");
        std::fs::write(&path, "é").unwrap();
        assert_eq!(read_bounded_text(&path, 2, "too large").unwrap(), "é");
        assert!(matches!(
            read_bounded_text(&path, 1, "too large"),
            Err(Error::Invalid(message)) if message == "too large"
        ));
        assert!(read_bounded_text(dir.path(), 2, "too large").is_err());
    }
}
