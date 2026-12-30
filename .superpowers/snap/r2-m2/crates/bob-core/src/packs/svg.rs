//! The filter for a drawing from the internet: it reads one SVG and writes a new one from what it knows.
//! Nothing is passed on as it was read.

use std::collections::HashSet;

use quick_xml::escape::{EscapeError, resolve_predefined_entity};
use quick_xml::events::{BytesRef, BytesStart, Event};
use quick_xml::{Error, Reader, XmlVersion};

/// The largest file, in bytes.
const FILE_LIMIT: usize = 512 * 1024;
/// The most elements in a clean drawing, its root among them. BOB's own tile and frame do not count, here and below.
const ELEMENTS_LIMIT: usize = 5_000;
/// The most elements inside one another, the root among them.
const DEPTH_LIMIT: usize = 32;
/// The most elements that show another one again.
const USES_LIMIT: usize = 64;
/// The most filters. Each is slow to draw.
const FILTERS_LIMIT: usize = 4;
/// The most steps of all filters together. A filter with many is slow to draw too.
const STEPS_LIMIT: usize = 40;
/// The width and height of a clean drawing. Excalidraw needs both.
const SIDE: u32 = 192;

/// The elements that draw something where they stand. `use` does too, when it says what to show.
const SHAPES: [&str; 7] = ["path", "rect", "circle", "ellipse", "line", "polyline", "polygon"];
/// The elements that keep what they hold for others to use, and show none of it where they stand.
const STORES: [&str; 8] = ["defs", "linearGradient", "radialGradient", "clipPath", "mask", "pattern", "symbol", "filter"];
/// The other elements that are kept.
const PARTS: [&str; 21] = [
    "svg",
    "g",
    "stop",
    "use",
    "style",
    "switch",
    "feColorMatrix",
    "feOffset",
    "feGaussianBlur",
    "feComposite",
    "feFlood",
    "feBlend",
    "feMerge",
    "feMergeNode",
    "feMorphology",
    "feComponentTransfer",
    "feFuncR",
    "feFuncG",
    "feFuncB",
    "feFuncA",
    "feDropShadow",
];
/// The elements that an icon cannot do without and BOB does not take. An icon with one is refused, not cut.
const WORDS: [&str; 3] = ["text", "tspan", "image"];

/// How the tile ends. It says as a style what a `stroke` on the root and a `rect{...}` of the icon would take back
/// from an attribute.
const TILE_END: &str = r##"style="fill:#ffffff;fill-opacity:1;stroke:none"/>"##;

/// What stands behind a drawing.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Ground {
    /// Nothing: the board shows through.
    None,
    /// A white tile, for drawings that would vanish on a dark board.
    White,
}

/// Why a file gives no icon.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Refused {
    /// The file has more bytes than an icon needs.
    TooLarge,
    /// It is no SVG, not a whole one, or one without a size.
    NotSvg,
    /// It uses an entity that XML itself does not have, or a step of a filter that BOB does not know.
    Unknown,
    /// A style could fetch something, or hides what it says.
    Style,
    /// It has words or a photo.
    Words,
    /// It would take too long to draw.
    TooMuch,
    /// Nothing that can be seen is left.
    Empty,
}

/// Gives a clean copy of the drawing: square, 192 by 192, in plain ASCII, and without anything that runs or that
/// reaches outside of the file.
pub(crate) fn drawing(file: &[u8], ground: Ground) -> Result<String, Refused> {
    if file.len() > FILE_LIMIT {
        return Err(Refused::TooLarge);
    }
    let text = std::str::from_utf8(file).map_err(|_| Refused::NotSvg)?;
    let mut reader = Reader::from_str(text);
    let mut clean = Clean::new(ground);
    loop {
        match reader.read_event().map_err(|_| Refused::NotSvg)? {
            Event::Start(tag) => {
                if !clean.element(&tag, false)? {
                    reader.read_to_end(tag.name()).map_err(|_| Refused::NotSvg)?;
                }
            }
            // `<path/>` comes as this, not as a start and an end.
            Event::Empty(tag) => {
                clean.element(&tag, true)?;
            }
            Event::End(_) => clean.end()?,
            Event::Text(text) => clean.text(&text)?,
            Event::CData(text) => clean.text(&text)?,
            Event::GeneralRef(name) => clean.text(&character(&name)?)?,
            Event::Comment(_) | Event::Decl(_) | Event::PI(_) | Event::DocType(_) => {}
            Event::Eof => return clean.finish(),
        }
    }
}

/// An element that is not closed yet.
struct Open {
    name: &'static str,
    id: Option<String>,
    /// Whether what it holds can be seen where it stands.
    shown: bool,
    /// Whether there is a `use` in it.
    has_use: bool,
    /// Whether it is the frame that this filter wrote the first time.
    is_frame: bool,
}

/// The `svg` in which a drawing stands when its root gets another box. The root's box is also what percents are
/// measured against, what a `use` of a `symbol` fills, and where the picture is cut off.
#[derive(Clone, Copy, PartialEq, Eq)]
enum Frame {
    /// The drawing stands in the root itself.
    None,
    /// The new file has one, and the file that is read did not.
    Written,
    /// It was there already.
    Read,
}

/// The new file while it is written, and what the limits count.
struct Clean {
    ground: Ground,
    out: String,
    open: Vec<Open>,
    frame: Frame,
    /// The text of the open `style`. It comes in pieces, and only the whole says what it asks for.
    style: String,
    elements: usize,
    uses: usize,
    filters: usize,
    /// The steps of the filters, whose names all begin with `fe`.
    steps: usize,
    /// Whether something can be seen.
    drawn: bool,
    /// The ids that a `use` shows.
    targets: Vec<String>,
    /// The ids of the elements that have a `use` in them, or are one.
    with_use: HashSet<String>,
}

