use digidex_core::{api, default_profile, Principal, Request, Store};
use serde_json::{json, Value};
use std::sync::{Arc, Mutex, OnceLock};
static START: OnceLock<std::time::Instant> = OnceLock::new();
use tauri::Manager;
#[derive(Clone)]
struct State {
    store: Arc<Mutex<Store>>,
    export_dir: std::path::PathBuf,
    api: Arc<Mutex<Option<api::Server>>>,
    service_errors: Arc<Mutex<std::collections::BTreeMap<String, String>>>,
}
#[tauri::command]
async fn execute(request: Request, state: tauri::State<'_, State>) -> Result<Value, Value> {
    let state = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || execute_blocking(request, &state))
        .await
        .map_err(|_| json!({"code":"internal","message":"Domain worker unavailable"}))?
}
fn execute_blocking(request: Request, state: &State) -> Result<Value, Value> {
    let mut store = state
        .store
        .lock()
        .map_err(|_| json!({"code":"internal","message":"Store unavailable"}))?;
    if request.action == "runtime_status" {
        let server = state
            .api
            .lock()
            .map_err(|_| json!({"code":"internal","message":"API state unavailable"}))?;
        let errors = state
            .service_errors
            .lock()
            .map_err(|_| json!({"code":"internal","message":"Service state unavailable"}))?;
        return Ok(
            json!({"api_port":server.as_ref().map(|s|s.port), "warnings":errors.values().collect::<Vec<_>>()}),
        );
    }
    if request.action == "save_export" {
        let name = request.args["name"].as_str().unwrap_or("");
        let text = request.args["text"]
            .as_str()
            .ok_or_else(|| json!({"code":"invalid","message":"Export text required"}))?;
        if name.is_empty()
            || name.len() > 100
            || !name
                .bytes()
                .all(|c| c.is_ascii_alphanumeric() || b"-_.".contains(&c))
            || ![".json", ".csv", ".md", ".txt"]
                .iter()
                .any(|ext| name.ends_with(ext))
            || text.len() > 512 * 1024 * 1024
        {
            return Err(json!({"code":"invalid","message":"Invalid export filename or size"}));
        }
        if request.dry_run {
            return Ok(json!({"dry_run":true}));
        }
        use std::io::Write;
        use std::os::unix::fs::OpenOptionsExt;
        std::fs::create_dir_all(&state.export_dir)
            .map_err(|_| json!({"code":"io","message":"Unable to create export directory"}))?;
        let stamp = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_nanos();
        let path = state.export_dir.join(format!("{stamp}-{name}"));
        let mut file = std::fs::OpenOptions::new()
            .create_new(true)
            .write(true)
            .mode(0o600)
            .open(&path)
            .map_err(|_| json!({"code":"io","message":"Unable to create export file"}))?;
        if file
            .write_all(text.as_bytes())
            .and_then(|_| file.sync_all())
            .is_err()
        {
            let _ = std::fs::remove_file(&path);
            return Err(json!({"code":"io","message":"Export failed; incomplete file removed"}));
        }
        return Ok(json!({"path":path}));
    }
    if request.action == "graph_benchmark" {
        let path = std::env::var_os("DIGIDEX_GRAPH_RECEIPT");
        if request.args.get("intervals_ms").is_some() {
            if let Some(path) = path.as_ref() {
                use std::io::Write;
                if let Ok(mut file) = std::fs::OpenOptions::new()
                    .create_new(true)
                    .write(true)
                    .open(path)
                {
                    let _ = write!(file, "{}", request.args);
                }
            }
        }
        return Ok(json!({"enabled":path.is_some()}));
    }
    if request.action == "frontend_ready" {
        if let Some(path) = std::env::var_os("DIGIDEX_STARTUP_RECEIPT") {
            use std::io::Write;
            if let Ok(mut file) = std::fs::OpenOptions::new()
                .create_new(true)
                .write(true)
                .open(path)
            {
                let _ = write!(
                    file,
                    "{}",
                    json!({"main_to_frontend_ms":START.get().map(|t|t.elapsed().as_secs_f64()*1000.)})
                );
            }
        }
        return Ok(json!({"ready":true}));
    }
    let result = if request.action == "token_rotate" {
        if request.dry_run {
            Ok(json!({"valid":true,"dry_run":true}))
        } else {
            api::issue_token(&store, Principal::admin(), "desktop").map(|t| json!({"token":t}))
        }
    } else {
        store.execute(request.clone(), &Principal::admin())
    };
    if result.is_ok()
        && request.action == "settings_set"
        && request.args["key"] == "api_enabled"
        && !request.dry_run
    {
        let mut server = state.api.lock().unwrap();
        if request.args["value"] == true && server.is_none() {
            match api::Server::start(
                store.profile.clone(),
                api_port(&mut store)
                    .map_err(|e| json!({"code":e.code(),"message":e.to_string()}))?,
            ) {
                Ok(s) => {
                    *server = Some(s);
                    state.service_errors.lock().unwrap().remove("api");
                }
                Err(e) => {
                    state
                        .service_errors
                        .lock()
                        .unwrap()
                        .insert("api".into(), format!("Local API unavailable: {e}"));
                    let _ = store.execute(
                        Request {
                            action: "settings_set".into(),
                            args: json!({"key":"api_enabled","value":false}),
                            dry_run: false,
                        },
                        &Principal::admin(),
                    );
                    return Err(json!({"code":e.code(),"message":e.to_string()}));
                }
            }
        } else if request.args["value"] == false {
            *server = None;
            state.service_errors.lock().unwrap().remove("api");
        }
    }
    result.map_err(|e| json!({"code":e.code(),"message":e.to_string()}))
}
fn setting(store: &mut Store, key: &str) -> digidex_core::Result<Value> {
    store.execute(
        Request {
            action: "settings_get".into(),
            args: json!({"key":key}),
            dry_run: false,
        },
        &Principal::admin(),
    )
}
// Port changes take effect on the next enable or app launch.
fn api_port(store: &mut Store) -> digidex_core::Result<u16> {
    let value = setting(store, "api_port")?;
    if value.is_null() {
        return Ok(47831);
    }
    value
        .as_u64()
        .filter(|p| (1..=65535).contains(p))
        .map(|p| p as u16)
        .ok_or_else(|| digidex_core::Error::Invalid("API port requires 1–65535".into()))
}
// Optional services must not prevent access to the authoritative local database.
fn startup_services(
    store: &mut Store,
) -> (
    Option<api::Server>,
    std::collections::BTreeMap<String, String>,
) {
    let mut errors = std::collections::BTreeMap::new();
    if let Err(error) = store.scheduled_backup() {
        errors.insert("backup".into(), format!("Automatic backup failed: {error}"));
    }
    let result = (|| -> digidex_core::Result<Option<api::Server>> {
        if setting(store, "api_enabled")? == true {
            Ok(Some(api::Server::start(
                store.profile.clone(),
                api_port(store)?,
            )?))
        } else {
            Ok(None)
        }
    })();
    let server = match result {
        Ok(server) => server,
        Err(error) => {
            errors.insert("api".into(), format!("Local API unavailable: {error}"));
            None
        }
    };
    (server, errors)
}
fn main() {
    let _ = START.set(std::time::Instant::now());
    tauri::Builder::default()
        .plugin(
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(
                    tauri_plugin_window_state::StateFlags::all()
                        & !tauri_plugin_window_state::StateFlags::DECORATIONS,
                )
                .build(),
        )
        .setup(|app| {
            let mut store = Store::open(default_profile())?;
            let (server, service_errors) = startup_services(&mut store);
            if setting(&mut store, "tray_enabled")? == true {
                let menu = tauri::menu::Menu::with_items(
                    app,
                    &[
                        &tauri::menu::MenuItem::with_id(
                            app,
                            "show",
                            "Open Digidex",
                            true,
                            None::<&str>,
                        )?,
                        &tauri::menu::PredefinedMenuItem::quit(app, Some("Quit Digidex"))?,
                    ],
                )?;
                tauri::tray::TrayIconBuilder::new()
                    .title("DX")
                    .menu(&menu)
                    .on_menu_event(|app, event| {
                        if event.id.as_ref() == "show" {
                            if let Some(window) = app.get_webview_window("main") {
                                let _ = window.show();
                                let _ = window.set_focus();
                            }
                        }
                    })
                    .build(app)?;
            }
            let handle = app.handle().clone();
            std::thread::spawn(move || loop {
                std::thread::sleep(std::time::Duration::from_secs(60));
                if let Some(state) = handle.try_state::<State>() {
                    if let Ok(mut store) = state.store.lock() {
                        let result = store.scheduled_backup();
                        if let Ok(mut errors) = state.service_errors.lock() {
                            match result {
                                Ok(_) => {
                                    errors.remove("backup");
                                }
                                Err(error) => {
                                    errors.insert(
                                        "backup".into(),
                                        format!("Automatic backup failed: {error}"),
                                    );
                                }
                            }
                        }
                    }
                } else {
                    break;
                }
            });
            app.manage(State {
                export_dir: app.path().download_dir()?.join("Digidex"),
                store: Arc::new(Mutex::new(store)),
                api: Arc::new(Mutex::new(server)),
                service_errors: Arc::new(Mutex::new(service_errors)),
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![execute])
        .run(tauri::generate_context!())
        .expect("Unable to launch Digidex");
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn optional_service_failures_preserve_database_access_and_report_warnings() {
        let root =
            std::env::temp_dir().join(format!("digidex-service-test-{}", std::process::id()));
        let mut store = Store::open(&root).unwrap();
        let occupied = std::net::TcpListener::bind(("127.0.0.1", 0)).unwrap();
        for (key, value) in [
            ("api_port", json!(occupied.local_addr().unwrap().port())),
            ("api_enabled", json!(true)),
        ] {
            store
                .execute(
                    Request {
                        action: "settings_set".into(),
                        args: json!({"key":key,"value":value}),
                        dry_run: false,
                    },
                    &Principal::admin(),
                )
                .unwrap();
        }
        std::fs::write(root.join("backups"), "blocked directory fixture").unwrap();
        let (server, errors) = startup_services(&mut store);
        assert!(server.is_none());
        assert_eq!(errors.len(), 2);
        assert!(errors["api"].contains("API port unavailable"));
        assert!(errors["backup"].starts_with("Automatic backup failed:"));
        store
            .execute(
                Request {
                    action: "mutate".into(),
                    args: json!({"record":{"kind":"person","name":"Still available"}}),
                    dry_run: false,
                },
                &Principal::admin(),
            )
            .unwrap();
        drop(occupied);
        std::fs::remove_file(root.join("backups")).unwrap();
        let (server, errors) = startup_services(&mut store);
        assert!(server.is_some());
        assert!(errors.is_empty());
        drop(server);
        drop(store);
        std::fs::remove_dir_all(root).unwrap();
    }
    #[test]
    fn token_rotation_preview_is_inert_and_configured_port_is_used() {
        let root =
            std::env::temp_dir().join(format!("digidex-preview-test-{}", std::process::id()));
        let state = State {
            store: Arc::new(Mutex::new(Store::open(&root).unwrap())),
            api: Arc::new(Mutex::new(None)),
            service_errors: Arc::new(Mutex::new(Default::default())),
            export_dir: root.join("exports"),
        };
        let result = execute_blocking(
            Request {
                action: "token_rotate".into(),
                args: json!({}),
                dry_run: true,
            },
            &state,
        )
        .unwrap();
        assert_eq!(result, json!({"valid":true,"dry_run":true}));
        assert!(!state.export_dir.exists());
        let mut store = state.store.lock().unwrap();
        assert_eq!(api_port(&mut store).unwrap(), 47831);
        store
            .execute(
                Request {
                    action: "settings_set".into(),
                    args: json!({"key":"api_port","value":49123}),
                    dry_run: false,
                },
                &Principal::admin(),
            )
            .unwrap();
        assert_eq!(api_port(&mut store).unwrap(), 49123);
        drop(store);
        drop(state);
        std::fs::remove_dir_all(root).unwrap();
    }
    #[test]
    fn native_exports_are_confined_and_never_overwrite() {
        let root = std::env::temp_dir().join(format!(
            "digidex-export-test-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        let state = State {
            store: Arc::new(Mutex::new(Store::open(root.join("profile")).unwrap())),
            api: Arc::new(Mutex::new(None)),
            service_errors: Arc::new(Mutex::new(Default::default())),
            export_dir: root.join("exports"),
        };
        let export = |name: &str, dry_run: bool| {
            execute_blocking(
                Request {
                    action: "save_export".into(),
                    args: json!({"name":name,"text":"{\"fixture\":true}"}),
                    dry_run,
                },
                &state,
            )
        };
        assert!(export("../escape.json", false).is_err());
        assert!(export("execute.sh", false).is_err());
        assert!(export("fixture.json", true).is_ok());
        assert!(!state.export_dir.exists());
        let first = export("fixture.json", false).unwrap();
        let second = export("fixture.json", false).unwrap();
        assert_ne!(first["path"], second["path"]);
        let path = std::path::Path::new(first["path"].as_str().unwrap());
        assert_eq!(path.parent().unwrap(), state.export_dir);
        assert_eq!(std::fs::read_to_string(path).unwrap(), "{\"fixture\":true}");
        drop(state);
        std::fs::remove_dir_all(root).unwrap();
    }
}
