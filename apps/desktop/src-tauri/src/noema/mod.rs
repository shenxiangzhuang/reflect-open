//! Noema Agent session persistence outside the Markdown graph.

use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};

use crate::error::{AppError, AppResult};

const MAX_LINE_BYTES: usize = 4 * 1024 * 1024;

fn sessions_dir() -> AppResult<PathBuf> {
    let base = dirs::config_dir().ok_or_else(|| AppError::io("no OS config dir"))?;
    Ok(base.join("noema").join("sessions"))
}

fn session_path(dir: &Path, session_id: &str) -> AppResult<PathBuf> {
    if session_id.is_empty()
        || !session_id
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || byte == b'-' || byte == b'_')
    {
        return Err(AppError::parse("invalid Noema session id"));
    }
    Ok(dir.join(format!("{session_id}.jsonl")))
}

fn validate_line(line: &str) -> AppResult<()> {
    if line.len() > MAX_LINE_BYTES {
        return Err(AppError::parse("Noema session entry is too large"));
    }
    let value: serde_json::Value =
        serde_json::from_str(line).map_err(|error| AppError::parse(error.to_string()))?;
    if !value.is_object() {
        return Err(AppError::parse("Noema session entry must be a JSON object"));
    }
    Ok(())
}

fn list_from(dir: &Path) -> AppResult<Vec<String>> {
    let entries = match fs::read_dir(dir) {
        Ok(entries) => entries,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(Vec::new()),
        Err(error) => return Err(error.into()),
    };
    let mut paths = entries
        .filter_map(Result::ok)
        .map(|entry| entry.path())
        .filter(|path| {
            path.extension()
                .is_some_and(|extension| extension == "jsonl")
        })
        .collect::<Vec<_>>();
    paths.sort();
    paths
        .into_iter()
        .map(|path| fs::read_to_string(path).map_err(Into::into))
        .collect()
}

fn create_in(dir: &Path, session_id: &str, header: &str) -> AppResult<()> {
    validate_line(header)?;
    fs::create_dir_all(dir)?;
    let path = session_path(dir, session_id)?;
    let mut file = OpenOptions::new().write(true).create_new(true).open(path)?;
    writeln!(file, "{header}")?;
    file.flush()?;
    Ok(())
}

fn append_in(dir: &Path, session_id: &str, entry: &str) -> AppResult<()> {
    validate_line(entry)?;
    let path = session_path(dir, session_id)?;
    let mut file = OpenOptions::new().append(true).open(path)?;
    writeln!(file, "{entry}")?;
    file.flush()?;
    Ok(())
}

#[tauri::command]
pub fn noema_session_list() -> AppResult<Vec<String>> {
    list_from(&sessions_dir()?)
}

#[tauri::command]
pub fn noema_session_create(session_id: String, header: String) -> AppResult<()> {
    create_in(&sessions_dir()?, &session_id, &header)
}

#[tauri::command]
pub fn noema_session_append(session_id: String, entry: String) -> AppResult<()> {
    append_in(&sessions_dir()?, &session_id, &entry)
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[test]
    fn session_jsonl_round_trips() {
        let dir = tempdir().unwrap();
        create_in(dir.path(), "session-1", r#"{"type":"noema.session"}"#).unwrap();
        append_in(dir.path(), "session-1", r#"{"type":"message"}"#).unwrap();

        assert_eq!(
            list_from(dir.path()).unwrap(),
            vec!["{\"type\":\"noema.session\"}\n{\"type\":\"message\"}\n"]
        );
    }

    #[test]
    fn rejects_traversal_and_non_json() {
        let dir = tempdir().unwrap();
        assert!(create_in(dir.path(), "../escape", "{}").is_err());
        assert!(create_in(dir.path(), "safe", "not-json").is_err());
    }
}
