//! Where the blocks of changes stand in an answer, also while it is still coming.
//!
//! `<changes>` opens a block when it is followed by what a block begins with: `{` or `[`, or on one of the next lines also a
//! backtick, three tildes, the sign of a list, or the end of the block. Otherwise Claude only speaks of the tag, as it does
//! in inline code. Inline code that has a line of its own opens one before an object.
//! What stands around a block for its sake goes with it: a code fence, and signs of Markdown that would be left alone.

/// The word in both tags. Capitals, and spaces around it, do not matter.
const NAME: &str = "changes";

/// An answer while it comes, without its blocks of changes. For an answer that starts over, a new one begins.
///
/// What may be the beginning of a block waits, and comes out as soon as it is none. What still waits when the answer ends is
/// lost here, but not in the message that is kept.
#[derive(Debug, Default)]
pub struct Spoken(Reader);

impl Spoken {
    /// What may show of the answer now that this piece of it has come. Often that is nothing.
    #[must_use]
    pub fn add(&mut self, piece: &str) -> String {
        let mut shows = String::new();
        self.0.read(piece, &mut shows);
        shows
    }
}

/// An answer taken apart.
#[derive(Debug, Default, PartialEq, Eq)]
pub(super) struct Apart {
    /// What it says, without the blocks.
    pub(super) text: String,
    /// The changes in the blocks, each as Claude wrote it.
    pub(super) changes: Vec<String>,
}

/// Whether nothing but white space and the fence around it follows the last block of a whole answer.
pub(super) fn ends_in_a_block(raw: &str) -> bool {
    let mut reader = Reader::default();
    let mut text = String::new();
    reader.read(raw, &mut text);
    reader.finish(false, &mut text);
    reader.is_parted
}

/// Takes the blocks out of an answer. When it was `broken_off`, half a beginning of a block and half a change go too. When it
/// was not, a block that never ends reaches to its last change only.
pub(super) fn apart(raw: &str, broken_off: bool) -> Apart {
    let mut reader = Reader::default();
    let mut text = String::with_capacity(raw.len());
    reader.read(raw, &mut text);
    reader.finish(broken_off, &mut text);
    Apart { text, changes: reader.changes.found }
}

/// Where the reader is in a line. It does not move while a tag is being read.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
enum At {
    /// In the spaces before anything else, or in the signs of a quote.
    #[default]
    Start,
    /// After so many digits: with a dot they are the sign of a list.
    Number(usize),
    /// After `-`, `*`, `+` or `1.`: with a space it is the sign of a list.
    Bullet,
    /// In more signs of Markdown at the beginning of the line.
    Signs,
    /// After so many backticks at the beginning of the line.
    Ticks(usize),
    /// In the spaces after so many backticks.
    Bare(usize),
    /// In other words after so many backticks, as in "```json".
    Info(usize),
    /// In words, or in the spaces after a word.
    Words,
    Space,
    /// In signs of Markdown that stand after a space and touch what comes next.
    Run,
}

impl At {
    /// Where the reader is after this sign, which ends no line.
    fn after(self, sign: char) -> Self {
        let is_space = sign.is_whitespace();
        match (self, sign) {
            (Self::Start, '>') => Self::Start,
            (Self::Start, _) if is_space => Self::Start,
            (Self::Start, '0'..='9') => Self::Number(1),
            (Self::Number(digits), '0'..='9') if digits < 9 => Self::Number(digits + 1),
            (Self::Start, '-' | '*' | '+') | (Self::Number(_), '.' | ')') => Self::Bullet,
            (Self::Start, '#' | '_' | '~') => Self::Signs,
            (Self::Bullet | Self::Signs, '-' | '*' | '+' | '#' | '_' | '~' | '>' | '`') => Self::Signs,
            (Self::Bullet | Self::Signs, _) if is_space => Self::Signs,
            (Self::Start, '`') => Self::Ticks(1),
            (Self::Ticks(ticks), '`') => Self::Ticks(ticks + 1),
            (Self::Ticks(ticks) | Self::Bare(ticks), _) if ticks >= 3 && is_space => Self::Bare(ticks),
            (Self::Ticks(ticks) | Self::Bare(ticks) | Self::Info(ticks), _) if ticks >= 3 && sign != '`' => Self::Info(ticks),
            (Self::Space | Self::Run, '*' | '_' | '~' | '`') => Self::Run,
            (Self::Words | Self::Space | Self::Run, _) if is_space => Self::Space,
            _ => Self::Words,
        }
    }

    /// The backticks of a line that ends here and is a fence, and whether it can close one.
    fn fence(self) -> Option<(usize, bool)> {
        match self {
            Self::Ticks(ticks) | Self::Bare(ticks) if ticks >= 3 => Some((ticks, true)),
            Self::Info(ticks) => Some((ticks, false)),
            _ => None,
        }
    }
}

/// `<changes>` or `</changes>`, as far as it has come.
#[derive(Debug, Clone, Copy)]
struct Tag {
    /// Where its first sign is, in what waits or in what follows the last change.
    from: usize,
    around: Around,
    closes: bool,
    /// How much of its name has come.
    letters: usize,
    is_whole: bool,
}

/// What a tag stands in on its line.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Around {
    Nothing,
    /// Backticks that opened inline code, as far as one can tell before the end of the line.
    Code,
    /// Three backticks or more that stand there for the block.
    Fence,
    /// Inline code that has the line for itself.
    Quotes,
}

impl Tag {
    fn new(from: usize, around: Around) -> Self {
        Self { from, around, closes: false, letters: 0, is_whole: false }
    }

    /// The tag with one more sign, or nothing when that makes it none.
    fn with(self, sign: char) -> Option<Self> {
        let rest = NAME.get(self.letters..).unwrap_or_default();
        match sign {
            '/' if self.letters == 0 && !self.closes => Some(Self { closes: true, ..self }),
            '>' if rest.is_empty() => Some(Self { is_whole: true, ..self }),
            _ if sign.is_whitespace() && (self.letters == 0 || rest.is_empty()) => Some(self),
            _ if rest.starts_with(sign.to_ascii_lowercase()) => Some(Self { letters: self.letters + 1, ..self }),
            _ => None,
        }
    }
}

/// A whole tag outside of a block, while it is not clear yet what it is.
#[derive(Debug, Clone, Copy)]
enum Seen {
    /// `<changes>`, and its line goes on.
    Open(Around),
    /// The line of `<changes>` has ended with it.
    Alone(Around),
    /// After that, and in quotes, a `[` has come: an object must follow.
    Listed,
    /// `</changes>`. It goes when nothing else comes on its line.
    Close(Around),
}

/// Reads the changes in a block: each object of JSON is one, on one line or on several.
#[derive(Debug, Default)]
struct Changes {
    found: Vec<String>,
    /// What has come since the last whole change.
    rest: String,
    /// The objects that are open: the change that is being read, and those in it.
    open: Vec<Object>,
    /// The lists that are open, each as the number of objects around it.
    lists: Vec<usize>,
    /// Whether the reader is in a string, just after a backslash.
    is_quoted: bool,
    is_escaped: bool,
    /// Whether the line has only signs until now, as those of a list or of a quote.
    is_fresh: bool,
    /// The words around changes that never ended, since the last whole one.
    said: String,
}

/// An object that has begun.
#[derive(Debug, Clone, Copy)]
struct Object {
    /// Where it begins in what has come since the last whole change.
    from: usize,
    /// Whether it is in another one and begins a line there. Then it may still be a change that follows a broken one.
    is_unclear: bool,
}

impl Changes {
    fn read(&mut self, sign: char) {
        let is_fresh = self.is_fresh;
        self.is_fresh =
            is_fresh && (sign.is_whitespace() || matches!(sign, '[' | ',' | '>' | '-' | '*' | '+' | '`' | '.' | ')' | '0'..='9'));
        if sign == '{' && is_fresh && !self.may_hold_an_object() {
            // The change before it never ended.
            self.give_up();
        }
        if sign == '>' && is_fresh && !self.open.is_empty() {
            // The sign of a quote. JSON has none there.
            return;
        }
        if sign == ':' && !self.is_quoted && self.open.last().is_some_and(|object| object.is_unclear) {
            self.part_from_a_broken_one();
        }
        if sign == '{' && !self.is_quoted {
            self.open.push(Object { from: self.rest.len(), is_unclear: is_fresh && !self.open.is_empty() });
        }
        self.rest.push(sign);
        if self.open.is_empty() {
            return;
        }
        match sign {
            _ if self.is_escaped => self.is_escaped = false,
            '"' => self.is_quoted = !self.is_quoted,
            '\\' => self.is_escaped = self.is_quoted,
            '[' if !self.is_quoted => self.lists.push(self.open.len()),
            ']' if self.is_in_a_list() && !self.is_quoted => drop(self.lists.pop()),
            '}' if !self.is_quoted => self.end_object(),
            _ => {}
        }
    }

    fn end_object(&mut self) {
        // Lists that never ended end with it.
        while self.is_in_a_list() {
            self.lists.pop();
        }
        let ended = self.open.pop();
        if let Some(change) = ended.filter(|_| self.open.is_empty()) {
            self.found.push(self.rest.split_off(change.from));
            self.rest.clear();
            self.said.clear();
        }
    }

