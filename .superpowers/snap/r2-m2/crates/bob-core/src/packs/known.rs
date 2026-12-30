//! The five packs: how each is known, and which of its files are icons.

use std::collections::{BTreeMap, BTreeSet};

use super::svg::Ground;
use crate::{Error, Result};

/// The longest id, in bytes: `icon-` and 90 more.
const ID_LIMIT: usize = 95;
/// The longest name, in characters.
const NAME_LIMIT: usize = 60;
/// So many of Google's category icons are the pack of them.
const CATEGORY_ICONS: usize = 10;

const UNKNOWN: &str = "BOB does not know this pack. It reads the icon packs of AWS, Azure, Google Cloud (core products \
    and legacy) and the CNCF, as the zip or as the unpacked folder.";
const SEVERAL: &str = "This holds more than one icon pack. Choose the file or the folder of one.";
const CATEGORIES: &str = "These are Google's category icons, which BOB does not use. Add the core products and the legacy icons.";

/// A pack that BOB can read.
#[derive(Debug)]
pub(crate) struct Known {
    pub id: &'static str,
    pub name: &'static str,
    /// Where its maker offers it.
    pub page: &'static str,
    pub ground: Ground,
    /// It is known by at least so many icons of this maker.
    least: (usize, &'static str),
    /// An icon that it must have too, for a pack whose paths say little.
    needs: Option<&'static str>,
    /// Whether its files have their names in small letters only.
    small: bool,
    /// Which icon a file is, by the parts of its path. Any folders may stand before those that count.
    icon: for<'a> fn(&[&'a str]) -> Option<Icon<'a>>,
}

pub(crate) const PACKS: [Known; 5] = [
    Known {
        id: "aws",
        name: "AWS",
        page: "https://aws.amazon.com/architecture/icons",
        ground: Ground::None,
        least: (100, "aws"),
        needs: None,
        small: false,
        icon: aws,
    },
    Known {
        id: "azure",
        name: "Azure",
        page: "https://learn.microsoft.com/azure/architecture/icons",
        ground: Ground::None,
        least: (100, "azure"),
        needs: None,
        small: false,
        icon: azure,
    },
    Known {
        id: "gcp-core",
        name: "Google Cloud, core products",
        page: "https://cloud.google.com/icons",
        ground: Ground::None,
        least: (10, "gcp"),
        needs: None,
        small: false,
        icon: gcp_core,
    },
    Known {
        id: "gcp-legacy",
        name: "Google Cloud, legacy",
        page: "https://cloud.google.com/icons",
        ground: Ground::None,
        least: (100, "gcp"),
        needs: Some("bigquery"),
        small: true,
        icon: gcp_legacy,
    },
    Known {
        id: "cncf",
        name: "CNCF projects",
        page: "https://github.com/cncf/artwork",
        ground: Ground::White,
        least: (50, "cncf"),
        needs: None,
        small: true,
        icon: cncf,
    },
];

/// What the path of an icon says about it.
struct Icon<'a> {
    maker: &'static str,
    name: &'a str,
    /// Whether another file with the same id goes before this one, wherever it is.
    second: bool,
    /// The date in the name of its folder. Only AWS writes one.
    date: Option<&'a str>,
}

impl<'a> Icon<'a> {
    fn new(maker: &'static str, name: &'a str) -> Self {
        Self { maker, name, second: false, date: None }
    }
}

/// The name that a folder had before a second download gave it a number: Safari unpacks into `Icons 2` when `Icons` is
/// there.
fn first_name(folder: &str) -> &str {
    match folder.rsplit_once(' ') {
        Some((name, number)) if is_number(number) => name,
        _ => folder,
    }
}

fn is_number(text: &str) -> bool {
    !text.is_empty() && text.bytes().all(|byte| byte.is_ascii_digit())
}

