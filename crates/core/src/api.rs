use crate::*;
use rusqlite::params;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    io::Read,
    path::PathBuf,
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc,
    },
    time::Duration,
};
use subtle::ConstantTimeEq;

pub fn issue_token(store: &Store, principal: Principal, label: &str) -> Result<String> {
    if label.is_empty() || label.len() > 100 {
        return Err(Error::Invalid(
            "Token label required (max 100 chars)".into(),
        ));
    }
    let token = format!(
        "{}{}",
        uuid::Uuid::new_v4().simple(),
        uuid::Uuid::new_v4().simple()
    );
    let hash = format!("{:x}", Sha256::digest(token.as_bytes()));
    store.conn.execute(
        "INSERT INTO settings VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
        params![
            format!("token:{label}"),
            json!({"hash":hash,"principal":principal}).to_string()
        ],
    )?;
    #[cfg(target_os = "macos")]
    if label == "desktop" {
        security_framework::passwords::set_generic_password(
            "com.digidex.api",
            &store.profile.display().to_string(),
            token.as_bytes(),
        )
        .map_err(|_| Error::Invalid("Keychain could not store token".into()))?;
    }
    Ok(token)
}
pub fn authenticate(store: &Store, token: &str) -> Result<Principal> {
    if token.len() != 64 {
        return Err(Error::Forbidden);
    }
    let hash = format!("{:x}", Sha256::digest(token.as_bytes()));
    let mut s = store
        .conn
        .prepare("SELECT value FROM settings WHERE key LIKE 'token:%'")?;
    for row in s.query_map([], |r| r.get::<_, String>(0))? {
        let v: Value = serde_json::from_str(&row?)?;
        let expected = v["hash"].as_str().unwrap_or("");
        if bool::from(hash.as_bytes().ct_eq(expected.as_bytes())) {
            return Ok(serde_json::from_value(v["principal"].clone())?);
        }
    }
    Err(Error::Forbidden)
}
pub struct Server {
    stop: Arc<AtomicBool>,
    thread: Option<std::thread::JoinHandle<()>>,
    pub port: u16,
}
impl Drop for Server {
    fn drop(&mut self) {
        self.stop.store(true, Ordering::Release);
        if let Some(t) = self.thread.take() {
            let _ = t.join();
        }
    }
}
impl Server {
    pub fn start(profile: PathBuf, port: u16) -> Result<Self> {
        let listener = std::net::TcpListener::bind(("127.0.0.1", port))
            .map_err(|_| Error::Invalid("API port unavailable".into()))?;
        listener.set_nonblocking(true)?;
        let port = listener.local_addr()?.port();
        let stop = Arc::new(AtomicBool::new(false));
        let stopped = stop.clone();
        // Open before returning so callers receive initialization failures.
        let mut store = Store::open(profile)?;
        let thread = std::thread::spawn(move || {
            while !stopped.load(Ordering::Acquire) {
                match listener.accept() {
                    Ok((mut stream, _)) => {
                        if stream.set_nonblocking(false).is_err()
                            || stream
                                .set_read_timeout(Some(Duration::from_secs(2)))
                                .is_err()
                            || stream
                                .set_write_timeout(Some(Duration::from_secs(2)))
                                .is_err()
                        {
                            continue;
                        }
                        let result = handle(&mut stream, &mut store);
                        let (code, value) = match result {
                            Ok(v) => (200, json!({"ok":true,"data":v})),
                            Err(e) => {
                                let code = match e {
                                    Error::Forbidden => 403,
                                    Error::NotFound => 404,
                                    Error::Conflict => 409,
                                    Error::Invalid(_) | Error::Json(_) => 400,
                                    Error::Busy => 503,
                                    _ => 500,
                                };
                                (
                                    code,
                                    json!({"ok":false,"error":{"code":e.code(),"message":if code==500{"Internal operation failed".into()}else{e.to_string()}}}),
                                )
                            }
                        };
                        use std::io::Write;
                        let body = value.to_string();
                        let response=format!("HTTP/1.1 {code} Result\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\nCache-Control: no-store\r\n\r\n{body}",body.len());
                        if stream.write_all(response.as_bytes()).is_ok() {
                            finish_response(&mut stream);
                        }
                    }
                    Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                        std::thread::sleep(Duration::from_millis(20))
                    }
                    Err(_) => break,
                }
            }
        });
        Ok(Self {
            stop,
            thread: Some(thread),
            port,
        })
    }
}
fn handle(stream: &mut std::net::TcpStream, store: &mut Store) -> Result<Value> {
    use std::io::BufReader;
    let deadline = std::time::Instant::now() + Duration::from_secs(3);
    let mut reader = BufReader::new(stream);
    let mut head = Vec::new();
    loop {
        if head.len() >= 16384 || std::time::Instant::now() > deadline {
            return Err(Error::Invalid("Header limit exceeded".into()));
        }
        let mut byte = [0];
        reader.read_exact(&mut byte)?;
        head.push(byte[0]);
        if head.ends_with(b"\r\n\r\n") {
            break;
        }
    }
    let text = std::str::from_utf8(&head).map_err(|_| Error::Invalid("Invalid headers".into()))?;
    let mut lines = text.split("\r\n");
    if lines.next() != Some("POST /v1/command HTTP/1.1") {
        return Err(Error::NotFound);
    }
    let mut headers = std::collections::BTreeMap::new();
    for line in lines.filter(|s| !s.is_empty()) {
        let (k, v) = line
            .split_once(':')
            .ok_or_else(|| Error::Invalid("Invalid header".into()))?;
        let key = k.to_ascii_lowercase();
        if headers.insert(key, v.trim()).is_some() {
            return Err(Error::Invalid("Duplicate headers rejected".into()));
        }
    }
    if headers.contains_key("origin") || headers.contains_key("transfer-encoding") {
        return Err(Error::Forbidden);
    }
    let token = headers
        .get("authorization")
        .and_then(|v| v.strip_prefix("Bearer "))
        .ok_or(Error::Forbidden)?;
    let principal = authenticate(store, token)?;
    let length = headers
        .get("content-length")
        .and_then(|s| s.parse::<usize>().ok())
        .ok_or_else(|| Error::Invalid("Content-Length required".into()))?;
    if length > 1_048_576 {
        return Err(Error::Invalid("Request exceeds 1 MiB".into()));
    }
    let mut body = vec![0; length];
    let mut pos = 0;
    while pos < length {
        if std::time::Instant::now() > deadline {
            return Err(Error::Invalid("Request deadline exceeded".into()));
        }
        let n = reader.read(&mut body[pos..])?;
        if n == 0 {
            return Err(Error::Invalid("Truncated request".into()));
        }
        pos += n;
    }
    let request: Request = serde_json::from_slice(&body)?;
    store.execute(request, &principal)
}

// Send FIN before discarding unread input. Closing a socket with pending request
// bytes can send RST and erase the structured error at the client. Drain only
// after the response is visible, with fixed memory, byte and time bounds.
fn finish_response(stream: &mut std::net::TcpStream) {
    if stream.shutdown(std::net::Shutdown::Write).is_err() {
        return;
    }
    let deadline = std::time::Instant::now() + Duration::from_millis(250);
    let mut remaining = 1_048_576;
    let mut buffer = [0u8; 8192];
    while remaining > 0 {
        let Some(timeout) = deadline.checked_duration_since(std::time::Instant::now()) else {
            break;
        };
        if timeout.is_zero() || stream.set_read_timeout(Some(timeout)).is_err() {
            break;
        }
        let length = buffer.len().min(remaining);
        match stream.read(&mut buffer[..length]) {
            Ok(0) | Err(_) => break,
            Ok(n) => remaining -= n,
        }
    }
}