    /// Whether the innermost of what is open is a list.
    fn is_in_a_list(&self) -> bool {
        self.lists.last() == Some(&self.open.len())
    }

    /// Whether JSON can go on with an object here: as the value of a field, or in a list. The steps of a lesson have some.
    fn may_hold_an_object(&self) -> bool {
        match self.rest.trim_end().chars().next_back() {
            Some(':') => !self.open.is_empty(),
            Some('[' | ',') => !self.open.is_empty() && self.is_in_a_list(),
            _ => false,
        }
    }

    /// At the colon after the name of a field in an object that is unclear. Each change has the field "do", and no object in one has.
    /// So with that it is a change of its own, and the one around it never ended.
    fn part_from_a_broken_one(&mut self) {
        let Some(object) = self.open.last().copied().filter(|_| self.rest.trim_end().ends_with("\"do\"")) else { return };
        let change = self.rest.split_off(object.from);
        self.give_up();
        self.open.push(Object { from: self.rest.len(), is_unclear: false });
        self.rest.push_str(&change);
    }

    /// No string of JSON goes on in the next line.
    fn end_line(&mut self) {
        self.rest.push('\n');
        self.is_fresh = true;
        (self.is_quoted, self.is_escaped) = (false, false);
    }

    /// The change that is being read never ends. It counts, and what is there of it is no words, unlike what stands around it.
    fn give_up(&mut self) {
        let Some(change) = self.open.first().copied() else { return };
        let change = self.rest.split_off(change.from);
        let (half, behind) = change.split_at(half(&change));
        self.found.push(half.to_owned());
        say(&mut self.said, before_change(after_change(&self.rest)));
        self.rest = behind.to_owned();
        self.open.clear();
        self.lists.clear();
        (self.is_quoted, self.is_escaped) = (false, false);
    }

    /// At the end of the block. What stands between changes goes with it.
    fn end(&mut self) {
        self.give_up();
        self.begin("");
    }

    /// At the beginning of a block, of which this has come: only signs.
    fn begin(&mut self, signs: &str) {
        self.rest = format!("\n{signs}");
        self.said.clear();
    }

    /// The block never ends: the words that have come since its last whole change.
    fn words(&mut self) -> String {
        self.give_up();
        say(&mut self.said, after_change(&self.rest));
        std::mem::take(&mut self.said)
    }
}

/// Adds words that stood apart from those before them.
fn say(said: &mut String, words: &str) {
    if !(said.is_empty() || words.is_empty()) {
        said.push_str("\n\n");
    }
    said.push_str(words);
}

/// The words in what follows a change, without the brackets and the fence that end the changes themselves.
fn after_change(text: &str) -> &str {
    let is_left = |sign: char| sign.is_whitespace() || matches!(sign, ']' | ',' | ';' | '>' | '*' | '_' | '~' | '#');
    let mut rest = text.trim_start_matches(|sign| sign != '\n' && is_left(sign));
    while let Some((line, more)) = rest.split_once('\n') {
        if !line.chars().all(|sign| sign == '`' || is_left(sign)) {
            return rest;
        }
        rest = more;
    }
    if rest.chars().all(|sign| sign == '`' || is_left(sign)) { "" } else { rest }
}

/// The words in what stands before a change, without the bracket, the fence and the sign of a list that begin the change.
fn before_change(text: &str) -> &str {
    let (mut end, mut at, mut is_in_code) = (0, 0, false);
    for line in text.split_inclusive('\n') {
        at += line.len();
        let is_fence = ["```", "~~~"].iter().any(|fence| line.trim_start().starts_with(fence));
        is_in_code ^= is_fence;
        // Code that is still open at the end is the change's own.
        if !is_in_code && (is_fence || line.contains(char::is_alphabetic)) {
            end = at;
        }
    }
    text.get(..end).unwrap_or_default().trim_end()
}

/// How far a change reaches that never ends: to its last line that can be one of JSON.
fn half(change: &str) -> usize {
    let (mut end, mut at) = (0, 0);
    // The line with its first bracket is one, and so is one with the value that the line before it asks for.
    let mut is_json = true;
    for line in change.split_inclusive('\n') {
        let signs = line.trim_end();
        if is_json || is_of_json(signs.trim_start()) {
            end = at + signs.len();
            is_json = signs.ends_with(':');
        } else if signs.contains(char::is_alphabetic) {
            // Words. Nothing after them is of the change any more, whatever it looks like.
            break;
        }
        at += line.len();
    }
    end
}

/// Whether a line inside an object can be one of JSON, also when it breaks off: it begins with a sign of JSON, or it goes on
/// as JSON does after each of its first strings. "Latency": how long it takes, is none.
fn is_of_json(line: &str) -> bool {
    if !line.starts_with('"') {
        return line.starts_with([':', ',', '}', ']', '{']);
    }
    let mut rest = line;
    while let Some(string) = rest.strip_prefix('"') {
        let mut is_escaped = false;
        let behind = string.trim_start_matches(|sign| {
            let goes_on = is_escaped || sign != '"';
            is_escaped = !is_escaped && sign == '\\';
            goes_on
        });
        let behind = behind.strip_prefix('"').unwrap_or_default().trim_start();
        let Some(next) = behind.strip_prefix([':', ',']) else { return behind.is_empty() || behind.starts_with(['}', ']']) };
        rest = next.trim_start();
    }
    // A number or a word of JSON, or the beginning of one, and what stands behind it.
    let behind = rest.trim_start_matches(|sign: char| sign.is_ascii_alphanumeric() || matches!(sign, '-' | '+' | '.'));
    let value = rest.strip_suffix(behind).unwrap_or_default();
    let is_value = value.starts_with(|sign: char| sign.is_ascii_digit() || sign == '-')
        || ["true", "false", "null"].iter().any(|word| word.starts_with(value));
    let behind = behind.trim_start();
    is_value && (behind.is_empty() || behind.starts_with([',', '}', ']', '[', '{']))
}

/// Reads an answer sign by sign, so that it makes no difference in which pieces it comes.
#[derive(Debug, Default)]
struct Reader {
    at: At,
    /// The tag that is being read, and the whole one that is not clear yet.
    tag: Option<Tag>,
    seen: Option<Seen>,
    /// What has not come out yet, because it may go with a block: line breaks, a fence, signs, and a tag.
    waits: String,
    /// Where in `waits` the signs begin that would go with a tag right after them. Often that is where the line begins.
    begins: usize,
    /// How many backticks have just come, and how many opened the inline code that this is in.
    ticks: usize,
    inline: usize,
    /// Whether the last tag had only signs before it on its line.
    is_first: bool,
    /// How many backticks opened the code that is being read. None outside of code.
    code: usize,
    /// How many backticks the fence has that waits, or none.
    fence: usize,
    /// How many fences went with a block and are still open. What closes them goes too.
    owed: usize,
    /// Whether a block went since the last words came out, and whether any have.
    is_parted: bool,
    has_words: bool,
    /// Whether nothing but signs has come since a block ended on this line.
    is_behind: bool,

    is_in_block: bool,
    changes: Changes,
    /// Whether the end of the block has come in what looks like a string. When it ends the line too, it counts.
    is_ended: bool,
}

impl Reader {
    fn read(&mut self, text: &str, out: &mut String) {
        for sign in text.chars() {
            match (self.is_in_block, sign) {
                (true, '\n') => self.end_line_in_block(out),
                (true, _) => self.read_in_block(sign),
                (false, '\n') => self.end_line(out),
                (false, _) => self.read_sign(sign, out),
            }
        }
    }

    fn read_sign(&mut self, sign: char, out: &mut String) {
        let ticks = self.count_ticks(sign);
        if let Some(tag) = self.tag.take() {
            if let Some(tag) = tag.with(sign) {
                self.waits.push(sign);
                if tag.is_whole {
                    self.end_tag(tag, out)
                } else {
                    self.tag = Some(tag)
                }
                return;
            }
            self.leave_tag(out);
        }
        if self.is_behind && !matches!(sign, '*' | '_' | '~' | '`') {
            if sign.is_whitespace() { self.leave_behind() } else { self.is_behind = false }
        }
        if sign == '<' {
            self.begin_tag(ticks, out);
            return;
        }
        let before = self.at;
        self.at = before.after(sign);
        if self.at == At::Run && before != At::Run {
            self.begins = self.waits.len();
        }
        match self.seen {
            Some(seen) if self.opens(seen, before, sign) => {
                self.open();
                self.read_in_block(sign);
            }
            Some(seen) => {
                let seen = self.stays_unclear(seen, sign);
                if seen.is_none() {
                    self.refuse(out);
                }
                self.seen = seen;
                self.waits.push(sign);
                if seen.is_none() {
                    self.settle(out);
                }
            }
            None => {
                self.waits.push(sign);
                // This one belongs to the end of the line, and waits with that.
                if sign != '\r' {
                    self.settle(out);
                }
            }
        }
    }

