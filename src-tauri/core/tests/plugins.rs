mod common;

use common::TempDir;
use snipmd_core::plugins::{list, PluginFiles};
use std::fs;

#[test]
fn no_plugins_folder_is_no_plugins() {
    let d = TempDir::new("plugins-none");
    assert!(list(&d.join("plugins")).unwrap().is_empty());
}

#[test]
fn every_folder_is_listed_by_name_with_its_files_and_loose_files_are_not() {
    let d = TempDir::new("plugins-list");
    fs::create_dir(d.join("paper")).unwrap();
    fs::write(d.join("paper/manifest.json"), "{ \"name\": \"Paper\" }").unwrap();
    fs::write(d.join("paper/theme.json"), "\u{feff}{}").unwrap(); // some editors put a byte order mark first
    fs::create_dir(d.join("My Theme")).unwrap();
    fs::write(d.join("readme.txt"), "x").unwrap();
    let files = |folder: &str, manifest: Option<&str>, theme: Option<&str>| PluginFiles {
        folder: folder.into(),
        manifest: manifest.map(Into::into),
        theme: theme.map(Into::into),
    };
    assert_eq!(
        list(&d).unwrap(),
        [files("My Theme", None, None), files("paper", Some("{ \"name\": \"Paper\" }"), Some("{}"))]
    );
}

#[test]
fn a_file_that_is_too_large_or_not_text_is_left_out() {
    let d = TempDir::new("plugins-bad");
    fs::create_dir(d.join("bad")).unwrap();
    fs::write(d.join("bad/manifest.json"), vec![b' '; 64 * 1024 + 1]).unwrap();
    fs::write(d.join("bad/theme.json"), [0xff, 0xfe, 0x00]).unwrap();
    let found = list(&d).unwrap();
    assert_eq!((&found[0].manifest, &found[0].theme), (&None, &None));
    fs::write(d.join("bad/manifest.json"), vec![b' '; 64 * 1024]).unwrap();
    assert!(list(&d).unwrap()[0].manifest.is_some());
}