impl Clean {
    fn new(ground: Ground) -> Self {
        Self {
            ground,
            out: String::new(),
            open: Vec::new(),
            frame: Frame::None,
            style: String::new(),
            elements: 0,
            uses: 0,
            filters: 0,
            steps: 0,
            drawn: false,
            targets: Vec::new(),
            with_use: HashSet::new(),
        }
    }

    /// Writes the tag of an element. `false` says that the element is dropped, and all it holds with it.
    fn element(&mut self, tag: &BytesStart, empty: bool) -> Result<bool, Refused> {
        let name = tag.name().into_inner();
        let is_root = self.open.is_empty();
        if is_root && (name != "svg" || self.elements > 0) {
            return Err(Refused::NotSvg);
        }
        if self.open.last().is_some_and(|parent| parent.name == "style") {
            return Ok(false);
        }
        if WORDS.contains(&name) {
            return Err(Refused::Words);
        }
        let Some(&name) = SHAPES.iter().chain(&STORES).chain(&PARTS).find(|kept| **kept == name) else {
            // A filter without one of its steps can hide what it is used on, and nobody would be told.
            let is_step = name.starts_with("fe") && self.open.iter().any(|open| open.name == "filter");
            return if is_step { Err(Refused::Unknown) } else { Ok(false) };
        };

        let Attributes { written, id, targets, size } = attributes(tag, is_root)?;
        // Neither the frame nor the tile before it counts, or a drawing at the limits would not pass a second time.
        let is_frame = name == "svg"
            && self.open.len() == 1
            && self.frame == Frame::None
            && (self.elements == 1 || (self.elements == 2 && self.out.ends_with(TILE_END)));
        if is_frame {
            self.frame = Frame::Read;
            self.elements = 1;
        } else {
            self.elements += 1;
        }
        self.uses += usize::from(name == "use");
        self.filters += usize::from(name == "filter");
        self.steps += usize::from(name.starts_with("fe"));
        if self.elements > ELEMENTS_LIMIT
            || self.open.iter().filter(|open| !open.is_frame).count() >= DEPTH_LIMIT
            || self.uses > USES_LIMIT
            || self.filters > FILTERS_LIMIT
            || self.steps > STEPS_LIMIT
        {
            return Err(Refused::TooMuch);
        }

        let end = if empty { "/>" } else { ">" };
        if is_root {
            let Square { root, inside, is_framed } = size.square(self.ground)?;
            self.out.extend([&root, &written, end, &inside]);
            if is_framed {
                self.frame = Frame::Written;
            }
        } else {
            self.out.extend(["<", name, &written, end]);
        }

        let shown = self.open.last().is_none_or(|parent| parent.shown) && !STORES.contains(&name);
        self.drawn |= shown && (SHAPES.contains(&name) || (name == "use" && !targets.is_empty()));
        if name == "use" {
            self.targets.extend(targets);
        }
        self.open.push(Open { name, id, shown, has_use: name == "use", is_frame });
        if empty {
            self.leave();
        }
        Ok(true)
    }

    /// Goes out of the innermost element, and gives its name.
    fn leave(&mut self) -> Option<&'static str> {
        let left = self.open.pop()?;
        if left.has_use {
            if let Some(parent) = self.open.last_mut() {
                parent.has_use = true;
            }
            self.with_use.extend(left.id);
        }
        Some(left.name)
    }

    /// Writes the end of an element, and before it the style that it holds or the end of the frame.
    fn end(&mut self) -> Result<(), Refused> {
        let name = self.leave().ok_or(Refused::NotSvg)?;
        if name == "style" {
            let style = std::mem::take(&mut self.style);
            if is_unsafe_style(&style) {
                return Err(Refused::Style);
            }
            write_escaped(&mut self.out, &style)?;
        }
        if self.open.is_empty() && self.frame == Frame::Written {
            self.out.push_str("</svg>");
        }
        self.out.extend(["</", name, ">"]);
        Ok(())
    }

    /// Keeps the text of a style. Any other text inside the drawing cannot be seen and is dropped.
    fn text(&mut self, text: &str) -> Result<(), Refused> {
        match self.open.last() {
            Some(open) if open.name == "style" => self.style.push_str(text),
            Some(_) => {}
            None if text.trim().is_empty() => {}
            None => return Err(Refused::NotSvg),
        }
        Ok(())
    }

    /// The whole file, once it was read to its end.
    fn finish(self) -> Result<String, Refused> {
        // A file that stops inside an element gives no error by itself.
        if !self.open.is_empty() || self.elements == 0 {
            return Err(Refused::NotSvg);
        }
        // A few that show one another draw millions of shapes.
        if self.targets.iter().any(|target| self.with_use.contains(target)) {
            return Err(Refused::TooMuch);
        }
        if self.drawn { Ok(self.out) } else { Err(Refused::Empty) }
    }
}

/// What the attributes of an element say.
#[derive(Default)]
struct Attributes {
    /// Those that are kept, each with a space before it.
    written: String,
    id: Option<String>,
    /// The ids that its `href`s name.
    targets: Vec<String>,
    /// The size, of the root only.
    size: Size,
}