    /// Whether the tag that was seen opens a block, now that this sign follows. The reader was at `before` until now.
    fn opens(&self, seen: Seen, before: At, sign: char) -> bool {
        match seen {
            Seen::Open(Around::Code | Around::Quotes) | Seen::Close(_) => false,
            Seen::Alone(Around::Quotes) | Seen::Listed => sign == '{',
            Seen::Open(Around::Nothing) if sign == '`' => self.waits.ends_with('>'),
            Seen::Open(_) => matches!(sign, '{' | '['),
            // Three tildes are a fence too. Fewer are words, as in "~5 ms".
            Seen::Alone(_) if sign == '~' => self.waits.ends_with("~~"),
            Seen::Alone(_) => matches!(sign, '{' | '[' | '`') || (before == At::Bullet && sign.is_whitespace()),
        }
    }

    /// The tag that was seen, when with this sign it may still turn out either way.
    fn stays_unclear(&self, seen: Seen, sign: char) -> Option<Seen> {
        let stays = match seen {
            Seen::Alone(Around::Quotes) if sign == '[' => return Some(Seen::Listed),
            Seen::Alone(Around::Quotes) => self.at == At::Start,
            Seen::Alone(_) if sign == '~' => self.at == At::Signs,
            Seen::Alone(_) => matches!(self.at, At::Start | At::Number(_) | At::Bullet),
            Seen::Listed => self.at == At::Start || sign.is_whitespace(),
            Seen::Open(Around::Code | Around::Fence) if sign == '`' && self.is_first && self.code == 0 => {
                return Some(Seen::Open(Around::Quotes));
            }
            Seen::Open(Around::Quotes) | Seen::Close(Around::Nothing) if sign == '`' => true,
            Seen::Open(_) | Seen::Close(_) => sign.is_whitespace() || matches!(sign, '*' | '_' | '~' | '#'),
        };
        stays.then_some(seen)
    }

    /// Counts backticks, and gives how many have ended with this sign.
    fn count_ticks(&mut self, sign: char) -> usize {
        if sign == '`' {
            self.ticks += 1;
            return 0;
        }
        let ticks = std::mem::take(&mut self.ticks);
        if self.inline == 0 {
            self.inline = ticks;
        } else if self.inline == ticks {
            self.inline = 0;
        }
        ticks
    }

    /// At a `<`, with so many backticks right before it.
    fn begin_tag(&mut self, ticks: usize, out: &mut String) {
        if matches!(self.at, At::Number(_)) {
            // Digits alone are words.
            self.at = At::Words;
            self.refuse(out);
            self.settle(out);
        }
        let around = match self.inline {
            0 => Around::Nothing,
            _ if self.code == 0 && (ticks >= 3 || self.at.fence().is_some()) => Around::Fence,
            _ => Around::Code,
        };
        if matches!(self.at, At::Words | At::Space) {
            self.begins = self.waits.len();
        }
        self.is_first = matches!(self.at, At::Start | At::Bullet | At::Signs | At::Ticks(_) | At::Bare(_));
        self.tag = Some(Tag::new(self.waits.len(), around));
        self.waits.push('<');
    }

    /// What was read as a tag is none. So it is words, and a tag that was seen before it opens nothing either.
    fn leave_tag(&mut self, out: &mut String) {
        self.at = self.at.after('<');
        if self.waits.ends_with(char::is_whitespace) {
            self.at = self.at.after(' ');
        }
        self.refuse(out);
        self.settle(out);
    }

    /// At the end of a whole tag outside of a block.
    fn end_tag(&mut self, tag: Tag, out: &mut String) {
        self.at = self.at.after('<');
        match self.seen {
            Some(Seen::Open(Around::Code)) if tag.closes => {
                self.refuse(out);
                self.settle(out);
                return;
            }
            Some(Seen::Open(around) | Seen::Alone(around)) if tag.closes && around != Around::Quotes => {
                self.open();
                self.close();
                return;
            }
            // The one before it opened nothing.
            Some(Seen::Open(_) | Seen::Alone(_) | Seen::Listed) => self.refuse(out),
            // In a code example the tag may be anyone's.
            None if tag.closes && (self.code > 0 || self.fence > 0) => {
                self.settle(out);
                return;
            }
            // The end of a block before it goes or stays with this one.
            Some(Seen::Close(_)) | None => {}
        }
        self.seen = Some(if tag.closes { Seen::Close(tag.around) } else { Seen::Open(tag.around) });
    }

    /// At the end of a line outside of a block.
    fn end_line(&mut self, out: &mut String) {
        if self.tag.take().is_some() {
            self.leave_tag(out);
        }
        if self.is_behind {
            self.leave_behind();
        }
        match self.seen {
            Some(Seen::Open(Around::Quotes)) if self.ticks != self.inline => {
                // The backticks after the tag do not close those before it.
                self.at = At::Words;
                self.refuse(out);
                self.settle(out);
            }
            Some(Seen::Open(around)) => self.seen = Some(Seen::Alone(around)),
            Some(Seen::Listed) => {}
            Some(Seen::Alone(_)) if self.at == At::Start => {}
            Some(Seen::Alone(_)) if self.at == At::Bullet => {
                self.open();
                self.end_line_in_block(out);
                return;
            }
            Some(Seen::Alone(_)) => {
                self.at = At::Words;
                self.refuse(out);
                self.settle(out);
            }
            Some(Seen::Close(around)) => {
                self.seen = None;
                self.let_go(around, self.waits.len());
            }
            None => self.end_words(out),
        }
        self.waits.push('\n');
        self.begins = self.waits.len();
        self.at = At::Start;
        (self.ticks, self.inline) = (0, 0);
    }

    /// At the end of a line in which no tag is left.
    fn end_words(&mut self, out: &mut String) {
        if self.fence > 0 && self.at.fence().is_some() {
            // The fence before it opened code.
            self.let_out(self.waits.len(), out);
        }
        match self.at.fence() {
            Some((ticks, closes)) if self.code > 0 => {
                if closes && ticks >= self.code {
                    self.code = 0;
                }
            }
            Some((_, true)) if self.owed > 0 => {
                self.owed -= 1;
                self.let_go(Around::Nothing, self.waits.len());
            }
            Some((ticks, _)) => (self.fence, self.owed) = (ticks, 0),
            // An empty line says nothing yet, and of words nothing waits but the break itself.
            None if matches!(self.at, At::Start | At::Words | At::Space) => {}
            None => self.let_out(self.waits.len(), out),
        }
    }

    /// The tag that was seen opens a block, and all that waits goes with it.
    fn open(&mut self) {
        let (around, line) = match self.seen.take() {
            // What has come of a later line is the block's own.
            Some(Seen::Alone(around)) => (around, self.waits.split_off(self.begins)),
            Some(Seen::Open(around)) => (around, String::new()),
            _ => (Around::Nothing, String::new()),
        };
        self.let_go(around, self.waits.len());
        self.changes.begin(&line);
        self.is_in_block = true;
        self.at = At::Start;
    }

    /// What was seen is no tag that counts. The signs before it have come to nothing, those of a later line may still.
    fn refuse(&mut self, out: &mut String) {
        if let Some(Seen::Alone(Around::Fence)) = self.seen {
            // Then its line was a fence, with the tag as its words.
            self.code = self.code.max(3);
        }
        if self.seen.take().is_some() {
            let count = self.waits.get(..self.begins).unwrap_or_default().trim_end().len();
            self.let_out(count, out);
        }
    }

    /// Gives what waits when it can go with nothing any more.
    fn settle(&mut self, out: &mut String) {
        let goes = match self.at {
            At::Words | At::Space => true,
            // Backticks in code open nothing that could go with a block.
            At::Ticks(_) | At::Bare(_) | At::Info(_) => self.code > 0,
            _ => false,
        };
        if goes {
            self.let_out(self.waits.len(), out);
        }
    }

    /// Gives what waits, up to `count`. Between it and the words before a block stands one empty line.
    fn let_out(&mut self, count: usize, out: &mut String) {
        if count == 0 {
            return;
        }
        let mut goes = self.waits.get(..count).unwrap_or_default();
        if self.is_parted {
            let blank = goes.len() - goes.trim_start_matches(|sign: char| sign.is_whitespace() || sign == '>').len();
            // Its own indent stays: that says how deep a list is.
            let from = goes.get(..blank).and_then(|blank| blank.rfind('\n')).map_or(blank, |end| end + 1);
            goes = goes.get(from..).unwrap_or_default();
            if self.has_words {
                out.push_str("\n\n");
            }
        }
        out.push_str(goes);
        self.waits.drain(..count);
        self.begins = self.begins.saturating_sub(count);
        (self.is_parted, self.has_words) = (false, true);
        // A fence that comes out opens code.
        if self.fence > 0 {
            (self.code, self.fence) = (self.fence, 0);
        }
    }

    /// Lets go of what waits, up to `count`, because it stands there for a block.
    fn let_go(&mut self, around: Around, count: usize) {
        self.owed += usize::from(self.fence > 0) + usize::from(around == Around::Fence);
        self.fence = 0;
        self.waits.drain(..count);
        self.begins = 0;
        self.is_parted = true;
    }

    /// Signs that are left alone between the end of a block and a space go with it.
    fn leave_behind(&mut self) {
        if let Some((_, true)) = self.at.fence() {
            self.owed = self.owed.saturating_sub(1);
        }
        self.waits.clear();
        self.begins = 0;
        self.at = At::Start;
        self.is_behind = false;
        self.inline = 0;
    }