fn aws<'a>(path: &[&'a str]) -> Option<Icon<'a>> {
    const SERVICES: &str = "Architecture-Service-Icons_";
    const RESOURCES: &str = "Resource-Icons_";
    let (maker, date, name) = match path {
        [.., top, _, "64", file] if top.starts_with(SERVICES) => {
            ("aws", top.strip_prefix(SERVICES)?, file.strip_prefix("Arch_")?.strip_suffix("_64.svg")?)
        }
        [.., top, _, file] if top.starts_with(RESOURCES) => {
            ("aws-res", top.strip_prefix(RESOURCES)?, file.strip_prefix("Res_")?.strip_suffix("_48.svg")?)
        }
        _ => return None,
    };
    // A sign that is made for one of the two boards vanishes on the other.
    let for_one_board = name.ends_with("_Dark") || name.ends_with("_Light");
    (!for_one_board).then(|| Icon { date: Some(first_name(date)), ..Icon::new(maker, name) })
}

fn azure<'a>(path: &[&'a str]) -> Option<Icon<'a>> {
    let [.., top, _, file] = path else { return None };
    let (number, name) = file.strip_suffix(".svg")?.split_once("-icon-service-")?;
    (first_name(top) == "Icons" && is_number(number)).then(|| Icon::new("azure", name))
}

fn gcp_core<'a>(path: &[&'a str]) -> Option<Icon<'a>> {
    match path {
        [.., top, name, "SVG", file] if first_name(top) == "Unique Icons" && file.ends_with(".svg") => {
            Some(Icon::new("gcp", name))
        }
        _ => None,
    }
}

fn gcp_legacy<'a>(path: &[&'a str]) -> Option<Icon<'a>> {
    match path {
        [.., name, file] if file.strip_suffix(".svg") == Some(*name) => Some(Icon::new("gcp", name)),
        _ => None,
    }
}

fn cncf<'a>(path: &[&'a str]) -> Option<Icon<'a>> {
    match path {
        [before @ .., name, "icon", "color", file] if before.contains(&"projects") && file.ends_with(".svg") => {
            Some(Icon { second: !file.ends_with("-icon-color.svg"), ..Icon::new("cncf", name) })
        }
        _ => None,
    }
}

fn is_category(path: &[&str]) -> bool {
    matches!(path, [.., top, _, "SVG", file] if first_name(top) == "Category Icons" && file.ends_with(".svg"))
}

/// Whether a Mac or Windows made this file by itself.
fn is_litter(path: &[&str]) -> bool {
    path.iter().any(|part| *part == "__MACOSX" || part.starts_with("._")) || matches!(path, [.., ".DS_Store" | "Thumbs.db"])
}

/// An icon of a pack, not read yet.
#[derive(Debug, PartialEq)]
pub(crate) struct Found {
    /// Its place in the list of paths.
    pub at: usize,
    pub id: String,
    pub name: String,
}

/// Says which pack these sorted paths are, and gives its icons by their ids. An id that comes twice stands for the
/// first of its files.
pub(crate) fn recognised(paths: &[String]) -> Result<(&'static Known, Vec<Found>)> {
    let mut icons: [Vec<(usize, Icon)>; PACKS.len()] = Default::default();
    let mut categories = 0;
    for (at, path) in paths.iter().enumerate() {
        let path: Vec<&str> = path.split('/').collect();
        if is_litter(&path) {
            continue;
        }
        categories += usize::from(is_category(&path));
        for (pack, icons) in PACKS.iter().zip(&mut icons) {
            icons.extend((pack.icon)(&path).map(|icon| (at, icon)));
        }
    }

    // AWS brings out a new pack three times a year, at the end of January, April and July. Two of them would be mixed, with
    // the older drawing wherever both have one. Each brings both folders, so the dates are compared within a kind: the two of
    // one release may differ.
    let dates: BTreeSet<(&str, &str)> = icons.iter().flatten().filter_map(|(_, icon)| Some((icon.maker, icon.date?))).collect();
    let kinds: BTreeSet<&str> = dates.iter().map(|(maker, _)| *maker).collect();
    if dates.len() > kinds.len() {
        return Err(Error::Invalid(SEVERAL.into()));
    }

    let mut known = PACKS.iter().zip(icons).filter_map(|(pack, icons)| Some((pack, pack.found(icons)?)));
    match (known.next(), known.next()) {
        (Some(one), None) => Ok(one),
        (Some(_), Some(_)) => Err(Error::Invalid(SEVERAL.into())),
        (None, _) if categories >= CATEGORY_ICONS => Err(Error::Invalid(CATEGORIES.into())),
        (None, _) => Err(Error::Invalid(UNKNOWN.into())),
    }
}

