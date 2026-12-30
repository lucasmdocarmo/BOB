//! A zip or a folder that the learner chose, as a list of paths. It comes from the internet: what it says about itself
//! may be wrong, and nothing of it is written to the disk.

use std::cell::Cell;
use std::fs::{self, File};
use std::io::{self, BufReader, Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::rc::Rc;

use zip::ZipArchive;

use crate::{Error, Result};

const KB: u64 = 1024;
const MB: u64 = 1024 * KB;
/// The largest zip, in bytes.
const ZIP_LIMIT: u64 = 1024 * MB;
/// The most files and folders in a zip or a folder.
const ENTRIES_LIMIT: usize = 20_000;
/// The most that is read of a file: one byte more than an icon may have, so that the filter sees that it is too large.
const FILE_LIMIT: u64 = 512 * KB + 1;
/// The most that is read of a zip to list its files. 20,000 of them, with long names, need less than half of it.
const LIST_LIMIT: u64 = 16 * MB;
/// The most that is read of a zip for all the files that are asked for, ten times what the largest pack needs. A small
/// zip can let thousands of names stand for the same data, and packed data can go on and give nothing.
const PACKED_LIMIT: u64 = 64 * MB;

const TOO_MANY: &str = "This holds more than 20,000 files. Choose the pack itself.";
const TOO_LARGE: &str = "This file is larger than 1 GB, which no icon pack is.";
const NO_ZIP: &str = "BOB cannot read this file as a zip. Download it again.";

/// The files of what was chosen. A path has `/` between its parts. In a folder it begins with the folder's own name,
/// so that a folder from inside a pack is known too.
pub(crate) struct Source {
    paths: Vec<String>,
    files: Files,
}

/// Where the files are, in the order of their paths.
enum Files {
    Folder(Vec<PathBuf>),
    Zip { archive: ZipArchive<Metered>, entries: Vec<usize> },
}

impl Source {
    /// Lists the files, and reads none of them.
    pub(crate) fn open(chosen: &Path) -> Result<Self> {
        let about = fs::metadata(chosen).map_err(unreadable)?;
        if about.is_dir() {
            let (paths, files) = sorted(walk(chosen)?);
            return Ok(Self { paths, files: Files::Folder(files) });
        }
        if !about.is_file() {
            return Err(Error::Invalid(NO_ZIP.into()));
        }
        if about.len() > ZIP_LIMIT {
            return Err(Error::Invalid(TOO_LARGE.into()));
        }

        let left = Rc::new(Cell::new(LIST_LIMIT));
        let file = Metered { file: BufReader::new(File::open(chosen).map_err(unreadable)?), left: Rc::clone(&left) };
        let archive =
            ZipArchive::new(file).map_err(|_| Error::Invalid(if left.get() == 0 { TOO_MANY } else { NO_ZIP }.into()))?;
        if archive.len() > ENTRIES_LIMIT {
            return Err(Error::Invalid(TOO_MANY.into()));
        }

        let mut files = Vec::new();
        for at in 0..archive.len() {
            let Ok(entry) = archive.by_index_data(at) else { continue };
            if entry.is_file()
                && let Ok(path) = entry.name()
            {
                files.push((path.into_owned(), at));
            }
        }
        let (paths, entries) = sorted(files);
        left.set(PACKED_LIMIT);
        Ok(Self { paths, files: Files::Zip { archive, entries } })
    }

    /// The paths of the files, sorted. Folders and links are not among them.
    pub(crate) fn paths(&self) -> &[String] {
        &self.paths
    }

    /// What the file at this place in `paths` holds, but at most 512 KB and one byte. Nothing when it cannot be read.
    pub(crate) fn read(&mut self, at: usize) -> Option<Vec<u8>> {
        let mut content = Vec::new();
        match &mut self.files {
            Files::Folder(files) => {
                File::open(files.get(at)?).ok()?.take(FILE_LIMIT).read_to_end(&mut content).ok()?;
            }
            Files::Zip { archive, entries } => {
                archive.by_index(*entries.get(at)?).ok()?.take(FILE_LIMIT).read_to_end(&mut content).ok()?;
            }
        }
        Some(content)
    }
}

/// The files below a folder, each with its path from there. It stops at the first entry over the limit, because the
/// folder may be the one with everything the learner ever downloaded.
fn walk(chosen: &Path) -> Result<Vec<(String, PathBuf)>> {
    let mut files = Vec::new();
    let mut entries = 0;
    let own_name = chosen.file_name().unwrap_or_default().to_string_lossy().into_owned();
    let mut folders = vec![(own_name, chosen.to_owned())];
    while let Some((path, folder)) = folders.pop() {
        let listed = match fs::read_dir(&folder) {
            Ok(listed) => listed,
            Err(cause) if folder == chosen => return Err(unreadable(cause)),
            // A folder that is closed to BOB is hardly the pack.
            Err(_) => continue,
        };
        for entry in listed {
            entries += 1;
            if entries > ENTRIES_LIMIT {
                return Err(Error::Invalid(TOO_MANY.into()));
            }
            let Ok(entry) = entry else { continue };
            // The kind of a link is "link", whatever it leads to.
            let Ok(kind) = entry.file_type() else { continue };
            let path = format!("{path}/{}", entry.file_name().to_string_lossy());
            if kind.is_dir() {
                folders.push((path, entry.path()));
            } else if kind.is_file() {
                files.push((path, entry.path()));
            }
        }
    }
    Ok(files)
}

fn sorted<T: Ord>(mut files: Vec<(String, T)>) -> (Vec<String>, Vec<T>) {
    files.sort();
    files.into_iter().unzip()
}

fn unreadable(cause: io::Error) -> Error {
    Error::Invalid(format!("BOB could not read what was chosen: {cause}"))
}

/// A file that gives an error once more was read of it than is left.
struct Metered {
    file: BufReader<File>,
    left: Rc<Cell<u64>>,
}

impl Read for Metered {
    fn read(&mut self, buffer: &mut [u8]) -> io::Result<usize> {
        let count = self.file.read(buffer)?;
        let left = u64::try_from(count).ok().and_then(|count| self.left.get().checked_sub(count));
        self.left.set(left.unwrap_or(0));
        if left.is_some() { Ok(count) } else { Err(io::Error::other("more was read than is allowed")) }
    }
}

impl Seek for Metered {
    fn seek(&mut self, to: SeekFrom) -> io::Result<u64> {
        self.file.seek(to)
    }
}

#[cfg(test)]
mod tests {
    use std::fs;
    use std::io::{Cursor, Write};
    use std::path::PathBuf;

    use tempfile::TempDir;
    use zip::write::SimpleFileOptions;
    use zip::{CompressionMethod, ZipWriter};

    use super::super::packed::{Files, unpacked, zipped};
    use super::*;

    const LIMIT: usize = 512 * 1024;

    fn saved(bytes: &[u8]) -> (TempDir, PathBuf) {
        let folder = tempfile::tempdir().unwrap();
        let file = folder.path().join("pack.zip");
        fs::write(&file, bytes).unwrap();
        (folder, file)
    }

    #[test]
    fn a_zip_and_a_folder_list_their_files_in_the_same_order() {
        let files: Files = ["b/z.svg", "b/a/c.svg", "a b/x.svg", "a.svg", "a/y.svg"]
            .map(|path| (path.to_owned(), path.as_bytes().to_vec()))
            .into();
        let (folder, zip) = saved(&zipped(&files, CompressionMethod::Deflated));
        let pack = folder.path().join("My pack");
        unpacked(&files, &pack);
        fs::create_dir(pack.join("empty")).unwrap();

        let expected = ["a b/x.svg", "a.svg", "a/y.svg", "b/a/c.svg", "b/z.svg"];
        let mut zip = Source::open(&zip).unwrap();
        assert_eq!(zip.paths(), expected);
        let mut folder = Source::open(&pack).unwrap();
        // A folder begins with its own name.
        assert_eq!(folder.paths(), expected.map(|path| format!("My pack/{path}")));
        for (at, path) in expected.iter().enumerate() {
            assert_eq!(zip.read(at).as_deref(), Some(path.as_bytes()));
            assert_eq!(folder.read(at).as_deref(), Some(path.as_bytes()));
        }
        assert_eq!((zip.read(5), folder.read(5)), (None, None));
    }

    #[test]
    fn folders_and_links_in_a_zip_are_no_files() {
        let mut zip = ZipWriter::new(Cursor::new(Vec::new()));
        let options = SimpleFileOptions::default();
        zip.add_directory("Icons/", options).unwrap();
        zip.add_symlink("Icons/link.svg", "/etc/hosts", options).unwrap();
        zip.start_file("Icons/a.svg", options).unwrap();
        zip.write_all(b"a").unwrap();
        let (_folder, file) = saved(&zip.finish().unwrap().into_inner());
        assert_eq!(Source::open(&file).unwrap().paths(), ["Icons/a.svg"]);
    }

    #[test]
    fn no_more_than_the_limit_and_one_byte_is_read() {
        let files: Files = [LIMIT, LIMIT + 1, LIMIT + 2, 5 * LIMIT].map(|size| (format!("{size:09}"), vec![b'x'; size])).into();
        let folder = tempfile::tempdir().unwrap();
        unpacked(&files, folder.path());
        let (_one, packed) = saved(&zipped(&files, CompressionMethod::Deflated));
        let (_other, stored) = saved(&zipped(&files, CompressionMethod::Stored));
        for chosen in [folder.path(), &packed, &stored] {
            let mut source = Source::open(chosen).unwrap();
            let sizes = [0, 1, 2, 3].map(|at| source.read(at).unwrap().len());
            assert_eq!(sizes, [LIMIT, LIMIT + 1, LIMIT + 1, LIMIT + 1]);
        }
    }

    /// A zip with one file `a.svg`, written by hand, because no program writes one like this.
    fn by_hand(method: u16, crc: u32, size: u32, data: &[u8]) -> Vec<u8> {
        let packed = u32::try_from(data.len()).unwrap();
        // Version, flags, method, time, date, checksum, both sizes, and the lengths of the name and of what follows it.
        let mut about = vec![20, 0, 0, 0];
        about.extend(method.to_le_bytes());
        about.extend([0, 0, 0x21, 0]);
        about.extend([crc, packed, size].map(u32::to_le_bytes).concat());
        about.extend([5, 0, 0, 0]);

        let mut zip = [b"PK\x03\x04", &about[..], b"a.svg", data].concat();
        let start = u32::try_from(zip.len()).unwrap();
        zip.extend([b"PK\x01\x02\x14\0", &about[..], &[0; 14], b"a.svg"].concat());
        let end = u32::try_from(zip.len()).unwrap();
        zip.extend(b"PK\x05\x06\0\0\0\0\x01\0\x01\0");
        zip.extend([end - start, start].map(u32::to_le_bytes).concat());
        zip.extend([0, 0]);
        zip
    }

    fn crc(bytes: &[u8]) -> u32 {
        !bytes.iter().fold(!0, |crc, &byte| (0..8).fold(crc ^ u32::from(byte), |crc, _| (crc >> 1) ^ (0xEDB8_8320 * (crc & 1))))
    }

    #[test]
    fn a_zip_is_read_only_so_far() {
        // Thousands of names can stand for the same data, and packed data can go on and give nothing.
        let half = vec![b'x'; LIMIT];
        let (_folder, file) = saved(&by_hand(0, crc(&half), u32::try_from(LIMIT).unwrap(), &half));
        let mut source = Source::open(&file).unwrap();
        // 60 MB can be read, and 70 MB cannot.
        assert!((0..120).all(|_| source.read(0).is_some_and(|content| content == half)));
        assert!((120..140).any(|_| source.read(0).is_none()));
        assert_eq!(source.read(0), None);
    }

    #[test]
    fn the_size_that_a_zip_claims_is_not_believed() {
        let read = |size| {
            let (_folder, file) = saved(&by_hand(0, crc(b"abc"), size, b"abc"));
            Source::open(&file).unwrap().read(0)
        };
        assert_eq!(read(3).as_deref(), Some(&b"abc"[..]));
        // Nothing is set aside for the four gigabytes.
        let content = read(u32::MAX - 1).unwrap();
        assert_eq!((&content[..], content.capacity() < 1024), (&b"abc"[..], true));
        assert_eq!(read(2), None);
    }

    #[test]
    fn a_zip_with_an_endless_list_of_files_is_stopped() {
        // Few files, but 30 MB of names.
        let files: Files = (0..500).map(|n| (format!("{n:060000}"), Vec::new())).collect();
        let (_folder, file) = saved(&zipped(&files, CompressionMethod::Stored));
        assert_eq!(Source::open(&file).err().unwrap().to_string(), TOO_MANY);
    }
}