    fn read_in_block(&mut self, sign: char) {
        self.is_ended = self.is_ended && sign.is_whitespace();
        let tag = self.tag.take();
        if sign == '<' {
            self.tag = Some(Tag::new(self.changes.rest.len(), Around::Nothing));
        } else if let Some(tag) = tag {
            match tag.with(sign) {
                Some(tag) if tag.is_whole && tag.closes && !self.changes.is_quoted => {
                    self.close();
                    return;
                }
                Some(tag) if tag.is_whole => {
                    self.is_ended = tag.closes;
                    self.at = self.at.after('<');
                }
                Some(tag) => self.tag = Some(tag),
                None => self.at = self.at.after('<').after(sign),
            }
        } else {
            self.at = self.at.after(sign);
        }
        self.changes.read(sign);
    }

    fn end_line_in_block(&mut self, out: &mut String) {
        self.tag = None;
        // Quotes that do not pair hide the end of the block. At the end of a line it counts all the same.
        if std::mem::take(&mut self.is_ended) {
            self.close();
            self.end_line(out);
            return;
        }
        self.count_fence();
        self.at = At::Start;
        self.changes.end_line();
    }

    /// A fence in a block opens or closes as one outside does.
    fn count_fence(&mut self) {
        match self.at.fence() {
            Some((_, true)) if self.owed > 0 => self.owed -= 1,
            Some(_) => self.owed += 1,
            None => {}
        }
    }

    /// At the end of a block. What follows on the same line is read as the beginning of a new one.
    fn close(&mut self) {
        self.count_fence();
        self.changes.end();
        self.is_in_block = false;
        self.at = At::Start;
        self.is_behind = true;
        (self.ticks, self.inline) = (0, 0);
    }

    /// Gives what waits at the end of the answer, unless it goes with a block.
    fn finish(&mut self, broken_off: bool, out: &mut String) {
        if self.is_in_block {
            if !broken_off {
                self.give_back(out);
            }
            return;
        }
        if self.tag.take().is_some() {
            if broken_off {
                self.waits.truncate(self.begins);
                self.at = At::Start;
            } else {
                self.at = self.at.after('<');
                self.seen = None;
            }
        }
        if self.is_behind {
            self.leave_behind();
        }
        let is_blank = self.at == At::Start;
        let goes = match self.seen {
            Some(Seen::Close(_)) => true,
            Some(_) => broken_off,
            None if self.owed > 0 && matches!(self.at.fence(), Some((_, true))) => true,
            // A fence with nothing after it was there for a block, or for code that never came.
            None => is_blank && (self.is_parted || (broken_off && self.fence > 0)),
        };
        if !goes {
            self.let_out(self.waits.len(), out);
        }
    }

    /// The answer is whole, but its last block never ended: what it says after its last change is no change.
    fn give_back(&mut self, out: &mut String) {
        if let Some(tag) = self.tag {
            self.changes.rest.truncate(tag.from);
        }
        let words = self.changes.words();
        if !words.is_empty() {
            self.waits = format!("\n{words}");
            self.let_out(self.waits.len(), out);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const EDIT: &str = r#"{"do":"remove","of":"HIDDEN"}"#;

    /// The text of a whole answer, and how many changes its blocks have.
    fn read(raw: &str) -> (String, usize) {
        let Apart { text, changes } = apart(raw, false);
        (text, changes.len())
    }

    /// What shows of an answer that comes in these pieces, piece by piece.
    fn shown<'a>(pieces: impl IntoIterator<Item = &'a str>) -> Vec<String> {
        let mut spoken = Spoken::default();
        pieces.into_iter().map(|piece| spoken.add(piece)).collect()
    }

    /// Numbers that are the same in every run.
    struct Random(u64);

    impl Random {
        fn below(&mut self, limit: usize) -> usize {
            // SplitMix64.
            self.0 = self.0.wrapping_add(0x9E37_79B9_7F4A_7C15);
            let mut mixed = self.0;
            mixed = (mixed ^ (mixed >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
            mixed = (mixed ^ (mixed >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
            usize::try_from((mixed ^ (mixed >> 31)) % u64::try_from(limit).unwrap()).unwrap()
        }

        fn one_of<'a>(&mut self, all: &[&'a str]) -> &'a str {
            all[self.below(all.len())]
        }

        /// A text in pieces of one to `most` characters.
        fn pieces<'a>(&mut self, mut text: &'a str, most: usize) -> Vec<&'a str> {
            let mut pieces = Vec::new();
            while !text.is_empty() {
                let count = 1 + self.below(most);
                let (piece, rest) = text.split_at(text.char_indices().nth(count).map_or(text.len(), |(at, _)| at));
                pieces.push(piece);
                text = rest;
            }
            pieces
        }
    }

    #[test]
    fn a_text_without_a_block_stays_as_it_is() {
        for same in [
            "",
            "Use a cache.\n",
            "\n\n  a\r\n\r\n",
            "a < b, and <change> or <changes",
            "The block <changes> holds them, and </changes> ends it.",
            "BOB reads `<changes>` there.",
            "`<changes>` is what BOB reads.",
            "**<changes>** and \"<changes>\"",
            "1234567890. <changes>",
            "x\n<changed>\n<change\n< changes>\n&lt;changes>",
            "42\n- a\n* b\n1. c\n1234567890. d\n**bold**\n- ",
            "```js\nlet a = 1 < 2;\n\n```\nand\n````\n```\n````\n",
            "```json\n",
            "```",
            "a\n``",
            "```a``` b",
            "a ** b __ c ~~d~~ *e* `f`\n> g\n>\n> h\n### i\n---\n",
        ] {
            assert_eq!(read(same), (same.into(), 0), "{same:?}");
        }
    }

    #[test]
    fn a_tag_that_is_only_spoken_of_stays() {
        for same in [
            "<changes> is the tag that I end with.\nIt holds one change on each line.",
            "I end with <changes>\nand with </changes>, always.",
            "I end with <changes>: one change on each line.",
            "\"<changes>\"\n- one change on each line",
            "BOB reads `<changes>`\n- one change on each line\n",
            "BOB reads `<changes>{\"do\":1}</changes>` there.",
            "`<changes></changes>` is an empty one.",
            "It ends with `</changes>`\nand that is all.",
            "</changes> is how it ends.",
            "`a` <changes> `b`",
            "```<changes>``` {}",
            "<chan ges>\n{}",
            "So.\n<//changes>\n",
            "So.\n</changes> <changes> are the two.",
            "<changes>\n**Bold** words",
            "<changes>\n42 pieces",
            "<changes>\n-5 degrees",
            "<changes>\n\n> A quote",
            "<changes>\n<charts>\n",
            "<changes>\n1",
            "```<changes>\nlet a;\n```\nb",
        ] {
            assert_eq!(read(same), (same.into(), 0), "{same:?}");
        }
    }

    #[test]
    fn a_block_goes_and_the_words_around_it_stay() {
        let block = format!("<changes>\n{EDIT}\n{EDIT}\n</changes>");
        for (raw, text) in [
            (format!("Before.\n\n{block}\n\nAfter."), "Before.\n\nAfter."),
            (format!("Before.\n{block}\nAfter.\n"), "Before.\n\nAfter.\n"),
            (format!("Before.\n{block} After."), "Before.\n\nAfter."),
            (format!("Before.\r\n\r\n{}\r\n\r\nAfter.", block.replace('\n', "\r\n")), "Before.\n\nAfter."),
            (block.clone(), ""),
            (format!("\n {block}\n \n"), ""),
            (format!("{block}\nAfter."), "After."),
            (format!("Before.\n\n{block}\n"), "Before."),
            (format!("- a\n- {block}\n- b"), "- a\n\n- b"),
            (format!("1. a\n2. {block}"), "1. a"),
            (format!("Before.\n\t * {block}"), "Before."),
            (format!("{block}\n\n  - a\n  - b"), "  - a\n  - b"),
            // After words on its line. The space there has come out already.
            (format!("I would do this: {block}\nGood luck."), "I would do this: \n\nGood luck."),
            (format!("Done.{block}Good luck."), "Done.\n\nGood luck."),
            (format!("Use `a < b`. {block}"), "Use `a < b`. "),
            (format!("A lone ` and {block}"), "A lone ` and "),
            (format!("Use **this**{block}"), "Use **this**"),
            (format!("1 < **{block}"), "1 < "),
            (format!("42{block}"), "42"),
            (format!("1234567890. {block}"), "1234567890. "),
            (format!("<changes> **{block}"), "<changes>"),
            (format!("<changes> {block}"), "<changes>"),
            (format!("> a\n> {}\n>\n> b", block.replace('\n', "\n> ")), "> a\n\n> b"),
        ] {
            assert_eq!(read(&raw), (text.into(), 2), "{raw}");
        }
    }