fn attributes(tag: &BytesStart, is_root: bool) -> Result<Attributes, Refused> {
    let mut all = Attributes::default();
    for attribute in tag.attributes() {
        let attribute = attribute.map_err(|_| Refused::NotSvg)?;
        let name = attribute.key.into_inner();
        // Before the value is read: Illustrator writes `xmlns:i="&ns_ai;"`, and what is dropped may say what it likes.
        if !is_kept(name) {
            continue;
        }
        let mut value = attribute.normalized_value(XmlVersion::Implicit1_0).map_err(|error| match error {
            Error::Escape(EscapeError::UnrecognizedEntity(..)) => Refused::Unknown,
            _ => Refused::NotSvg,
        })?;
        if is_root && name == "style" {
            value = without_size(&value).into();
            if value.is_empty() {
                continue;
            }
        }
        match name {
            "viewBox" if is_root => all.size.view_box = Some(value.into_owned()),
            "width" if is_root => all.size.width = Some(value.into_owned()),
            "height" if is_root => all.size.height = Some(value.into_owned()),
            // The clean drawing is square, and so is what it stands in.
            "preserveAspectRatio" if is_root => {}
            "href" | "xlink:href" => {
                if let Some(target) = value.strip_prefix('#').filter(|target| is_id(target)) {
                    all.targets.push(target.to_owned());
                    write_attribute(&mut all.written, name, &value)?;
                }
            }
            "style" if is_unsafe_style(&value) => return Err(Refused::Style),
            _ if fetches(&value) => {}
            _ => {
                write_attribute(&mut all.written, name, &value)?;
                if name == "id" {
                    all.id = Some(value.into_owned());
                }
            }
        }
    }
    Ok(all)
}

/// The style of a root without the size in it, which would win over the square's and squeeze the drawing.
fn without_size(style: &str) -> String {
    let is_size = |rule: &&str| {
        let name = rule.split_once(':').map(|(name, _)| name.trim().to_ascii_lowercase());
        name.is_some_and(|name| {
            let name = name.strip_prefix("min-").or_else(|| name.strip_prefix("max-")).unwrap_or(&name);
            name == "width" || name == "height"
        })
    };
    style.split(';').filter(|rule| !is_size(rule)).collect::<Vec<_>>().join(";")
}

/// Whether an attribute is kept, by its name alone. The name is written as it was read, so it has to be a plain one.
fn is_kept(name: &str) -> bool {
    let plain = name.starts_with(|c: char| c.is_ascii_alphabetic())
        && name.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_');
    let runs = name.get(..2).is_some_and(|start| start.eq_ignore_ascii_case("on"));
    // An HTML page reads `HREF` as `href`, and the rules for `href` look for that spelling only.
    let disguised = ["href", "style"].iter().any(|exact| name != *exact && name.eq_ignore_ascii_case(exact));
    name == "xlink:href" || (plain && !runs && !disguised && !name.eq_ignore_ascii_case("xmlns"))
}

/// Whether this can be the id of an element in the same file. With a `%` it could stand for another one.
fn is_id(id: &str) -> bool {
    !id.is_empty() && !id.contains(|c: char| c.is_whitespace() || c.is_control() || "\"'()<>\\%".contains(c))
}

/// Whether the inside of a `url()` is `#id`, bare or in quotes. Only the blanks that CSS knows may stand around it:
/// any other is a part of the address, which is then no longer one in this file.
fn is_local(target: &str) -> bool {
    let target = target.trim_ascii();
    let quoted = ['"', '\''].iter().find_map(|quote| target.strip_prefix(*quote)?.strip_suffix(*quote));
    quoted.unwrap_or(target).strip_prefix('#').is_some_and(is_id)
}

/// Whether a value of CSS asks for something that is not in the file, or could hide it behind a `\`.
fn fetches(css: &str) -> bool {
    let css = css.to_ascii_lowercase();
    let elsewhere = css.split("url(").skip(1).any(|rest| !rest.split_once(')').is_some_and(|(target, _)| is_local(target)));
    elsewhere || ["\\", "image(", "image-set(", "src("].iter().any(|part| css.contains(part))
}

/// Whether a style could fetch something. More is forbidden than in one value: a style can also give orders with `@`.
fn is_unsafe_style(css: &str) -> bool {
    fetches(css) || ["@", "<", "//"].iter().any(|part| css.contains(part))
}

/// The character that a reference in a text stands for.
fn character(name: &BytesRef) -> Result<String, Refused> {
    match name.resolve_char_ref().map_err(|_| Refused::NotSvg)? {
        Some(character) => Ok(character.to_string()),
        None => resolve_predefined_entity(name).map(str::to_owned).ok_or(Refused::Unknown),
    }
}

fn write_attribute(out: &mut String, name: &str, value: &str) -> Result<(), Refused> {
    out.extend([" ", name, "=\""]);
    write_escaped(out, value)?;
    out.push('"');
    Ok(())
}

/// Writes a value or a text so that it is plain ASCII and reads the same. No XML may have most of the characters
/// before the space, not even as a reference, and no browser draws a file with one.
fn write_escaped(out: &mut String, text: &str) -> Result<(), Refused> {
    for character in text.chars() {
        match character {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            // In a value they are read as a space, and in a style they mean the same as one.
            '\t' | '\n' | '\r' => out.push(' '),
            ' '..='~' => out.push(character),
            '\0'..' ' | '\u{FFFE}' | '\u{FFFF}' => return Err(Refused::NotSvg),
            _ => out.push_str(&format!("&#x{:X};", u32::from(character))),
        }
    }
    Ok(())
}

/// What a root says about its size.
#[derive(Default)]
struct Size {
    view_box: Option<String>,
    width: Option<String>,
    height: Option<String>,
}

/// How a square drawing begins.
struct Square {
    /// The start of the root's tag, up to where its other attributes come.
    root: String,
    /// What stands in the root before the drawing: the tile, and the start of the frame.
    inside: String,
    is_framed: bool,
}

