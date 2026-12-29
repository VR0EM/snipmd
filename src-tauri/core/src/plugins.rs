//! The plugins folder (SPEC §4), so far for themes only. This reads the files; the page checks what is in
//! them (`src/themes.ts`).
use crate::text;
use serde::Serialize;
use std::fs;
use std::io::{self, ErrorKind};
use std::path::Path;

/// A manifest or theme is a page of text at most; anything larger is a mistake.
const MAX_BYTES: u64 = 64 * 1024;

/// One folder in the plugins folder. A file that is missing, too large or not UTF-8 is None.
#[derive(Serialize, Debug, PartialEq)]
pub struct PluginFiles {
    pub folder: String,
    pub manifest: Option<String>,
    pub theme: Option<String>,
}

/// Every folder in `dir`, sorted by name; none when `dir` does not exist. Links to folders elsewhere are left out.
pub fn list(dir: &Path) -> io::Result<Vec<PluginFiles>> {
    let entries = match fs::read_dir(dir) {
        Err(e) if e.kind() == ErrorKind::NotFound => return Ok(Vec::new()),
        entries => entries?,
    };
    let mut found = Vec::new();
    for entry in entries {
        let entry = entry?;
        if entry.file_type()?.is_dir() {
            found.push(PluginFiles {
                folder: entry.file_name().to_string_lossy().into_owned(),
                manifest: small_text(&entry.path().join("manifest.json")),
                theme: small_text(&entry.path().join("theme.json")),
            });
        }
    }
    found.sort_by(|a, b| a.folder.cmp(&b.folder));
    Ok(found)
}

fn small_text(file: &Path) -> Option<String> {
    let meta = fs::symlink_metadata(file).ok()?;
    if !meta.is_file() || meta.len() > MAX_BYTES {
        return None;
    }
    text::decode(&fs::read(file).ok()?).ok().map(|(text, _)| text)
}