    #[test]
    fn signs_left_alone_around_a_tag_go_with_it() {
        let opens = [
            "<changes>",
            "<Changes>",
            "<CHANGES >",
            "<  changes>  ",
            "**<changes>**",
            "- **<changes>**",
            "> <changes>",
            "> > <changes>",
            "### <changes>",
            "+ <changes>",
            "1) <changes>",
            "`<changes>",
            "```<changes>",
            "``` <changes>",
            "```json <changes>",
            "<changes>\n",
            "<changes>\n[",
            "<changes>\n>",
        ];
        let closes = [
            "</changes>",
            "</Changes >",
            "< / CHANGES>",
            "**</changes>**",
            "</changes>**",
            "> </changes>",
            "### </changes> ",
            "</changes>`",
            "</changes>```",
            "]\n</changes>",
        ];
        for (open, close) in opens.into_iter().flat_map(|open| closes.map(|close| (open, close))) {
            let raw = format!("Before.\n\n{open}\n{EDIT}\n{EDIT}\n{close}\n\nAfter.");
            assert_eq!(read(&raw), ("Before.\n\nAfter.".into(), 2), "{raw}");
            let raw = format!("Before. {open}\n{EDIT}\n{EDIT}\n{close}\nAfter.");
            // In the middle of a line only what touches the tag goes with it.
            if matches!(open.chars().next(), Some('<' | '*' | '`')) && !open.contains(" <") {
                assert_eq!(read(&raw), ("Before. \n\nAfter.".into(), 2), "{raw}");
            }
        }
        for (raw, text) in [
            ("a ```<changes>{}</changes>```", "a "),
            ("``` <changes>{}</changes>```", ""),
            ("Use ``a ` b`` <changes>{}</changes>", "Use ``a ` b`` "),
        ] {
            assert_eq!(read(raw), (text.into(), 1), "{raw}");
        }
        // They belong to the words here.
        assert_eq!(read(&format!("a\n<changes>\n{EDIT}\n</changes>**b** c")), ("a\n\n**b** c".into(), 1));
        assert_eq!(read(&format!("a **b** <changes>{EDIT}</changes> **c**")), ("a **b** \n\n**c**".into(), 1));
    }

    #[test]
    fn what_follows_the_tag_makes_it_a_block() {
        for inside in [
            format!("{EDIT}{EDIT}"),
            format!(" {EDIT} {EDIT}"),
            format!("[{EDIT}, {EDIT}]"),
            format!("\n[{EDIT},\n{EDIT}]\n"),
            format!("\n\n \n{EDIT}\n\n{EDIT}\n\n"),
            format!("\n- {EDIT}\n- {EDIT}\n"),
            format!("\n* {EDIT}\n+ {EDIT}\n"),
            format!("\n1. {EDIT}\n2) {EDIT}\n"),
            format!("\n-\n{EDIT}\n{EDIT}\n"),
            format!("\n`{EDIT}`\n`{EDIT}`\n"),
            format!("\n> {EDIT}\n> {EDIT}\n> "),
            format!("\n```json\n{EDIT}\n\n- {EDIT},\n```\n"),
            format!("```json\n{EDIT}\n{EDIT}\n```"),
            format!("\n- Two of them:\n{EDIT}\n<changes>\n{EDIT}\n"),
        ] {
            let raw = format!("So.\n<changes>{inside}</changes>\nGood.");
            assert_eq!(read(&raw), ("So.\n\nGood.".into(), 2), "{raw}");
        }
        assert_eq!(read("So.\n<changes></changes>\nGood."), ("So.\n\nGood.".into(), 0));
        assert_eq!(read("So.\n<changes>\n\n</changes>\nGood."), ("So.\n\nGood.".into(), 0));
        // The first one is no block, and the second one is.
        assert_eq!(read(&format!("<changes> or <changes>\n{EDIT}\n</changes>")), ("<changes> or ".into(), 1));
        assert_eq!(read(&format!("a\n<changes>\n- <changes>\n{EDIT}\n</changes>")), ("a".into(), 1));
        assert_eq!(read(&format!("<changes>\n<changes>\n{EDIT}\n</changes>")), ("<changes>".into(), 1));
    }

    #[test]
    fn several_blocks_all_go() {
        let block = format!("<changes>\n{EDIT}\n</changes>");
        assert_eq!(read(&format!("a\n{block}\nb\n{block}\n\n{block}{block}\nc")), ("a\n\nb\n\nc".into(), 4));
    }

    #[test]
    fn each_object_is_a_change() {
        let changes = |inside: &str| apart(&format!("<changes>\n{inside}\n</changes>"), false).changes;
        let nested = r#"{"a":{"b":"}{\"}"},"c":[{}]}"#;
        assert_eq!(changes(&format!("[{EDIT},{nested}] {{}}")), [EDIT, nested, "{}"]);
        // One that does not end reaches to the end of its line.
        assert_eq!(
            changes(&format!("{{\"do\":\"rem\n{EDIT}\n{{\"a\":{EDIT}\n{EDIT}")),
            ["{\"do\":\"rem", EDIT, &format!("{{\"a\":{EDIT}"), EDIT]
        );
        // Only in a string does a backslash count.
        assert_eq!(changes(&format!("{{\"a\":1\\}}{EDIT}")), ["{\"a\":1\\}", EDIT]);
        assert_eq!(changes("- } a ] \" b"), Vec::<String>::new());
    }

    #[test]
    fn no_fence_is_left_half_open() {
        let block = format!("<changes>\n{EDIT}\n</changes>");
        let never_closes = [format!("Before.\n```json\n{block}\nAfter.")];
        for (raw, text) in [
            (format!("Before.\n\n```json\n{block}\n```\n\nAfter."), "Before.\n\nAfter."),
            (format!("Before.\n```\n\n{block}\n\n````  \nAfter."), "Before.\n\nAfter."),
            (format!("```\n{block}\n```"), ""),
            (format!("Before.\n```json\n{block}"), "Before."),
            (format!("Before.\n```json\n{block}\nAfter."), "Before.\n\nAfter."),
            (format!("Before.\n```<changes>\n{EDIT}\n</changes>\n```\nAfter."), "Before.\n\nAfter."),
            (format!("Before.\n```<changes>{EDIT}</changes>```\nAfter."), "Before.\n\nAfter."),
            // It opened inside, or closes there.
            (format!("Before.\n<changes>\n```json\n{EDIT}\n</changes>\n```\nAfter."), "Before.\n\nAfter."),
            (format!("Before.\n<changes>\n```json\n{EDIT}\n```</changes>\nAfter."), "Before.\n\nAfter."),
            (format!("Before.\n```json\n<changes>\n{EDIT}\n```\n</changes>\nAfter."), "Before.\n\nAfter."),
            (format!("```\n<changes>\n```json\n{EDIT}\n```\n</changes>\n```\nAfter."), "After."),
            (format!("```\n<changes>\n```json\n{EDIT}\n</changes>\n```\n```\nAfter."), "After."),
            // It closes later.
            (format!("Before.\n```xml\n{block}\nand so on\n```\nAfter."), "Before.\n\nand so on\n\nAfter."),
            // It never closes, and other code comes.
            (format!("```\n{block}\nSo:\n```js\nb\n```\nAfter."), "So:\n```js\nb\n```\nAfter."),
            // Code that had begun before stays, and stays closed.
            (format!("```\nlike this:\n{block}\n```\nAfter."), "```\nlike this:\n\n```\nAfter."),
            (format!("```js\na\n```\n{block}\nAfter."), "```js\na\n```\n\nAfter."),
            (format!("```js\na ```{block}\nb\n```\nAfter."), "```js\na \n\nb\n```\nAfter."),
            (format!("```<changes>\na\n```\nb\n```\n{block}\n```\nAfter."), "```<changes>\na\n```\nb\n\nAfter."),
            // Only a fence as long, without words, closes it.
            (format!("````\n```\n````\n{block}\n````\nb\n````"), "````\n```\n````\n\n````\nb\n````"),
            (format!("```js\n```js\n```\n{block}\n```\nb\n```"), "```js\n```js\n```\n\n```\nb\n```"),
            (format!("```js\n```\n{block}\n```js\nb\n```"), "```js\n```\n\n```js\nb\n```"),
        ] {
            assert_eq!(read(&raw), (text.into(), 1), "{raw}");
            // Nor does one count as open that is not, which other code after it would show.
            if raw.ends_with("After.") && !never_closes.contains(&raw) {
                let more = "\n```\nb\n```\nc";
                assert_eq!(read(&format!("{raw}{more}")), (format!("{text}{more}"), 1), "{raw}");
            }
        }
        assert_eq!(read(&format!("```\n{block}\n{block}\n```\nAfter.")), ("After.".into(), 2));
    }

    #[test]
    fn the_end_of_a_block_in_a_name_ends_nothing() {
        let named = r#"{"do":"rename","of":"p1","name":"HIDDEN \"</changes>"}"#;
        assert_eq!(read(&format!("a\n<changes>\n{named}\n{EDIT}\n</changes>\nb")), ("a\n\nb".into(), 2));
        // With quotes that do not pair it still ends where its line does.
        assert_eq!(read("a\n<changes>\n{\"do\":\"remove}</ Changes> \nb"), ("a\n\nb".into(), 1));
        assert_eq!(read("a\n<changes>\n{\"do\":\"remove}</changes>\nb\n{c}"), ("a\n\nb\n{c}".into(), 1));
        // And they count for their own line only.
        assert_eq!(read(&format!("a\n<changes>\n{{\"do\":\"remove}}\n{EDIT}</changes> b")), ("a\n\nb".into(), 2));
        // Between changes no quotes count.
        assert_eq!(read(&format!("a\n<changes>\n{EDIT} \" </changes> b")), ("a\n\nb".into(), 1));
    }