impl Size {
    /// Makes the root a square with the drawing in its middle. The drawing itself keeps the box it was made for.
    fn square(&self, ground: Ground) -> Result<Square, Refused> {
        let [x, y, width, height] = self.numbers().ok_or(Refused::NotSvg)?;
        if !(width > 0.0 && height > 0.0) {
            return Err(Refused::NotSvg);
        }
        let inner = width.max(height);
        let edge = match ground {
            Ground::None => 0.0,
            Ground::White => inner / 8.0,
        };
        let side = inner + 2.0 * edge;
        let (left, top) = (x - (inner - width) / 2.0 - edge, y - (inner - height) / 2.0 - edge);
        if ![left, top, side].iter().all(|number| number.is_finite()) {
            return Err(Refused::NotSvg);
        }
        // The corners are as round as those of BOB's own tiles.
        let round = short(side * 11.0 / 48.0);
        let [x, y, width, height, left, top, side] = [x, y, width, height, left, top, side].map(short);
        if width == "0" || height == "0" {
            return Err(Refused::NotSvg);
        }

        let old = format!("{x} {y} {width} {height}");
        let new = format!("{left} {top} {side} {side}");
        let mut inside = String::new();
        if ground == Ground::White {
            inside = format!(r#"<rect x="{left}" y="{top}" width="{side}" height="{side}" rx="{round}" {TILE_END}"#);
        }
        let is_framed = ground == Ground::White || new != old;
        if is_framed {
            inside.push_str(&format!(r#"<svg x="{x}" y="{y}" width="{width}" height="{height}" viewBox="{old}">"#));
        }
        let root = format!(
            r#"<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="{SIDE}" height="{SIDE}" viewBox="{new}""#
        );
        Ok(Square { root, inside, is_framed })
    }

    /// The four numbers of the `viewBox`, or what the width and the height give when there is none.
    fn numbers(&self) -> Option<[f64; 4]> {
        let Some(view_box) = &self.view_box else {
            return Some([0.0, 0.0, pixels(self.width.as_deref()?)?, pixels(self.height.as_deref()?)?]);
        };
        let numbers = view_box.split(|c: char| c == ',' || c.is_ascii_whitespace()).filter(|number| !number.is_empty());
        numbers.map(str::parse).collect::<Result<Vec<f64>, _>>().ok()?.try_into().ok()
    }
}

/// A length in pixels. One in other units, or in percent, says nothing about the numbers in the drawing.
fn pixels(length: &str) -> Option<f64> {
    let length = length.trim();
    length.strip_suffix("px").unwrap_or(length).parse().ok()
}

/// A number with at most two decimals.
fn short(number: f64) -> String {
    let text = format!("{number:.2}");
    let text = text.trim_end_matches('0').trim_end_matches('.');
    if text == "-0" { "0".to_owned() } else { text.to_owned() }
}

#[cfg(test)]
mod tests {
    use super::{Ground, Refused, drawing};

    /// How every drawing of 18 by 18 begins when it comes out.
    const ROOT: &str = r#"<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="192" height="192" viewBox="0 0 18 18">"#;

    /// The clean drawing. Whatever passes is plain ASCII and passes again unchanged, so each test checks that too.
    fn ok(svg: &str) -> String {
        let clean = drawing(svg.as_bytes(), Ground::None).unwrap();
        assert!(clean.is_ascii(), "{clean}");
        assert_eq!(drawing(clean.as_bytes(), Ground::None).as_ref(), Ok(&clean));
        clean
    }

    fn why(svg: &str) -> Refused {
        drawing(svg.as_bytes(), Ground::None).unwrap_err()
    }

    /// A file of 18 by 18 that holds this.
    fn holding(inside: &str) -> String {
        format!(r#"<svg viewBox="0 0 18 18">{inside}</svg>"#)
    }

    /// The clean drawing on a white tile. It passes again unchanged too, now without asking for a tile.
    fn on_white(svg: &str) -> String {
        let clean = drawing(svg.as_bytes(), Ground::White).unwrap();
        assert_eq!(ok(&clean), clean);
        clean
    }

    /// What comes out when the box of the root is `outer`, and the drawing stands in its old one.
    fn framed(outer: &str, tile: &str, [x, y, width, height]: [&str; 4], inside: &str) -> String {
        let root = ROOT.replace("0 0 18 18", outer);
        let frame = format!(r#"<svg x="{x}" y="{y}" width="{width}" height="{height}" viewBox="{x} {y} {width} {height}">"#);
        format!("{root}{tile}{frame}{inside}</svg></svg>")
    }

    /// The tile of a root with this box.
    fn tile(x: &str, y: &str, side: &str, round: &str) -> String {
        format!(
            r##"<rect x="{x}" y="{y}" width="{side}" height="{side}" rx="{round}" style="fill:#ffffff;fill-opacity:1;stroke:none"/>"##
        )
    }

    /// The `viewBox` that comes out for a root with these attributes.
    fn view_box(root: &str) -> String {
        let clean = ok(&format!(r#"<svg {root}><path d="M0 0"/></svg>"#));
        let (_, rest) = clean.split_once(" viewBox=\"").unwrap();
        rest.split_once('"').unwrap().0.to_owned()
    }

    #[test]
    fn a_plain_drawing_keeps_its_shapes_gradients_and_styles() {
        let inside = r##"<defs><linearGradient id="a"><stop offset="0" stop-color="#0078d4"/></linearGradient></defs><style>.b{fill:#4285f4;}</style><path class="b" d="M0 0h18v18z"/><path style="fill:url(#a)" d="M1 1h2"/><use xlink:href="#p"/>"##;
        assert_eq!(ok(&format!(r#"<svg viewBox="0 0 18 18">{inside}</svg>"#)), format!("{ROOT}{inside}</svg>"));
    }

    #[test]
    fn what_is_no_drawing_is_dropped_with_all_it_holds() {
        let plain = ok(&holding(r#"<g><path d="M1 1"/></g>"#));
        for extra in [
            "<script>1</script>",
            "<foreignObject><path d=\"M9 9\"/></foreignObject>",
            "<metadata><path d=\"M9 9\"/></metadata>",
            "<sodipodi:namedview/>",
            "<animate attributeName=\"x\"/>",
            "<!-- M9 9 -->",
            "<title>M9 9</title>",
            "<a><path d=\"M9 9\"/></a>",
        ] {
            assert_eq!(ok(&holding(&format!(r#"{extra}<g>{extra}<path d="M1 1"/></g>"#))), plain, "{extra}");
        }
        for extra in [
            "onload=\"x()\"",
            "ONCLICK=\"x()\"",
            "inkscape:label=\"a\"",
            "xml:base=\"http://x/\"",
            "href=\"http://x/y.svg#a\"",
            "xlink:href=\"&#106;avascript:1\"",
            "fill=\"url(http://x/a)\"",
            "xmlns:x=\"http://x/\"",
        ] {
            assert_eq!(ok(&holding(&format!(r#"<g><path {extra} d="M1 1"/></g>"#))), plain, "{extra}");
        }
    }

    #[test]
    fn a_style_that_reaches_outside_refuses_the_icon() {
        for css in ["@import 'a.css';", ".a{fill:url(http://x/a)}", ".a{fill:\\75rl(x)}", ".a{fill:image-set('//x/a' 1x)}"] {
            assert_eq!(why(&holding(&format!("<style>{css}</style><path d=\"M1 1\"/>"))), Refused::Style, "{css}");
            assert_eq!(why(&holding(&format!("<path style=\"{css}\" d=\"M1 1\"/>"))), Refused::Style, "{css}");
        }
        // Each rule alone.
        for css in ["a{}/*@*/", "a{}/*\\*/", "a{}/*&lt;*/", "a{}/*//*/", "a{fill:image('x')}", "a{fill:URL(x)}", "a{fill:url(#)}"]
        {
            assert_eq!(why(&holding(&format!("<style>{css}</style><path d=\"M1 1\"/>"))), Refused::Style, "{css}");
            assert_eq!(why(&holding(&format!("<path style=\"{css}\" d=\"M1 1\"/>"))), Refused::Style, "{css}");
        }
    }

    #[test]
    fn words_and_photos_refuse_the_icon() {
        for words in ["<text>EC2</text>", "<text/>", "<g><tspan>EC2</tspan></g>", "<image href=\"data:image/png;base64,AA==\"/>"]
        {
            assert_eq!(why(&holding(&format!("<path d=\"M1 1\"/>{words}"))), Refused::Words, "{words}");
        }
    }

    #[test]
    fn a_filter_keeps_all_its_steps_or_the_icon_is_refused() {
        let steps = "<feMorphology radius=\"1\"/><feComponentTransfer><feFuncR type=\"linear\"/><feFuncG/><feFuncB/><feFuncA/>\
            </feComponentTransfer><feDropShadow dx=\"0\" dy=\"1\" stdDeviation=\"1\"/><feColorMatrix/><feOffset/><feGaussianBlur/>\
            <feComposite/><feFlood/><feBlend/><feMerge><feMergeNode/></feMerge>";
        let inside = format!("<filter id=\"s\">{steps}</filter><path filter=\"url(#s)\"/>");
        assert_eq!(ok(&holding(&inside)), format!("{ROOT}{inside}</svg>"));

        for step in ["<feImage href=\"#a\"/>", "<feTurbulence></feTurbulence>", "<feNew/>", "<feMerge><feTile/></feMerge>"] {
            assert_eq!(why(&holding(&format!("<filter id=\"s\">{step}</filter><path/>"))), Refused::Unknown, "{step}");
        }
        // What is no step can go, and so can a step that is in no filter.
        let clean = ok(&holding("<filter id=\"s\"><title>a</title><feBlend><animate/></feBlend></filter><feImage/><path/>"));
        assert_eq!(clean, format!("{ROOT}<filter id=\"s\"><feBlend></feBlend></filter><path/></svg>"));
    }

    #[test]
    fn a_file_that_is_not_whole_is_refused() {
        for file in [
            "",
            "text",
            "<svg><g>",
            "<svg><g></svg>",
            "<html/>",
            // The same with a size, so that only what is missing at the end can refuse them.
            "<svg viewBox='0 0 1 1'><path d='M1 1'/>",
            "<svg viewBox='0 0 1 1'><path d='M1 1'/><g>",
            "<svg viewBox='0 0 1 1'><path d='M1 1'/><g></svg>",
            "<svg viewBox='0 0 1 1'><path d='M1 1'/><title></svg>",
            "<svg viewBox='0 0 1 1'><path d='M1 1'/></svg><svg/>",
            "<svg viewBox='0 0 1 1'><path d='M1 1'/></svg>text",
            "<svg viewBox='0 0 1 1'><path d=M1/></svg>",
        ] {
            assert_eq!(why(file), Refused::NotSvg, "{file}");
        }
        let svg = holding("<path d=\"M1 1\"/>");
        let little: Vec<u8> = svg.encode_utf16().flat_map(u16::to_le_bytes).collect();
        let marked = [&[0xFF, 0xFE], little.as_slice()].concat();
        for utf16 in [little, marked] {
            assert_eq!(drawing(&utf16, Ground::None), Err(Refused::NotSvg));
        }
        for root in [
            "",
            "width='64'",
            "height='64'",
            "width='100%' height='100%'",
            "width='0' height='0'",
            "width='inf' height='1'",
            "viewBox=''",
            "viewBox='0 0 0 10'",
            "viewBox='0 0 NaN 1'",
            "viewBox='0 0 -4 4'",
            "viewBox='0 0 4'",
            "viewBox='0 0 4 4 4'",
            "viewBox='NaN 0 1 1'",
            "viewBox='0 0 inf 1'",
            "viewBox='0 0 1e999 1'",
            "viewBox='-1.7e308 0 1 1.7e308'",
            "viewBox='0 0 0.004 0.004'",
            "viewBox='0 0 40 0.004'",
        ] {
            assert_eq!(why(&format!("<svg {root}><path d='M1 1'/></svg>")), Refused::NotSvg, "{root}");
        }
        let huge = "<svg viewBox='0 0 1.7e308 1.7e308'><path d='M1 1'/></svg>";
        assert_eq!(drawing(huge.as_bytes(), Ground::White), Err(Refused::NotSvg));

        assert_eq!(why("<svg viewBox='0 0 1 1'>&x;</svg>"), Refused::Unknown);
        let declared = "<!DOCTYPE svg [<!ENTITY x \"red\">]><svg viewBox='0 0 1 1'><path fill=\"&x;\" d='M1 1'/></svg>";
        assert_eq!(why(declared), Refused::Unknown);

        for nothing in ["", "<defs><path d='M1 1'/></defs>", "<script>1</script>", "<g/>", "<use href='http://x/y.svg#a'/>"] {
            assert_eq!(why(&format!("<svg viewBox='0 0 1 1'>{nothing}</svg>")), Refused::Empty, "{nothing}");
        }
        assert_eq!(why("<svg viewBox='0 0 1 1'/>"), Refused::Empty);
    }

    #[test]
    fn an_icon_that_is_too_much_is_refused() {
        let small = holding("<path d=\"M1 1\"/>");
        let padded = |bytes: usize| format!("{small}{}", " ".repeat(bytes - small.len()));
        assert_eq!(ok(&padded(512 * 1024)), ok(&small));
        assert_eq!(why(&padded(512 * 1024 + 1)), Refused::TooLarge);

        // The root is an element too, and the first level.
        let elements = |count: usize| holding(&"<path/>".repeat(count - 1));
        let deep = |depth: usize| holding(&format!("{}<path/>{}", "<g>".repeat(depth - 2), "</g>".repeat(depth - 2)));
        let uses = |count: usize| holding(&format!("<path id=\"a\"/>{}", "<use href=\"#a\"/>".repeat(count)));
        let filters = |count: usize| holding(&format!("<path/>{}", "<filter/>".repeat(count)));
        // The steps count together, whichever they are and in whichever filter.
        let steps = |count: usize| {
            let some = |count: usize| "<feMerge><feFuncA/></feMerge>".repeat(count / 2) + &"<feDropShadow/>".repeat(count % 2);
            holding(&format!("<path/><filter>{}</filter><filter>{}</filter>", some(20), some(count - 20)))
        };
        for (most, less, more) in [
            ("5000 elements", elements(5000), elements(5001)),
            ("32 levels", deep(32), deep(33)),
            ("64 uses", uses(64), uses(65)),
            ("4 filters", filters(4), filters(5)),
            ("40 steps of filters", steps(40), steps(41)),
        ] {
            ok(&less);
            assert_eq!(why(&more), Refused::TooMuch, "{most}");
        }

        // The file may name what it shows before it draws it, and the other way round.
        let inside = "<path id=\"a\"/><g id=\"b\"><g><use href=\"#a\"/></g></g>";
        ok(&holding(inside));
        ok(&holding(&format!("{inside}<use href=\"#a\"/>")));
        for shows in ["<use href=\"#b\"/>", "<use xlink:href=\"#b\"/>", "<use href=\"#a\" xlink:href=\"#b\"/>"] {
            assert_eq!(why(&holding(&format!("{inside}{shows}"))), Refused::TooMuch, "{shows}");
            assert_eq!(why(&holding(&format!("{shows}{inside}"))), Refused::TooMuch, "{shows}");
        }
        assert_eq!(why(&holding("<path id=\"a\"/><use id=\"b\" href=\"#a\"/><use href=\"#b\"/>")), Refused::TooMuch);
        assert_eq!(why(&holding("<g id=\"a\"><use href=\"#a\"/></g>")), Refused::TooMuch);
    }

    #[test]
    fn it_is_made_square_and_never_stretched() {
        assert_eq!(view_box("viewBox=\"0 0 40 20\""), "0 -10 40 40");
        assert_eq!(view_box("viewBox=\"5 0 20 40\""), "-5 0 40 40");
        assert_eq!(view_box("width=\"64px\" height=\"64px\""), "0 0 64 64");
        assert_eq!(view_box("width=\"64\" height=\"32\""), "0 -16 64 64");
        assert_eq!(view_box("viewBox=\"0,0, 18 ,18\" width=\"1\" height=\"9\""), "0 0 18 18");
        assert_eq!(view_box("viewBox=\"-0.001 1.23456 10.5 10.5\""), "0 1.23 10.5 10.5");
        // What else the root says for all it holds stays there, except how to fit into another shape.
        let root =
            r#"<svg fill="none" preserveAspectRatio="none" height="9" viewBox="0 0 18 18" class="a"><path d="M1 1"/></svg>"#;
        let head = ROOT.strip_suffix('>').unwrap();
        assert_eq!(ok(root), format!(r#"{head} fill="none" class="a"><path d="M1 1"/></svg>"#));
        // A size in the root's style would win over the square's, and squeeze the tile with it.
        for (style, kept) in [
            ("width:24px;height:12px", ""),
            (" Width : 24px;max-height:9px;stroke-width:2;fill:url(#a)", " style=\"stroke-width:2;fill:url(#a)\""),
        ] {
            let svg = format!(r#"<svg viewBox="0 0 18 18" style="{style}"><path style="width:1px"/></svg>"#);
            assert_eq!(ok(&svg), format!(r#"{head}{kept}><path style="width:1px"/></svg>"#));
        }
        assert_eq!(why("<svg viewBox='0 0 1 1' style='fill:url(#a;width:1)'><path/></svg>"), Refused::Style);
    }

    #[test]
    fn a_white_ground_is_a_tile_like_bobs_own() {
        // An eighth of the side around it, and corners as round as those of BOB's tiles, 11 of 48.
        let tile = tile("-12.5", "-12.5", "125", "28.65");
        let (outer, old) = ("-12.5 -12.5 125 125", ["0", "0", "100", "100"]);
        let path = r#"<path d="M1 1"/>"#;
        assert_eq!(on_white(&format!(r#"<svg viewBox="0 0 100 100">{path}</svg>"#)), framed(outer, &tile, old, path));

        // The tile says as a style what an attribute of the root or a rule of the icon's own cannot take back. The
        // drawing still gets the root's colours, from two levels above.
        let root = r#"stroke="red" fill-opacity="0.2""#;
        let inside = format!("<style>rect{{fill:red;fill-opacity:0}}</style>{path}");
        let clean = framed(outer, &tile, old, &inside).replacen("125 125\">", &format!("125 125\" {root}>"), 1);
        assert_eq!(on_white(&format!(r#"<svg viewBox="0 0 100 100" {root}>{inside}</svg>"#)), clean);
        // The tile is no drawing.
        assert_eq!(drawing(b"<svg viewBox='0 0 1 1'/>", Ground::White), Err(Refused::Empty));
    }

    // The root's box is more than where the drawing stands, so a drawing that gets another one keeps its own inside.

    #[test]
    fn a_symbol_fills_the_box_it_was_made_for() {
        let wide = r##"<symbol id="a" viewBox="0 0 40 20"><path d="M0 0H40V20H0z" fill="red"/></symbol><use xlink:href="#a"/>"##;
        let svg = format!(r#"<svg viewBox="0 0 40 20">{wide}</svg>"#);
        let old = ["0", "0", "40", "20"];
        assert_eq!(ok(&svg), framed("0 -10 40 40", "", old, wide));
        assert_eq!(on_white(&svg), framed("-5 -15 50 50", &tile("-5", "-15", "50", "11.46"), old, wide));

        let square = wide.replace("40 20", "40 40").replace("V20", "V40");
        let svg = format!(r#"<svg viewBox="0 0 40 40">{square}</svg>"#);
        assert_eq!(ok(&svg), format!("{}{square}</svg>", ROOT.replace("18 18", "40 40")));
        let old = ["0", "0", "40", "40"];
        assert_eq!(on_white(&svg), framed("-5 -5 50 50", &tile("-5", "-5", "50", "11.46"), old, &square));
    }

    #[test]
    fn percents_are_measured_against_the_box_they_were_made_for() {
        let inside = r##"<rect width="100%" height="100%" fill="red"/><circle cx="50%" cy="50%" r="5" fill="#00f"/>"##;
        let svg = format!(r#"<svg viewBox="0 0 40 20">{inside}</svg>"#);
        assert_eq!(ok(&svg), framed("0 -10 40 40", "", ["0", "0", "40", "20"], inside));
        // Without a `viewBox`, the size is the box.
        let svg = format!(r#"<svg width="20px" height="40">{inside}</svg>"#);
        assert_eq!(ok(&svg), framed("-10 0 40 40", "", ["0", "0", "20", "40"], inside));
    }

    #[test]
    fn what_reaches_over_its_box_is_cut_off_there() {
        let inside = r#"<rect x="-100" y="-100" width="300" height="300" fill="red"/>"#;
        let svg = format!(r#"<svg viewBox="1.5 0 40 20.256">{inside}</svg>"#);
        let old = ["1.5", "0", "40", "20.26"];
        assert_eq!(ok(&svg), framed("1.5 -9.87 40 40", "", old, inside));
        assert_eq!(on_white(&svg), framed("-3.5 -14.87 50 50", &tile("-3.5", "-14.87", "50", "11.46"), old, inside));
    }

    #[test]
    fn a_frame_and_a_tile_do_not_count_as_the_drawing() {
        // Those that are just small enough pass a second time too, which `ok` and `on_white` ask for.
        let deep = |depth: usize| format!("{}<path/>{}", "<g>".repeat(depth - 2), "</g>".repeat(depth - 2));
        for (most, more) in [("<path/>".repeat(4999), "<path/>".repeat(5000)), (deep(32), deep(33))] {
            for size in ["40 20", "40 40"] {
                ok(&format!("<svg viewBox='0 0 {size}'>{most}</svg>"));
                on_white(&format!("<svg viewBox='0 0 {size}'>{most}</svg>"));
                for ground in [Ground::None, Ground::White] {
                    let file = format!("<svg viewBox='0 0 {size}'>{more}</svg>");
                    assert_eq!(drawing(file.as_bytes(), ground), Err(Refused::TooMuch));
                }
            }
        }
        // Only one frame is BOB's, and only as the first thing in the root.
        for inside in [format!("<svg/>{}", "<svg/>".repeat(5000)), format!("<g/><svg>{}</svg>", deep(32))] {
            assert_eq!(why(&holding(&inside)), Refused::TooMuch);
        }
    }

    #[test]
    fn what_comes_out_is_plain_ascii_and_passes_again_unchanged() {
        // `ok` asks for both of every drawing in these tests.
        assert_eq!(ok(&holding("<path id=\"é\"/>")), format!("{ROOT}<path id=\"&#xE9;\"/></svg>"));
        assert_eq!(
            ok(&holding("<style>.é > a{font:'x\n&amp;\"'}</style><path id=\"&lt;&#10;&quot;'\u{1F600}\"/>")),
            format!("{ROOT}<style>.&#xE9; &gt; a{{font:'x &amp;&quot;'}}</style><path id=\"&lt; &quot;'&#x1F600;\"/></svg>")
        );
    }

    // The rest is what someone could try who knows this filter.

    #[test]
    fn a_style_in_pieces_is_read_as_one() {
        for css in ["ur<!-- -->l(x)", "ur<![CDATA[l(x)]]>", "ur&#108;(x)", "ur<g/>l(x)", "ur<b>no</b>l(x)", "a{fill:src('x')}"] {
            assert_eq!(why(&holding(&format!("<style>{css}</style><path/>"))), Refused::Style, "{css}");
        }
        // A style holds text and nothing else.
        let clean = ok(&holding("<style>.a<path d=\"M9 9\"/>{}</style><path/>"));
        assert_eq!(clean, format!("{ROOT}<style>.a{{}}</style><path/></svg>"));
    }

    #[test]
    fn an_attribute_that_hides_what_it_fetches_is_dropped() {
        for value in
            ["\\75rl(http://x/a)", "URL(http://x/a)", "url(#a) url(x)", "image-set('//x/a' 1x)", "image('x')", "src('x')"]
        {
            let clean = ok(&holding(&format!("<path fill=\"{value}\" mask=\"{value}\"/>")));
            assert_eq!(clean, format!("{ROOT}<path/></svg>"), "{value}");
        }
    }

    #[test]
    fn a_reference_may_have_quotes_and_blanks() {
        for target in ["url(#a)", "url('#a')", "url( #a )", "url( '#a' )", "URL(\t'#a'\n)"] {
            let written = target.replace(['\t', '\n'], " ");
            for (inside, clean) in [
                (format!("<style>.a{{fill:{target}}}</style><path/>"), format!("<style>.a{{fill:{written}}}</style><path/>")),
                (format!("<path style=\"fill:{target}\"/>"), format!("<path style=\"fill:{written}\"/>")),
                (format!("<path fill=\"{target}\"/>"), format!("<path fill=\"{written}\"/>")),
            ] {
                assert_eq!(ok(&holding(&inside)), format!("{ROOT}{clean}</svg>"), "{target}");
                // The other quotes, which come out as `&quot;`.
                let (inside, clean) = (inside.replace('\'', "&#34;"), clean.replace('\'', "&quot;"));
                assert_eq!(ok(&holding(&inside)), format!("{ROOT}{clean}</svg>"), "{target}");
            }
        }
        for target in [
            "url('http://x/a')",
            "url('x#a')",
            "url('')",
            "url('#')",
            "url()",
            "url( )",
            "url('#a' x)",
            "url('#a''x')",
            "url('#a'",
            "url('#a)",
            "url(#a')",
            "url(' #a')",
            "url('#a b')",
            "url('#a)b')",
            "url('#%61')",
            "url('#\\61')",
            "url(/**/'#a')",
            // Blanks for people, and letters for CSS.
            "url(\u{A0}#a)",
            "url(#a\u{2003})",
            "url('#a') url('http://x/a')",
        ] {
            for target in [target.to_owned(), target.replace('\'', "&quot;")] {
                assert_eq!(why(&holding(&format!("<style>.a{{fill:{target}}}</style><path/>"))), Refused::Style, "{target}");
                assert_eq!(why(&holding(&format!("<path style=\"fill:{target}\"/>"))), Refused::Style, "{target}");
                assert_eq!(ok(&holding(&format!("<path fill=\"{target}\"/>"))), format!("{ROOT}<path/></svg>"), "{target}");
            }
        }
    }

    #[test]
    fn a_reference_ends_with_the_quote_it_began_with() {
        for target in ["url('#a&quot;)", "url(&quot;#a')"] {
            assert_eq!(why(&holding(&format!("<style>.a{{fill:{target}}}</style><path/>"))), Refused::Style, "{target}");
            assert_eq!(ok(&holding(&format!("<path fill=\"{target}\"/>"))), format!("{ROOT}<path/></svg>"), "{target}");
        }
    }

    #[test]
    fn a_name_that_no_drawing_has_is_dropped() {
        // The first four would break the tag. An HTML page reads the last three as `href`, `style` and `xmlns`.
        for name in ["a<b", "a\"\"b", "a/b", "a&b", "1", "é", "HREF", "Style", "XMLNS"] {
            assert_eq!(ok(&holding(&format!("<path {name}=\"#a\"/>"))), format!("{ROOT}<path/></svg>"), "{name}");
        }
        let kept = "<path data-name=\"a\" stroke-width=\"1\" x1=\"2\" clipPathUnits=\"b\"/>";
        assert_eq!(ok(&holding(kept)), format!("{ROOT}{kept}</svg>"));
    }

    #[test]
    fn a_character_that_no_file_may_have_is_refused() {
        for character in ["\u{1}", "&#1;", "&#x1F;", "\u{FFFF}", "&#xFFFE;", "&#0;", "&#xD800;"] {
            assert_eq!(why(&holding(&format!("<path id=\"{character}\"/>"))), Refused::NotSvg, "{character:?}");
            assert_eq!(why(&holding(&format!("<style>{character}</style><path/>"))), Refused::NotSvg, "{character:?}");
        }
    }

    #[test]
    fn a_use_cannot_name_its_target_in_disguise() {
        let inside = "<path id=\"a\"/><g id=\"b\"><use href=\"#a\"/></g>";
        for target in ["#%62", "#xpointer(id('b'))", " #b", "#"] {
            assert_eq!(ok(&holding(&format!("{inside}<use href=\"{target}\"/>"))), ok(&holding(&format!("{inside}<use/>"))));
        }
    }

    #[test]
    fn entities_are_never_expanded() {
        // As Illustrator writes it: only what is dropped asks for them.
        let file = r#"<?xml version="1.0"?><!DOCTYPE svg PUBLIC "a" "http://x/svg.dtd" [<!ENTITY ns "http://x/>">]>
            <svg xmlns="&ns;" xmlns:i="&ns;" viewBox="0 0 18 18"><switch>
            <foreignObject requiredExtensions="&ns;">&ns;</foreignObject><g i:extraneous="&ns;"><path/></g></switch></svg>"#;
        assert_eq!(ok(file), format!("{ROOT}<switch><g><path/></g></switch></svg>"));
        let laughs = "<!DOCTYPE svg [<!ENTITY a \"ha\"><!ENTITY b \"&a;&a;\">]>";
        for asks in ["<path d=\"&b;\"/>", "<style>&b;</style>", "<g>&b;</g>"] {
            assert_eq!(why(&format!("{laughs}{}", holding(&format!("<path/>{asks}")))), Refused::Unknown, "{asks}");
        }
    }
}