impl Known {
    /// The icons of this pack, or nothing when they are too few to be it.
    fn found(&self, mut icons: Vec<(usize, Icon)>) -> Option<Vec<Found>> {
        icons.sort_by_key(|(at, icon)| (icon.second, *at));
        let mut by_id = BTreeMap::new();
        for (at, icon) in icons {
            if let Some(id) = id(icon.maker, icon.name) {
                by_id.entry(id).or_insert((at, icon));
            }
        }
        let (least, maker) = self.least;
        let enough = by_id.values().filter(|(_, icon)| icon.maker == maker).count() >= least;
        let complete = self.needs.is_none_or(|needed| by_id.values().any(|(_, icon)| icon.name == needed));
        let found = by_id.into_iter().map(|(id, (at, icon))| Found { at, id, name: shown(icon.name, self.small) });
        (enough && complete).then(|| found.collect())
    }
}

/// `icon-<maker>-<slug>`, or nothing when the name has no letter and no digit that an id can have.
fn id(maker: &str, name: &str) -> Option<String> {
    let words: Vec<&str> = name.split(|c: char| !c.is_ascii_alphanumeric()).filter(|word| !word.is_empty()).collect();
    if words.is_empty() {
        return None;
    }
    let mut id = format!("icon-{maker}-{}", words.join("-").to_ascii_lowercase());
    id.truncate(ID_LIMIT);
    id.truncate(id.trim_end_matches('-').len());
    Some(id)
}

/// The name as the learner reads it: words with one space between them, as many as there is room for.
fn shown(name: &str, small: bool) -> String {
    let mut shown = String::new();
    let mut length = 0;
    for word in name.split(|c: char| c == '-' || c == '_' || c.is_whitespace() || c.is_control()) {
        let mut letters = word.chars();
        let Some(first) = letters.next() else { continue };
        let word = if small { first.to_uppercase().chain(letters).collect() } else { word.to_owned() };
        let longer = length + usize::from(length > 0) + word.chars().count();
        if length > 0 && longer > NAME_LIMIT {
            break;
        }
        if length > 0 {
            shown.push(' ');
        }
        shown.push_str(&word);
        length = longer;
    }
    // The first word alone can be too long, and has no space to be cut at.
    shown.chars().take(NAME_LIMIT).collect()
}

#[cfg(test)]
mod tests {
    use std::collections::{BTreeMap, BTreeSet};

    use serde_json::Value;

    use super::*;

    /// The names of the files in the real packs, as `docs/superpowers/notes/step-1d/packs.md` says where they are from.
    const AWS: &str = include_str!("../../tests/names/aws-2026-07.txt");
    const AZURE: &str = include_str!("../../tests/names/azure-v18.txt");
    const LEGACY: &str = include_str!("../../tests/names/gcp-legacy.txt");
    const CNCF: &str = include_str!("../../tests/names/cncf.txt");
    /// Each list, the pack that it is, and the number of its icons.
    const LISTS: [(&str, &str, usize); 4] =
        [(AWS, "aws", 720), (AZURE, "azure", 581), (LEGACY, "gcp-legacy", 216), (CNCF, "cncf", 231)];

    const UNKNOWN: &str = "BOB does not know this pack. It reads the icon packs of AWS, Azure, Google Cloud (core products \
        and legacy) and the CNCF, as the zip or as the unpacked folder.";
    const SEVERAL: &str = "This holds more than one icon pack. Choose the file or the folder of one.";
    const CATEGORIES: &str =
        "These are Google's category icons, which BOB does not use. Add the core products and the legacy icons.";