    #[test]
    fn the_end_of_a_block_that_there_is_not_does_not_show() {
        for (raw, text) in [
            ("So.\n</changes>\nGood.", "So.\n\nGood."),
            ("So.\n\n**</Changes >**\n\nGood.", "So.\n\nGood."),
            ("So.</changes>\nGood.", "So.\n\nGood."),
            ("So.\n</changes>", "So."),
            ("So.\n</changes>`\nGood.", "So.\n\nGood."),
            ("</changes>\n</changes></changes>\nGood.", "Good."),
        ] {
            assert_eq!(read(raw), (text.into(), 0), "{raw}");
        }
        assert_eq!(read(&format!("<changes>\n{EDIT}\n</changes>\nGood.\n</changes>")), ("Good.".into(), 1));
    }

    /// In XML for Route 53, say, there is such an element.
    #[test]
    fn in_a_code_example_the_end_of_a_block_stays() {
        for same in [
            "So:\n```xml\n<Changes>\n  <Change>a</Change>\n</Changes>\n```\nGood.",
            "```xml\n<Changes>\n  <Change>a</Change>\n</Changes>",
            "```\na\n  </changes>\n\n</changes></changes>\n```",
            "```xml\n</Changes>\n<Next/>\n```\nGood.",
        ] {
            assert_eq!(read(same), (same.into(), 0), "{same}");
        }
        // Not when it ends a block there, and not after the code.
        assert_eq!(read(&format!("```\na\n<changes>\n{EDIT}\n</changes>\n```")), ("```\na\n\n```".into(), 1));
        assert_eq!(read("```\na\n```\n</changes>\nGood."), ("```\na\n```\n\nGood.".into(), 0));
        assert_eq!(shown(["```\na\n</changes>", "\nb"]), ["```\na\n</changes>", "\nb"]);
    }

    #[test]
    fn a_tag_in_backticks_on_its_own_line_opens_a_block_before_an_object() {
        for open in [
            "`<changes>`",
            " ``<Changes >``  ",
            "- `<changes>`",
            "**`<changes>`**",
            "> `<changes>`",
            "```<changes>```",
            "``` <changes> ```",
        ] {
            for (begin, end) in [
                ("\n", "\n"),
                ("\n\n  ", "\n\n"),
                ("\n[", "]\n"),
                ("\n[\n  ", "\n]\n"),
                ("\n[ ", "]\n"),
                ("\n> [\n> ", "\n> ]\n> "),
            ] {
                for close in ["`</changes>`", "</changes>"] {
                    let raw = format!("So.\n{open}{begin}{EDIT}{end}{close}\nGood.");
                    assert_eq!(read(&raw), ("So.\n\nGood.".into(), 1), "{raw}");
                }
            }
        }
        let fenced = format!("So.\n```\n`<changes>`\n{EDIT}\n`</changes>`\n```\nGood.");
        assert_eq!(read(&fenced), ("So.\n\nGood.".into(), 1));
        // Everything else is still about the tag.
        for before in [
            "BOB reads `<changes>`",
            "`<changes>`:",
            "`<changes>` json",
            "`<changes>` `a`",
            "``<changes>`",
            "`<changes>` ``",
            "`<changes type=\"a\">`",
            "`<changes>`\nSo:",
            "`<changes>`\n-",
            "`<changes>`\n[a]",
            "`<changes>`\n[[p1|Redis]]",
            "`<changes>`\n[\n\n1",
            "a ```<changes>```",
            "```a<changes>```",
        ] {
            let same = format!("{before}\n{{a}}\nGood.");
            assert_eq!(read(&same), (same.clone(), 0), "{same}");
        }
        for same in ["`<changes>`", "`<changes>`\n[", "`<changes>` {}", "```\na\n`<changes>`\n{a}\n```"] {
            assert_eq!(read(same), (same.into(), 0), "{same}");
        }
        // The end of a block that there is not goes after it too.
        for (raw, text) in [
            ("`<changes>`\n</changes>\nGood.", "`<changes>`\n\nGood."),
            ("`<changes>` </changes>\nGood.", "`<changes>`\n\nGood."),
            ("`<changes>`\n[\n</changes>\nGood.", "`<changes>`\n[\n\nGood."),
            ("`<changes>`\n`</changes>`\nGood.", "`<changes>`\n`</changes>`\nGood."),
        ] {
            assert_eq!(read(raw), (text.into(), 0), "{raw}");
        }
        assert_eq!(shown(["`<changes>", "`", "\n", "[", "\n", "a"]), ["", "", "", "", "", "`<changes>`\n[\na"]);
    }

    /// The rules ask for one on each line, but JSON is often set out in lines.
    #[test]
    fn an_object_may_be_spread_over_lines() {
        let spread = "{\n  \"do\": \"rename\",\n  \"of\": \"p1\",\n\n  \"name\": \"a } \\\" { </changes> \\\\\"\n}";
        for (inside, count) in [
            (format!("\n{spread}\n"), 1),
            (format!("\n[\n{spread},\n{EDIT},\n{spread}\n]\n"), 3),
            (format!("{spread} {spread}\n"), 2),
            (format!("\n- {spread}\n- {spread}\n"), 2),
            (format!("\n```json\n{spread}\n```\n"), 1),
        ] {
            let Apart { text, changes } = apart(&format!("So.\n<changes>{inside}</changes>\nGood."), false);
            assert_eq!((text.as_str(), changes.len()), ("So.\n\nGood.", count), "{inside}");
            assert!(changes.iter().all(|change| change == spread || change == EDIT), "{changes:?}");
        }
        // The signs of a quote are none of JSON.
        let quoted = apart("> <changes>\n> {\n>  \"a\": \"> b\"\n> }\n> </changes>", false);
        assert_eq!(quoted, Apart { text: String::new(), changes: vec!["{\n  \"a\": \"> b\"\n }".into()] });
        // One that never ends does not take the next one along, nor the end of the block.
        let half = "{\n  \"do\": \"rename\",\n  \"name\": \"a";
        for sign in ["", "[", "- ", "* ", "+ ", "1. ", "2) ", "> ", ", ", "`"] {
            let next = format!("{sign}{EDIT}");
            assert_eq!(read(&format!("<changes>\n{half}\n{next}\n</changes>\nGood.")), ("Good.".into(), 2), "{next}");
        }
        assert_eq!(read(&format!("<changes>\n{half}\n</changes>\nGood.")), ("Good.".into(), 1));
        assert_eq!(read(&format!("<changes>\n{half}</changes>\nGood.")), ("Good.".into(), 1));
        // Its quotes stay open for its own line only, and not for the next block.
        assert_eq!(read(&format!("<changes>\n{half}</changes>\n<changes>{EDIT}</changes> Good.")), ("Good.".into(), 2));
    }

