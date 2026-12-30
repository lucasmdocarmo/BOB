# Notes for step 1d: icon packs, checked on 2026-12-24

Adds to [icons and icon packs](../step-1/icons.md) (2026-12-22), which has the packs' folders, terms and the filter's rules. No pack was downloaded. Names and decisions here are proposals: the [plan](../../plans/2026-12-24-step-1d-icon-packs.md) decides.

## The vendors' pages today

| Pack | File | Changed since 2026-12-22 |
|---|---|---|
| [AWS](https://aws.amazon.com/architecture/icons/) | `Icon-package_07312026.<hash>.zip` | No. The next release is due at the end of January 2027 |
| [Azure](https://learn.microsoft.com/en-us/azure/architecture/icons/) | `Azure_Public_Service_Icons_V25.zip` | No. An "I agree to the above terms" line stands above the link |
| [Google Cloud](https://cloud.google.com/icons) | `core-products-icons.zip`, `google-cloud-legacy-icons.zip`, `category-icons.zip` | No |
| [CNCF](https://github.com/cncf/artwork) | GitHub's "Download ZIP" of the whole repo | No. The README names no zip |

- **Safari unpacks a zip after downloading it** ([Apple's guide](https://support.apple.com/guide/safari/download-items-from-the-web-sfri40598/mac)). Whoever uses it has a folder and no zip, so the importer must read both.

## File names, and what the plan's rules make of them

`crates/bob-core/tests/names/` holds the SVG paths of public mirrors, names only. Folders in front were made to look like those of the real packs.

| List | From | Icons by the rules | Distinct ids |
|---|---|---|---|
| `aws-2026-07.txt` | a mirror of the package of 2026-07-31 | 722 | 720 |
| `azure-v18.txt` | a mirror of V18 (none of V25 kept the file names) | 661 | 581 |
| `gcp-legacy.txt` | a mirror | 216 | 216 |
| `cncf.txt` | the repo's own list | 231 | 231 |

- 1,748 ids together (AWS Marketplace, which comes only as `_Dark` and `_Light`, is left out). None is there twice, none is one of BOB's own 163, the longest has 78 characters. The longest name has 65, which is over BOB's 60.
- **Every AWS and CNCF entry of the catalogue that names an icon finds it.** Not in the lists: `azure-web-pubsub`, `azure-documentdb` (both newer than V18) and `gcp-alloydb` (core pack only).
- **Google's core and legacy packs share ids** (`bigquery`, `cloud_run` and others). A table with the icon's id alone as its key would refuse the second pack.
- Three CNCF projects have no `icon/color` folder: lima, meshery, openfeature.
- Sizes from the mirrors: AWS services 1.1 MB, AWS resources 1.5 MB, Google legacy 0.3 MB, CNCF 5.8 MB, with three CNCF icons over 512 KB. A JSON list of 2,400 icons with 8.6 MB is parsed in 5 ms (Node).

## Crates

Tried in a copy of the workspace with `--offline`: `zip` 9.9.0 (`default-features = false`, `deflate`), `quick-xml` 0.42.0, `rfd` 0.18.0 (`default-features = false`). All are in this Mac's cargo cache, so nothing is downloaded. `Cargo.lock` gets ten more names: cfg_aliases, constant_time_eq, nix, objc2-uniform-type-identifiers, rfd, typed-path, zeroize, zeroize_derive, zip, zopfli.

- `rfd::FileDialog::pick_file_or_folder()` exists on macOS only and is what we need. `tauri-plugin-dialog` 2.9.0 has a picker for files and one for folders, and none for both. `rfd` goes to the main thread by itself (`src/backend/macos/utils.rs:20`).
- `zip` 9.9.0: `ZipFile::name()` gives a `Result<Cow<str>>`, not a `&str`.
- `quick-xml` 0.42.0: `BytesText` has no `decode()`. It derefs to `str`, and `xml_content(XmlVersion)` gives the text.
- **`<path/>` arrives as `Event::Empty`, not as `Start`.** A filter that looks at `Start` alone lets every attribute of such an element through.
- **A file that ends inside an element (`<svg><g>`) gives no error,** only `Eof`. A wrong closing tag does give one.
- `&x;` in a text arrives as `Event::GeneralRef`. In an attribute it stays in the raw value until `normalized_value` is asked for.

## What building taught

- An `<svg>`'s box is more than where the drawing stands: `%` is measured against it, a `use` of a `symbol` fills it, and the picture is cut off at it. So a drawing that is made square keeps its old box in an inner `<svg>`.
- A filter that is left empty hides the element that uses it, and one that lacks a step can too. So a step that the filter does not know refuses the icon.
- Safari unpacks into a folder with a number when the name is taken: `Icons 2`, `Unique Icons 2`.
- A small zip can take long: thousands of names for the same data, or thousands of large icons that are all refused. Reading has its own limits for both.
- WebKit can need seconds for one filter that is used many times. The limits count parts, they do not measure time.

## draw.io libraries

[The format](https://www.drawio.com/doc/faq/format-custom-shape-library): `<mxlibrary>` holds a JSON list as text. Each item has `w`, `h`, a `title` or none, and either `xml` (an `mxGraphModel`, escaped or compressed) or `data` (a `data:` address).

Not known: which of the two the sets of icons.diagrams.net use, how `data` is encoded, how a set's name is found when every file is called `library.xml`, and how the compressed form is packed. One real file answers all four.