    /// The paths as a source gives them: sorted.
    fn paths<S: Into<String>>(paths: impl IntoIterator<Item = S>) -> Vec<String> {
        let mut paths: Vec<String> = paths.into_iter().map(Into::into).collect();
        paths.sort();
        paths
    }

    fn listed(list: &str) -> Vec<String> {
        paths(list.lines())
    }

    /// A small pack of Azure, with these files beside it.
    fn azure_with(beside: &[&str]) -> Vec<String> {
        let icons = (0..100).map(|n| format!("Icons/compute/{n:05}-icon-service-Thing-{n}.svg"));
        paths(icons.chain(beside.iter().map(|&path| path.to_owned())))
    }

    fn ids(found: &[Found]) -> Vec<&str> {
        found.iter().map(|icon| icon.id.as_str()).collect()
    }

    /// The id and the name that one path gives in a pack of Azure.
    fn azure_icon(path: &str) -> Option<(String, String)> {
        let paths = azure_with(&[path]);
        let (_, found) = recognised(&paths).unwrap();
        found.into_iter().find(|icon| paths[icon.at] == path).map(|icon| (icon.id, icon.name))
    }

    fn refusal(paths: &[String]) -> String {
        recognised(paths).unwrap_err().to_string()
    }

    #[test]
    fn each_real_pack_is_known_and_gives_its_icons() {
        for (list, id, icons) in LISTS {
            let paths = listed(list);
            let (pack, found) = recognised(&paths).unwrap();
            assert_eq!((pack.id, found.len()), (id, icons));
        }
    }

    #[test]
    fn the_five_packs_have_a_name_a_page_and_a_ground() {
        let shown = PACKS.each_ref().map(|pack| (pack.id, pack.name, pack.page, pack.ground));
        assert_eq!(
            shown,
            [
                ("aws", "AWS", "https://aws.amazon.com/architecture/icons", Ground::None),
                ("azure", "Azure", "https://learn.microsoft.com/azure/architecture/icons", Ground::None),
                ("gcp-core", "Google Cloud, core products", "https://cloud.google.com/icons", Ground::None),
                ("gcp-legacy", "Google Cloud, legacy", "https://cloud.google.com/icons", Ground::None),
                ("cncf", "CNCF projects", "https://github.com/cncf/artwork", Ground::White),
            ]
        );
    }

    #[test]
    fn an_icon_is_named_as_its_file_says() {
        let mut names = BTreeMap::new();
        for (list, ..) in LISTS {
            names.extend(recognised(&listed(list)).unwrap().1.into_iter().map(|icon| (icon.id, icon.name)));
        }
        let name_of = |id: &str| names.get(id).map_or("no such icon", String::as_str);

        assert_eq!(name_of("icon-aws-amazon-simple-storage-service"), "Amazon Simple Storage Service");
        assert_eq!(name_of("icon-aws-res-amazon-cloudwatch-logs"), "Amazon CloudWatch Logs");
        assert_eq!(name_of("icon-gcp-access-context-manager"), "Access Context Manager");
        assert_eq!(name_of("icon-azure-batch-ai"), "Batch AI");
        assert_eq!(
            name_of("icon-azure-machine-learning-studio-classic-web-services"),
            "Machine Learning Studio (Classic) Web Services"
        );
        assert_eq!(name_of("icon-cncf-agent-substrate"), "Agent Substrate");
    }