    /// A step has objects in it. Set out in lines, they stand at the beginning of a line as a change does.
    const STEP: &str = r#"{
  "do": "step",
  "title": "A { file",
  "scene":
  {
    "is": "things",
    "things": [
      {
        "name": "File",
        "fields": ["id", "owner"]
      },
      { "name": "Version", "fields": [] }
    ],
    "link": { "from": "File", "to": "Version" }
  }
}"#;

    #[test]
    fn an_object_in_a_change_may_begin_a_line() {
        for (inside, count) in [
            (format!("\n{STEP}\n"), 1),
            (format!("\n[\n{STEP},\n{EDIT},\n{STEP}\n]\n"), 3),
            (format!("\n```json\n{STEP}\n{STEP}\n```\n"), 2),
        ] {
            let Apart { text, changes } = apart(&format!("So.\n<changes>{inside}</changes>\nGood."), false);
            assert_eq!((text.as_str(), changes.len()), ("So.\n\nGood.", count), "{inside}");
            assert!(changes.iter().all(|change| change == STEP || change == EDIT), "{changes:?}");
        }
        // Around whole changes it is no change, and takes none of them along.
        let Apart { changes, .. } = apart(&format!("<changes>\n{{\"steps\": [\n{STEP},\n{EDIT}\n]}}\n</changes>"), false);
        assert!(changes.ends_with(&[STEP.into(), EDIT.into()]), "{changes:?}");
    }

    /// Wherever it breaks off.
    #[test]
    fn a_broken_object_takes_no_whole_one_along() {
        for (at, _) in STEP.char_indices().skip(1) {
            let half = &STEP[..at];
            for next in [EDIT, STEP] {
                let raw = format!("So.\n<changes>\n{half}\n{next}\n{EDIT}\n</changes>\nGood.");
                let Apart { text, changes } = apart(&raw, false);
                assert_eq!(text, "So.\n\nGood.", "{raw}");
                assert_eq!(changes.get(1..), Some(&[next.to_owned(), EDIT.to_owned()][..]), "{raw}");
            }
            // Nor does it show where the block never ends.
            assert_eq!(read(&format!("So.\n<changes>\n{half}\n\nBye.")).0, "So.\n\nBye.", "{half}");
            assert_eq!(apart(&format!("So.\n<changes>\n{half}"), true), Apart { text: "So.".into(), changes: vec![] }, "{half}");
        }
    }

    /// Wherever the lines of an object end: whole it is one change, and nothing that is there of a broken one shows.
    #[test]
    fn no_piece_of_an_object_is_taken_for_words() {
        let parts =
            ["{", "\"do\"", ":", "\"rename\"", ",", "\"name\"", ":", "\"a } \\\" {\"", ",", "\"later\"", ":", "true", "}"];
        let mut random = Random(42);
        for _ in 0..200 {
            let mut object = String::new();
            for part in parts {
                object.push_str(part);
                object.push_str(random.one_of(&["", "", " ", "\n", "\n  ", "\r\n\t"]));
            }
            let object = object.trim_end();
            for (block, words) in [("So.\n<changes>\n", "So."), ("So.\n```\n<changes>\n```json\n[\n- ", "So.")] {
                let raw = format!("{block}{object}\n\nBye.");
                assert_eq!(apart(&raw, false), Apart { text: format!("{words}\n\nBye."), changes: vec![object.into()] }, "{raw}");
                assert_eq!(apart(&raw, true).text, words, "{raw}");
                for (at, _) in object.char_indices().skip(1) {
                    let raw = format!("{block}{}", &object[..at]);
                    assert_eq!(read(&raw), (words.into(), 1), "{raw}");
                    assert_eq!(apart(&raw, true), Apart { text: words.into(), changes: vec![] }, "{raw}");
                    let raw = format!("{raw}\n\nBye.\n  - a");
                    assert_eq!(read(&raw), (format!("{words}\n\nBye.\n  - a"), 1), "{raw}");
                }
            }
        }
    }

    #[test]
    fn a_block_that_never_ends_reaches_to_its_last_change() {
        for (raw, text, count) in [
            (format!("So.\n\n<changes>\n{EDIT}\n{EDIT}\n\nGood luck.\nBye."), "So.\n\nGood luck.\nBye.", 2),
            (format!("So.\n<changes>\n```json\n[{EDIT},\n{EDIT}\n]\n```\n\n  - a\n  - b"), "So.\n\n  - a\n  - b", 2),
            (format!("<changes>\n{EDIT}, and good luck."), "and good luck.", 1),
            (format!("<changes>{EDIT}\n```\nGood luck with `b`."), "Good luck with `b`.", 1),
            (format!("So.\n<changes>\n{EDIT}\n]\n"), "So.", 1),
            (format!("So.\n<changes>\n{EDIT}\n]"), "So.", 1),
            (format!("So.\n<changes>\n{EDIT}\n</chan"), "So.", 1),
            (format!("So.\n<changes>\n{EDIT}\n{{\"do\":\"rem"), "So.", 2),
            (format!("So.\n<changes>\n{EDIT}\nThen:\n- {{\"do\":\"rem"), "So.\n\nThen:", 2),
            (format!("So.\n<changes>\n{EDIT}\nThen: {{\n\"do\":\n</chan"), "So.\n\nThen:", 2),
            (format!("So.\n<changes>\n{EDIT}\na\n{{\"do\":\nb\n\nc\n{{\nd\n"), "So.\n\na\n\nc\n\nd\n", 3),
            (format!("So.\n<changes>\n- a\n{{\"do\":\n{EDIT}\nBye."), "So.\n\nBye.", 2),
            ("So.\n<changes>\n{\n\"a\": [\n1\n]\n\nBye.".into(), "So.\n\nBye.", 1),
            ("So.\n<changes>\n{\n\"a \\\" b\": 1\n\nBye.".into(), "So.\n\nBye.", 1),
            ("So.\n<changes>\n{\n\"a\": 1\n\n\"b \\\\\" is one.".into(), "So.\n\n\"b \\\\\" is one.", 1),
            ("So.\n<changes>\n{\n\"do\":1\n```\n[[p1|Redis]] is one.".into(), "So.\n\n[[p1|Redis]] is one.", 1),
            ("So.\n<changes>\n{\n\"do\":1\n\n\"Redis\" is one.".into(), "So.\n\n\"Redis\" is one.", 1),
            // Words that begin as a line of JSON does.
            ("So.\n<changes>\n{\"do\":1\n\n\"Latency\": how long it takes.".into(), "So.\n\n\"Latency\": how long it takes.", 1),
            ("So.\n<changes>\n{\"do\":1\n\"Kafka\", \"Redis\" and more.".into(), "So.\n\n\"Kafka\", \"Redis\" and more.", 1),
            ("So.\n<changes>\n{\"do\":1\n\"Fast\": \"5 ms\" or so.".into(), "So.\n\n\"Fast\": \"5 ms\" or so.", 1),
            ("So.\n<changes>\n{\"do\":1\nTimes:\n\"Disk\": 5 ms.".into(), "So.\n\nTimes:\n\"Disk\": 5 ms.", 1),
            ("So.\n<changes>\n{\"do\":1\n\"Disk\": 5 ms.".into(), "So.\n\n\"Disk\": 5 ms.", 1),
            ("So.\n<changes>\n{\"do\":1\n\"Yes\": true for reads.".into(), "So.\n\n\"Yes\": true for reads.", 1),
            ("So.\n<changes>\n{\"do\":1,\n\"n\":-1.5 ,\n\"m\": null\n\"k\":[1\n\nBye.".into(), "So.\n\nBye.", 1),
            ("So.\n<changes>\n{\"do\":1,\n\n\"of\":\"p1\", \"n\":-1,\n\"later\": tru\n\nBye.".into(), "So.\n\nBye.", 1),
            ("So.\n<changes>\n- a\n```\nb\n```\n{\n".into(), "So.\n\n- a\n```\nb\n```", 1),
            ("So.\n<changes>\n- a\n```json\nb\n{\n\nBye.".into(), "So.\n\n- a\n\nBye.", 1),
            ("So.\n<changes>\n- one change on each line".into(), "So.\n\n- one change on each line", 0),
            ("So.\n<changes>\n\n 1. one change\n 2. on each line".into(), "So.\n\n 1. one change\n 2. on each line", 0),
        ] {
            assert_eq!(read(&raw), (text.into(), count), "{raw}");
            // One that broke off may have broken off in the middle of a change.
            let words = if text.starts_with("So.") { "So." } else { "" };
            assert_eq!(apart(&raw, true).text, words, "{raw}");
            assert_eq!(shown([raw.as_str()]).concat(), words, "{raw}");
        }
        // The words of a block that did end are no words of the next one.
        assert_eq!(read("<changes>\n- a\n{\n</changes>\nb\n<changes>\n- c"), ("b\n\n- c".into(), 1));
        assert_eq!(apart(&format!("<changes>\n{EDIT}\n{{\"do\":\"rem"), true).changes, [EDIT], "half a change is none");
    }

    #[test]
    fn a_block_may_hold_its_changes_between_tildes() {
        for (raw, text) in [
            (format!("So.\n\n<changes>\n~~~json\n{EDIT}\n~~~\n</changes>\n\nBye."), "So.\n\nBye."),
            (format!("So.\n<changes>\n\n  ~~~~\n[{EDIT}]\n~~~~\n</changes>"), "So."),
            // One that never ends.
            (format!("So.\n<changes>\n~~~json\n{EDIT}\n~~~\n\nBye."), "So.\n\nBye."),
            ("So.\n<changes>\n~~~json\n{\"do\":\n\nBye.".into(), "So.\n\nBye."),
        ] {
            assert_eq!(read(&raw), (text.into(), 1), "{raw}");
        }
        // Fewer are words, and nothing of them is lost.
        for same in ["~5 ms is long.", "~~Never~~ mind.", "~ a", "~~\na", "5~~~ a"].map(|line| format!("<changes>\n{line}")) {
            let same = same.as_str();
            assert_eq!(read(same), (same.into(), 0));
            assert_eq!(shown([same]).concat(), same);
        }
    }

    #[test]
    fn half_a_beginning_goes_when_the_answer_broke_off_and_stays_when_it_did_not() {
        for (raw, text) in [
            ("So.\n<", "So."),
            ("So.\n\n<chan", "So."),
            ("So.\n- <changes", "So."),
            ("So.\n```json\n<cha", "So."),
            ("So.\n```json\n", "So."),
            ("<changes", ""),
            ("So. **<cha", "So."),
            ("So.\n<changes>", "So."),
            ("So.\n<changes>\n\n-", "So."),
            ("So.\n</changes> <cha", "So."),
        ] {
            assert_eq!(apart(raw, true).text.trim_end(), text, "{raw}");
            assert_eq!(apart(raw, false).text, raw);
        }
        // What only looks like one is the learner's to read.
        for same in ["42", "So.\n1", "So.\n-", "a < b", "a <chart", "```js\nlet a", "Use ", "a **", "The <changes> tag"] {
            assert_eq!(apart(same, true).text, same);
        }
    }

    #[test]
    fn what_may_begin_a_block_waits_and_comes_out_as_soon_as_it_is_none() {
        for (pieces, out) in [
            (&["Use a", " cache", " < 1"][..], &["Use a", " cache", " < 1"][..]),
            (&["<", "3"], &["", "<3"]),
            (&["So.\n<cha", "rts"], &["So.", "\n<charts"]),
            (&["So. <cha", "rts"], &["So. ", "<charts"]),
            (&["So.\n<cha", "nges>\n{\"do\"", ":1}\n</chan", "ges>", "\n\nGood"], &["So.", "", "", "", "\n\nGood"]),
            (&["The <changes>", " ", "tag"], &["The ", "", "<changes> tag"]),
            (&["<changes>\n", "-", "5"], &["", "", "<changes>\n-5"]),
            (&["<changes>\n", "- ", "a\n</changes>", "\nb"], &["", "", "", "b"]),
            (&["<changes>\n", "*", "*b"], &["", "", "<changes>\n**b"]),
            (&["a</changes", ">", " ", "b"], &["a", "", "", "</changes> b"]),
            (&["```", "js\n", "let"], &["", "", "```js\nlet"]),
            (&["```js\na\n", "```", "\nb"], &["```js\na", "\n```", "\nb"]),
            (&["1", "2", " o'clock"], &["", "", "12 o'clock"]),
            (&["-", " ", "a"], &["", "", "- a"]),
            (&["*", "*b**"], &["", "**b**"]),
            (&["a **", "b**", " c"], &["a ", "**b**", " c"]),
            (&["``", "a``"], &["", "``a``"]),
            (&["``", " ", "a"], &["", "`` ", "a"]),
            (&["```\n", "`", "``\n", "b"], &["", "", "```\n```", "\nb"]),
            (&["```\n<changes>\n</changes>\n```js\n", "b"], &["", "```js\nb"]),
            (&["```json\n<changes>\n{}\n</changes>\n", "```", "\nb"], &["", "", "b"]),
        ] {
            assert_eq!(shown(pieces.iter().copied()), out, "{pieces:?}");
        }
    }

    /// Answers put together from words and blocks, so that what has to show of each is known without reading it.
    #[test]
    fn nothing_of_a_block_ever_comes_out_wherever_the_pieces_end() {
        let words = [
            "Use a cache.",
            "a < b, <cha and `<changes>` here",
            "The <changes> tag\n<chart>",
            "<changes> is the tag that I end with.\nIt holds one change on each line.",
            "The </changes> tag, **bold**",
            "- one\n- two\n\n1. three",
            "```js\nif (a < b) {\n\n  c();\n}\n```",
            "<",
            "``x`` and ```y```",
            "caf\u{e9} \u{1f600}",
            "```xml\n<Changes>\n  <Change>a</Change>\n</Changes>\n```",
            "BOB reads `<changes>`\nand\n`<changes>`: {a}\n`<changes>`\nWords",
            "| a | b |\n|-|-|\n| 1 | 2 |",
        ];
        let tags = [
            "<changes>",
            "<changes>",
            "<Changes>",
            "< changes >  ",
            "**<changes>**",
            "> <changes>",
            "+ <changes>",
            "### <changes>",
            "`<changes>",
            "```<changes>",
            "- **<changes>**",
            "2. <changes>",
        ];
        let ends = ["</changes>", "</changes>", "</CHANGES >", "**</changes>**", "> </changes>", "</changes>`"];
        let first =
            [EDIT, "[", "- HIDDEN words", "1) HIDDEN", "```json\nHIDDEN\n```", "`HIDDEN`", "> {\"HIDDEN\":[", "\n \n* HIDDEN"];
        let lines = [
            EDIT,
            r#"- {"do":"rename","of":"p1","name":"HIDDEN </changes>"},"#,
            "HIDDEN words",
            "```\nHIDDEN\n```",
            "",
            "  <changes>HIDDEN",
            "{\"HIDDEN\\\\\":\"\\\"\"} </chan",
            "{\n  \"do\": \"HIDDEN\",\n  \"name\": \"HIDDEN } \\\" </changes> {\"\n}",
            "- {\n\n\"HIDDEN\": {\n\"HIDDEN\": 1 }\n},",
            "> {\n>   \"HIDDEN\": \"HIDDEN\"\n> }",
            "{\n  \"HIDDEN\": \"HIDDEN",
        ];
        let mut random = Random(9);
        for _ in 0..1_000 {
            let mut raw = String::new();
            let mut text = String::new();
            for _ in 0..=random.below(4) {
                let said = random.one_of(&words);
                raw.push_str(said);
                text.push_str(if text.is_empty() { "" } else { "\n\n" });
                text.push_str(said);
                // After words on the same line, or on a line of its own, perhaps with a fence around it.
                let is_beside = !said.ends_with("```") && random.below(4) == 0;
                // In backticks it is one only before an object.
                let is_quoted = random.below(6) == 0;
                let tag = if is_quoted { "`<changes>`" } else { random.one_of(&tags) };
                let fence =
                    if is_beside || tag.starts_with("```") { "" } else { random.one_of(&["", "", "```\n", "````json\n"]) };
                if is_beside {
                    raw.push_str(random.one_of(&[" <changes>\n", " <changes>", " **<changes>**\n", " <changes>\n\n"]));
                    raw.push_str(EDIT);
                    text.push(' ');
                } else {
                    raw.push_str(random.one_of(&["\n", "\n\n", "\n \n"]));
                    raw.push_str(fence);
                    raw.push_str(tag);
                    raw.push('\n');
                    raw.push_str(if is_quoted {
                        random.one_of(&[EDIT, "[\n {\n\"HIDDEN\":1\n}"])
                    } else {
                        random.one_of(&first)
                    });
                }
                for _ in 0..random.below(4) {
                    raw.push('\n');
                    raw.push_str(random.one_of(&lines));
                }
                raw.push_str(random.one_of(&["\n", "\n  "]));
                raw.push_str(random.one_of(&ends));
                raw.push('\n');
                // Each fence that was opened is closed again.
                raw.push_str(if !is_beside && tag.starts_with("```") { "```\n" } else { "" });
                raw.push_str(if fence.is_empty() { "" } else { "`````\n" });
            }
            assert_eq!(read(&raw).0, text, "{raw}");

            let most = 1 + random.below(12);
            let pieces = random.pieces(&raw, most);
            let mut come = String::new();
            for shows in shown(pieces.iter().copied()) {
                come.push_str(&shows);
                assert!(text.starts_with(&come), "{come:?} is not how {text:?} begins: {pieces:?}");
            }
            assert_eq!(come, text, "all of it has come");
        }
    }

    /// Any mixture of signs, however senseless: the pieces make no difference, and what comes is what is kept.
    #[test]
    fn the_borders_of_the_pieces_make_no_difference() {
        let signs = [
            "<",
            "<changes>",
            "<changes>",
            "<changes>\n",
            "<Changes >",
            "</changes>",
            "</changes>\n",
            "< /changes>",
            "<cha",
            "nges>",
            "\n",
            "\n",
            "\r\n",
            " ",
            "- ",
            "1",
            ".",
            ")",
            "*",
            "**",
            ">",
            "#",
            "`",
            "```",
            "```json\n",
            "````",
            "{",
            "}",
            "[",
            "\"",
            "\\",
            "\\\"",
            "`<changes>`\n",
            "{\n",
            "\"do\":",
            "\"a\",\n",
            "\n}\n",
            "a",
            "\u{e9}",
            EDIT,
        ];
        let mut random = Random(24);
        for _ in 0..5_000 {
            let raw: String = (0..random.below(30)).map(|_| random.one_of(&signs)).collect();
            let at_once = shown([raw.as_str()]).concat();
            let most = 1 + random.below(6);
            let pieces = random.pieces(&raw, most);
            assert_eq!(shown(pieces.iter().copied()).concat(), at_once, "{pieces:?}");
            if !raw.to_ascii_lowercase().contains("changes") {
                assert_eq!(apart(&raw, false).text, raw, "nothing in it is a tag");
            }
            for broken_off in [false, true] {
                let kept = apart(&raw, broken_off).text;
                assert!(kept.starts_with(&at_once), "{at_once:?} came of {raw:?}, but {kept:?} is kept");
            }
        }
    }

    /// Reads it in small pieces, and at once. The fastest of three times counts.
    fn is_quick(long: &str) -> bool {
        (0..3).any(|_| {
            let started = std::time::Instant::now();
            let mut spoken = Spoken::default();
            for (at, sign) in long.char_indices() {
                std::hint::black_box(spoken.add(&long[at..at + sign.len_utf8()]));
            }
            std::hint::black_box(apart(long, false));
            started.elapsed().as_secs() < 5
        })
    }

    /// As in `chat.rs`. The text is longer, because copying all that waits at each sign is quadratic too, and fast: at this
    /// length it takes half a minute at least.
    #[test]
    fn a_long_answer_in_small_pieces_takes_no_longer_than_its_length() {
        for sign in [
            " ",
            "\n",
            "<",
            "`",
            "1",
            "> ",
            "** ",
            "```\n",
            "<changes>",
            "<changes>\n",
            "<changes>\n- ",
            "{",
            "\"",
            "</changes>",
            "<changes></changes>\n",
            "`<changes>`\n",
        ] {
            assert!(is_quick(&sign.repeat(1_500_000 / sign.len())), "{sign:?}");
        }
    }

    #[test]
    fn a_long_block_in_small_pieces_takes_no_longer_than_its_length() {
        for lines in [
            "\n",
            "a\n",
            "\"a\":\n",
            "\"a\\",
            "{",
            "{\n",
            "a{\n```\n",
            "{}\n",
            "<changes>\n{\n\"a\":\n",
            "\"a\":\n{\n",
            "\"a\":[\n{\n",
            "[",
            "\"a\":[\n{\"do\":",
            "{\"do\" :",
            ": ",
            "[\n{},\n",
        ] {
            assert!(is_quick(&format!("<changes>\n{{\n{}", lines.repeat(1_500_000 / lines.len()))), "{lines:?}");
        }
    }
}