    #[test]
    fn every_id_and_every_name_keeps_to_the_rules() {
        let mut all = Vec::new();
        for (list, ..) in LISTS {
            all.extend(recognised(&listed(list)).unwrap().1);
        }
        let count = all.len();
        for icon in &all {
            let rest = icon.id.strip_prefix("icon-").unwrap();
            assert!((1..=90).contains(&rest.len()), "{}", icon.id);
            assert!(rest.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_'), "{}", icon.id);
            assert!(!rest.ends_with('-') && !rest.contains("--"), "{}", icon.id);
            assert!((1..=60).contains(&icon.name.chars().count()), "{}", icon.name);
            assert_eq!(icon.name, icon.name.trim());
        }
        // No two of the four lists share an id either.
        all.sort_by(|one, other| one.id.cmp(&other.id));
        all.dedup_by(|one, other| one.id == other.id);
        assert_eq!(all.len(), count);
    }

    #[test]
    fn every_icon_that_the_catalogue_names_is_in_a_pack() {
        let in_packs: BTreeSet<String> =
            LISTS.iter().flat_map(|(list, ..)| recognised(&listed(list)).unwrap().1).map(|icon| icon.id).collect();
        let catalogue: Value = serde_json::from_str(include_str!("../../../../catalogue/catalogue.json")).unwrap();
        let named: BTreeSet<&str> = catalogue["entries"]
            .as_array()
            .unwrap()
            .iter()
            .filter_map(|entry| entry.get("pack"))
            .flat_map(|ids| ids.as_array().unwrap())
            .map(|id| id.as_str().unwrap())
            .collect();
        let unlisted: Vec<&str> = named.into_iter().filter(|id| !in_packs.contains(*id)).collect();
        // Every id that is named and is in no list, a wrong one beside a right one too. The lists are older than the packs:
        // Azure's is of V18, and there is none for Google's core products. `the_real_packs` says which the packs bring.
        // `amazon-quicksight` is AWS's earlier name, kept beside `amazon-quick`: no pack will bring it, and that test
        // leaves it out.
        assert_eq!(
            unlisted,
            [
                "icon-aws-amazon-quicksight",
                "icon-azure-azure-documentdb",
                "icon-azure-azure-machine-learning",
                "icon-azure-azure-managed-redis",
                "icon-azure-external-id",
                "icon-azure-pubsub",
                "icon-gcp-alloydb",
                "icon-gcp-apigee",
                "icon-gcp-gke",
                "icon-gcp-hyperdisk",
                "icon-gcp-vertex-ai",
            ]
        );
        let with_pack: Vec<&Value> =
            catalogue["entries"].as_array().unwrap().iter().filter(|entry| entry.get("pack").is_some()).collect();
        assert!(with_pack.len() > 200, "{}", with_pack.len());

        // An entry names an icon for each release of a pack that calls it differently, so one of them is enough.
        let missing = |entry: &&Value| {
            let named = entry["pack"].as_array().unwrap();
            !named.iter().any(|id| in_packs.contains(id.as_str().unwrap()))
        };
        let mut without: Vec<&str> = with_pack.into_iter().filter(missing).map(|entry| entry["id"].as_str().unwrap()).collect();
        without.sort_unstable();
        // Newer than the lists, or in Google's core products alone, of which there is no list.
        assert_eq!(without, ["azure-documentdb", "azure-web-pubsub", "gcp-alloydb"]);
    }

    #[test]
    fn signs_for_one_board_and_icons_of_groups_and_categories_are_left_alone() {
        for (list, ..) in LISTS {
            let paths = listed(list);
            for icon in recognised(&paths).unwrap().1 {
                let path = &paths[icon.at];
                for never in
                    ["_Dark.", "_Dark_", "_Light.", "_Light_", "Architecture-Group-Icons", "Category-Icons", "/black/", "/white/"]
                {
                    assert!(!path.contains(never), "{path}");
                }
            }
        }

        // One service has such signs too, with the size after the word.
        let aws = listed(AWS);
        let (_, found) = recognised(&aws).unwrap();
        for board in ["Dark", "Light"] {
            let sign = format!("Arch_General-Icons/64/Arch_AWS-Marketplace_{board}_64.svg");
            let at = aws.iter().position(|path| path.ends_with(&sign)).unwrap();
            assert!(found.iter().all(|icon| icon.at != at), "{sign}");
        }
        assert!(found.iter().any(|icon| icon.name == "AWS IoT Thing Lightbulb"));
    }

    #[test]
    fn the_folders_before_a_pack_do_not_matter() {
        for (list, ..) in LISTS {
            let as_listed = listed(list);
            let bare = paths(list.lines().map(|path| path.split_once('/').unwrap().1));
            let deep = paths(list.lines().map(|path| format!("Downloads/new packs/{path}")));
            let expected = recognised(&as_listed).unwrap().1;
            for other in [bare, deep] {
                let found = recognised(&other).unwrap().1;
                assert_eq!(ids(&found), ids(&expected));
                for (one, other_one) in found.iter().zip(&expected) {
                    assert!(
                        as_listed[other_one.at].ends_with(&other[one.at]) || other[one.at].ends_with(&as_listed[other_one.at])
                    );
                }
            }
        }
    }

    #[test]
    fn googles_core_products_are_known_by_ten() {
        let names = ["AlloyDB", "Apigee", "BigQuery", "Cloud Run", "Cloud SQL", "Cloud Spanner", "GKE", "Hyperdisk", "Looker"];
        let mut core = paths(names.iter().map(|name| format!("Unique Icons/{name}/SVG/{name}-512-color.svg")));
        // Nine products are nine, whatever the number of their files.
        core.extend(paths(names.iter().map(|name| format!("Unique Icons/{name}/SVG/{name}-512-color-rgb.svg"))));
        core.sort();
        assert_eq!(refusal(&core), UNKNOWN);

        core.push("Unique Icons/Vertex AI/PNG/VertexAI-512-color.svg".into());
        core.push("Unique Icons/Vertex AI/SVG/VertexAI-512-color-rgb.svg".into());
        core.push("Unique Icons/Vertex AI/SVG/VertexAI-512-color.svg".into());
        let (pack, found) = recognised(&core).unwrap();
        assert_eq!((pack.id, found.len()), ("gcp-core", 10));
        let vertex = found.iter().find(|icon| icon.id == "icon-gcp-vertex-ai").unwrap();
        assert_eq!((vertex.name.as_str(), vertex.at), ("Vertex AI", core.len() - 2));
    }

    #[test]
    fn a_pack_is_known_only_by_enough_icons() {
        let azure = azure_with(&[]);
        assert_eq!(recognised(&azure).unwrap().0.id, "azure");
        assert_eq!(refusal(&azure[1..]), UNKNOWN);

        // The parts of services alone do not make the pack of AWS.
        let parts: Vec<String> = listed(AWS).into_iter().filter(|path| path.contains("/Resource-Icons_")).collect();
        assert!(parts.len() > 400);
        assert_eq!(refusal(&parts), UNKNOWN);

        let legacy = listed(LEGACY);
        let without: Vec<String> = legacy.iter().filter(|path| !path.ends_with("/bigquery.svg")).cloned().collect();
        assert_eq!(without.len(), legacy.len() - 1);
        assert_eq!(refusal(&without), UNKNOWN);
    }

    #[test]
    fn what_is_no_pack_gets_its_sentence() {
        assert_eq!(refusal(&[]), UNKNOWN);
        assert_eq!(refusal(&["notes.txt".into()]), UNKNOWN);

        let two = paths(AZURE.lines().chain(LEGACY.lines()));
        assert_eq!(refusal(&two), SEVERAL);

        let categories = |count| paths((0..count).map(|n| format!("category-icons/Category Icons/Kind {n}/SVG/Kind-{n}.svg")));
        assert_eq!(refusal(&categories(10)), CATEGORIES);
        assert_eq!(refusal(&categories(9)), UNKNOWN);
        // Beside a pack they do not matter.
        let beside = paths(categories(10).into_iter().chain(azure_with(&[])));
        assert_eq!(recognised(&beside).unwrap().0.id, "azure");
    }

    /// The paths of a folder that is chosen itself, and through the folder around it.
    fn chosen_twice(paths: &[String]) -> [Vec<String>; 2] {
        [paths.to_vec(), paths.iter().map(|path| format!("Downloads/{path}")).collect()]
    }

    #[test]
    fn the_folder_of_a_second_download_is_known_too() {
        let core = |top: &str| paths((0..10).map(|n| format!("{top}/Product {n}/SVG/p{n}-512-color.svg")));
        let azure = |top: &str| paths((0..100).map(|n| format!("{top}/compute/{n:05}-icon-service-Thing-{n}.svg")));
        let categories = |top: &str| paths((0..10).map(|n| format!("{top}/Kind {n}/SVG/Kind-{n}.svg")));
        for number in ["", " 2", " 13"] {
            for core in chosen_twice(&core(&format!("Unique Icons{number}"))) {
                let (pack, found) = recognised(&core).unwrap();
                assert_eq!((pack.id, found.len()), ("gcp-core", 10));
            }
            for azure in chosen_twice(&azure(&format!("Icons{number}"))) {
                let (pack, found) = recognised(&azure).unwrap();
                assert_eq!((pack.id, found.len()), ("azure", 100));
            }
            for categories in chosen_twice(&categories(&format!("Category Icons{number}"))) {
                assert_eq!(refusal(&categories), CATEGORIES);
            }
        }
        // Any other end makes it another folder.
        for end in ["2", " ", " x", " 2a", " -2", " 2 copy"] {
            assert_eq!(refusal(&core(&format!("Unique Icons{end}"))), UNKNOWN, "{end:?}");
            assert_eq!(refusal(&azure(&format!("Icons{end}"))), UNKNOWN, "{end:?}");
            assert_eq!(refusal(&categories(&format!("Category Icons{end}"))), UNKNOWN, "{end:?}");
        }
    }

    #[test]
    fn the_pack_of_aws_is_known_whatever_its_date() {
        let later = listed(&AWS.replace("07312026", "01312027"));
        assert!(later.iter().all(|path| path.contains("_01312027/")));
        let (pack, found) = recognised(&later).unwrap();
        assert_eq!((pack.id, found.len()), ("aws", 720));
        assert_eq!(ids(&found), ids(&recognised(&listed(AWS)).unwrap().1));
    }

    #[test]
    fn aws_packs_of_two_dates_are_more_than_one_pack() {
        let dated = |date: &str| AWS.replace("07312026", date).replace("Asset-Package/", &format!("Icon-package_{date}/"));
        let april = dated("04302026");
        assert_eq!(refusal(&paths(april.lines().chain(AWS.lines()))), SEVERAL);
        // One folder of another date is enough, whichever of the two it is.
        for kind in ["/Architecture-Service-Icons_", "/Resource-Icons_"] {
            let one = april.lines().filter(|path| path.contains(kind));
            assert_eq!(refusal(&paths(one.chain(AWS.lines()))), SEVERAL);
        }
        // One release whose two folders have different dates is one pack.
        let mixed = AWS.replace("/Resource-Icons_07312026/", "/Resource-Icons_07302026/");
        let (pack, found) = recognised(&paths(mixed.lines())).unwrap();
        assert_eq!((pack.id, found.len()), ("aws", 720));
        assert_eq!(refusal(&paths(april.lines().chain(mixed.lines()))), SEVERAL);
        // The folders that BOB does not use may have any date.
        let unused =
            april.lines().filter(|path| path.contains("/Category-Icons_") || path.contains("/Architecture-Group-Icons_"));
        assert_eq!(recognised(&paths(unused.chain(AWS.lines()))).unwrap().1.len(), 720);

        // The same pack, downloaded twice.
        let copy = AWS.replace("_07312026/", "_07312026 2/");
        let (pack, found) = recognised(&paths(copy.lines())).unwrap();
        assert_eq!((pack.id, found.len()), ("aws", 720));
        let (pack, found) = recognised(&paths(copy.lines().chain(AWS.lines()))).unwrap();
        assert_eq!((pack.id, found.len()), ("aws", 720));
    }

    #[test]
    fn what_a_mac_or_windows_adds_does_not_count() {
        let icons = |before: &str| azure_with(&[]).into_iter().map(|path| format!("{before}{path}")).collect::<Vec<_>>();
        assert_eq!(refusal(&icons("__MACOSX/")), UNKNOWN);

        let azure = azure_with(&["Icons/compute/._00200-icon-service-Shadow.svg", "Icons/.DS_Store", "Icons/compute/Thumbs.db"]);
        assert_eq!(recognised(&azure).unwrap().1.len(), 100);
        assert_eq!(azure_icon("Icons/._compute/00200-icon-service-Shadow.svg"), None);
    }

    #[test]
    fn of_two_files_with_one_id_the_first_by_path_is_taken() {
        let azure = azure_with(&["Icons/ai/00900-icon-service-Thing-7.svg", "Icons/web/00001-icon-service-Thing-7.svg"]);
        let (_, found) = recognised(&azure).unwrap();
        assert_eq!(found.len(), 100);
        let seven = found.iter().find(|icon| icon.id == "icon-azure-thing-7").unwrap();
        assert_eq!(azure[seven.at], "Icons/ai/00900-icon-service-Thing-7.svg");
    }

    #[test]
    fn a_project_of_the_cncf_shows_its_plain_icon() {
        let mut cncf: Vec<String> = (0..50).map(|n| format!("projects/p{n}/icon/color/p{n}-icon-color.svg")).collect();
        let own = [
            "projects/argo/icon/color/argo-a.svg",
            "projects/argo/icon/color/argo-icon-color.svg",
            "projects/fluentd/fluentbit/icon/color/b.svg",
            "projects/fluentd/fluentbit/icon/color/c.svg",
            // Neither is an icon of a project.
            "other/cloud/icon/color/cloud-icon-color.svg",
            "projects/argo/stacked/color/argo-stacked-color.svg",
        ];
        cncf.extend(own.map(str::to_owned));
        cncf.sort();
        let (pack, found) = recognised(&cncf).unwrap();
        assert_eq!((pack.id, found.len()), ("cncf", 52));
        let path_of = |id: &str| found.iter().find(|icon| icon.id == id).map(|icon| cncf[icon.at].as_str());
        assert_eq!(path_of("icon-cncf-argo"), Some("projects/argo/icon/color/argo-icon-color.svg"));
        assert_eq!(path_of("icon-cncf-fluentbit"), Some("projects/fluentd/fluentbit/icon/color/b.svg"));
    }

    #[test]
    fn a_name_that_was_made_to_harm_gives_a_plain_id_or_no_icon() {
        let icon = |name: &str| azure_icon(&format!("Icons/x/00200-icon-service-{name}.svg"));
        let plain = Some(("icon-azure-a-b".to_owned(), "a b".to_owned()));
        for name in ["a-b", "--a__b--", " a \t\r\n b ", "a\0\u{1b}b"] {
            assert_eq!(icon(name), plain, "{name:?}");
        }
        assert_eq!(icon("<b>\"'&").unwrap(), ("icon-azure-b".into(), "<b>\"'&".into()));
        // Without a letter or a digit that an id can have, there is no id.
        for name in ["", "-", "..", "%", "\u{65e5}\u{672c}"] {
            assert_eq!(icon(name), None, "{name:?}");
        }
        // An id has room for 90 characters after `icon-`, and does not end with a `-` where it is cut.
        let id = icon(&format!("{}-{}", "a".repeat(83), "b".repeat(60_000))).unwrap().0;
        assert_eq!(id, format!("icon-azure-{}", "a".repeat(83)));
        assert_eq!(icon(&"a".repeat(60_000)).unwrap().0, format!("icon-azure-{}", "a".repeat(84)));
    }

    #[test]
    fn a_long_name_is_cut_at_a_space() {
        let name_of = |name: &str| azure_icon(&format!("Icons/x/00200-icon-service-{name}.svg")).unwrap();

        // 60 characters stay, and of 61 the last word goes.
        let sixty = format!("{}-{}", "a".repeat(29), "b".repeat(30));
        assert_eq!(name_of(&sixty).1, sixty.replace('-', " "));
        assert_eq!(name_of(&format!("{sixty}b")).1, "a".repeat(29));
        assert_eq!(name_of(&format!("{sixty}-c")).1, sixty.replace('-', " "));
        // One word has no space to cut at.
        assert_eq!(name_of(&"a".repeat(70)).1, "a".repeat(60));
        // The limit counts characters, not bytes.
        assert_eq!(name_of(&format!("a{}", "é".repeat(70))).1, format!("a{}", "é".repeat(59)));
    }
}
