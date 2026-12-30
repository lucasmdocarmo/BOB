//! Holds a sample of every command and of every event, and compares them with `tests/contract/samples.ts`, which `tsc` compares with the
//! types of the screens. `BOB_WRITE_CONTRACT=1` writes that file first.

use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;

use bob_core::{
    Aim, Answer, AttemptAt, Board, BoardFile, BoardSave, BoardSummary, ChallengeSummary, Change, ChatMessage, Choice, DeepDive,
    Design, Difficulty, Drawn, Edit, Ended, Going, Group, Heads, IconPack, Link, News, OnConflict, PackAdded, PackIcon, Payer,
    Piece, Proposal, ProposalState, Reason, Role, SaveBoard, Scene, Settings, SignIn, Step, Teaching, Thing, Tie, VersionSummary,
};
use serde::Serialize;
use serde_json::{Value, json};

use super::NAMES;
use super::boards::{AddBoard, OneBoard, OneVersion, RenameBoard, VersionsOf};
use super::challenges::{
    AttemptOf, AttemptShown, FinishQuestion, Guide, GuideStage, MarkSolved, OneChallenge, OpenStage, SaveAnswer, SavedAnswer,
    WriteChallenge,
};
use super::chat::{CHAT_TEXT, ChatOf, ChatText, SettleProposal, StopChat, TeachingOf};
use super::claude::{ClaudePage, OneClaudePage};
use super::packs::OnePack;
use super::settings::ChangeSetting;
use crate::asking::{AboutStage, ChatReply, ClaudeStatus, SendChat, Tested};
use crate::menu::{EDIT, SETTINGS};

fn of<A: Serialize, G: Serialize>(name: &'static str, ask: Vec<A>, gives: Vec<G>) -> (&'static str, Value) {
    (name, json!({ "ask": ask, "gives": gives }))
}

fn design() -> Design {
    let link = |heads| Link {
        id: "c1".into(),
        element: "e4".into(),
        from: "p1".into(),
        to: "b1".into(),
        label: "read".into(),
        heads,
        later: false,
    };
    let piece = |technology: Option<&str>, group: Option<&str>| Piece {
        id: "p1".into(),
        element: "e1".into(),
        label: "Links".into(),
        technology: technology.map(str::to_owned),
        part: "Cache".into(),
        note: String::new(),
        details: technology.map(|_| "held seats".to_owned()).into_iter().collect(),
        group: group.map(str::to_owned),
        comment: technology.map(|_| "may forget it".to_owned()).unwrap_or_default(),
    };
    let (id, element, label) = ("g1".to_string(), "e2".to_string(), "Region".to_string());
    Design {
        pieces: vec![piece(Some("Redis"), Some("g1")), piece(None, None)],
        groups: vec![Group { id, element, label: label.clone(), kind: label, note: String::new(), group: None }],
        drawn: vec![Drawn { id: "b1".into(), element: "e3".into(), shape: "box".into(), label: "Click".into(), group: None }],
        links: [Heads::End, Heads::Start, Heads::Both, Heads::None].map(link).into(),
        selected: vec!["p1".into()],
    }
}

/// Each kind of change, with a reason and without one.
fn edits() -> Vec<Change> {
    let add = |id: &str, name: &str, group: Option<&str>, near: Option<&str>| Edit::Add {
        id: id.into(),
        part: "Kafka".into(),
        kind: "event-log".into(),
        name: name.into(),
        group: group.map(str::to_owned),
        near: near.map(str::to_owned),
    };
    let edits = [
        add("n1", "Clicks", Some("g1"), Some("p1")),
        add("n2", "", None, None),
        Edit::Connect { from: "p1".into(), to: "n1".into(), label: "click".into(), later: true },
        Edit::Remove { of: "c1".into() },
        Edit::Rename { of: "p1".into(), name: "Links".into() },
        Edit::Swap { of: "p1".into(), part: "Valkey".into(), kind: "cache".into() },
        Edit::Write { text: "Clicks: 1,200 a second".into() },
        Edit::Comment { of: "n1".into(), text: "keeps each click".into() },
    ];
    let with = |why: &'static str| move |edit| Change { edit, why: why.into() };
    edits.clone().map(with("It holds the clicks.")).into_iter().chain(edits.map(with(""))).collect()
}

/// A question, two answers that propose nothing, and one for each thing that can become of a proposal, of which the last
/// has nothing that BOB can use. Then a message for each thing that a stage can be asked for, and each verdict of a review.
fn messages() -> Vec<ChatMessage> {
    let message = |role, text: &str, ended| ChatMessage {
        id: "m1".into(),
        role,
        text: text.into(),
        parts: BTreeMap::new(),
        ended,
        stage: None,
        aim: Aim::Ask,
        ready: None,
        odd: false,
        proposal: None,
        state: None,
        created_at: 1000,
    };
    let proposing = |edits, dropped, state| ChatMessage {
        proposal: Some(Proposal { edits, dropped }),
        state: Some(state),
        ..message(Role::Claude, "Put a queue there.", Ended::Whole)
    };
    let about = |aim, ready| ChatMessage {
        stage: Some(4),
        aim,
        ready,
        ..message(Role::Claude, "The way of a post is there.", Ended::Whole)
    };
    let removing = || vec![Change { edit: Edit::Remove { of: "p1".into() }, why: String::new() }];
    let parts = BTreeMap::from([("p1".to_string(), "e1".to_string())]);
    vec![
        message(Role::Learner, "What is slow?", Ended::Whole),
        ChatMessage { parts, ..message(Role::Claude, "Look at [[p1|Links]].", Ended::Cut) },
        message(Role::Claude, "Look at", Ended::Stopped),
        ChatMessage { odd: true, ..message(Role::Claude, "That is not about this design.", Ended::Whole) },
        proposing(edits(), 1, ProposalState::Open),
        proposing(removing(), 0, ProposalState::Applied),
        proposing(removing(), 0, ProposalState::Discarded),
        proposing(vec![], 2, ProposalState::Open),
        about(Aim::Ask, None),
        about(Aim::Review, Some(true)),
        about(Aim::Review, Some(false)),
        about(Aim::Review, None),
        about(Aim::Solve, None),
        about(Aim::Compare, None),
    ]
}

/// A step on the board, one with nothing but what every step has, and one with each kind of scene.
fn teaching(print: Option<&str>) -> Teaching {
    let step =
        |scene| Step { title: "A file has versions".into(), what: "Each save makes one.".into(), scene, ..Step::default() };
    let drawn = Step {
        why: "Somebody wants an older one back.".into(),
        theory: "One to many.".into(),
        if_not: "A save would wipe out the one before.".into(),
        show: vec!["e1".into(), "e3".into(), "e4".into()],
        ..step(None)
    };
    let (from, to) = (|| "File".to_string(), || "Version".to_string());
    let things = |link| Scene::Things { things: vec![Thing { name: from(), fields: vec!["id".into()] }], link };
    let scenes = [
        things(Some(Tie { from: from(), to: to(), words: "has many".into() })),
        things(None),
        Scene::Call { from: from(), to: to(), asks: "POST /uploads".into(), gets: "201, upload id".into() },
        Scene::Flow { from: from(), to: to(), words: "Is chunk 7 missing?".into() },
        Scene::Lines { lines: vec!["100 M changes a day".into(), "/ 86,400 s".into()] },
    ];
    let steps = [drawn, step(None)].into_iter().chain(scenes.map(|scene| step(Some(scene)))).collect();
    Teaching { stage: 6, print: print.map(str::to_owned), steps, made_at: 2000 }
}

fn settings() -> Settings {
    let choices = |id: &str, name: &str| vec![Choice { id: id.into(), name: name.into() }];
    Settings {
        model: "opus".into(),
        effort: "medium".into(),
        language: "en".into(),
        tone: "normal".into(),
        theme: "dark".into(),
        board: "light".into(),
        credits_noted: false,
        models: choices("opus", "Opus"),
        efforts: choices("medium", "Standard"),
        languages: choices("en", "English"),
        tones: choices("normal", "Normal"),
        themes: choices("dark", "Dark"),
        boards: choices("light", "White"),
    }
}

/// The events that Rust sends to the window, with what each carries.
fn events() -> Vec<(&'static str, Value)> {
    vec![
        (EDIT, json!(["undo"])),
        (SETTINGS, json!([()])),
        (CHAT_TEXT, json!([ChatText::of("q1", News::Text("Use ")), ChatText::of("q1", News::Again)])),
    ]
}

fn samples() -> Vec<(&'static str, Value)> {
    let id = || "b1".to_string();
    let file = || BoardFile { file_id: "f1".into(), mime: "image/png".into(), data_url: "data:image/png;base64,AAAA".into() };
    let summary = |deleted_at| BoardSummary {
        id: id(),
        title: "Chat".into(),
        version: 3,
        elements: 2,
        updated_at: 1000,
        deleted_at,
        attempt: None,
    };
    let attempt =
        || BoardSummary { attempt: Some(AttemptAt { title: "Chat system".into(), stage: 3, finished: false }), ..summary(None) };
    let board = || Board { id: id(), title: "Chat".into(), version: 3, scene: "{\"elements\":[]}".into(), files: vec![file()] };
    let save = |on_conflict| SaveBoard {
        id: id(),
        scene: "{\"elements\":[]}".into(),
        base_version: 3,
        new_files: vec![file()],
        on_conflict,
    };
    let version = |reason| VersionSummary { id: "v1".into(), reason, elements: 2, drawn_at: 1000, kept_at: 1600 };
    let azure = |icons, added_at| IconPack { id: "azure".into(), name: "Azure".into(), icons, added_at };
    let one_pack = || OnePack { id: "azure".into() };
    let status = |program: Option<&str>, sign_in, paid_by: Option<Payer>| ClaudeStatus {
        program: program.map(str::to_owned),
        sign_in,
        credits: paid_by.is_some(),
        paid_by,
        requests_today: 3,
        recorded: false,
    };
    let found = |sign_in| status(Some("/opt/homebrew/bin/claude"), Some(sign_in), None);
    let send_chat = |aim: Option<Aim>| SendChat {
        explains: aim == Some(Aim::Ask),
        request_id: "q1".into(),
        board_id: id(),
        text: "What is slow?".into(),
        design: design(),
        about: aim.map(|aim| AboutStage {
            stage: 4,
            aim,
            another: aim == Aim::Solve,
            print: matches!(aim, Aim::Review | Aim::Compare | Aim::Teach).then(|| "4-1a2b3c".into()),
        }),
    };
    let settle = |state| SettleProposal { message_id: "m1".into(), state };
    vec![
        of("boards", vec![()], vec![vec![summary(None), attempt()]]),
        of("add_board", vec![AddBoard { title: "Chat".into() }], vec![summary(None)]),
        of("rename_board", vec![RenameBoard { id: id(), title: "Chat".into() }], vec![()]),
        of("board", vec![OneBoard { id: id() }], vec![board()]),
        of(
            "save_board",
            [OnConflict::Ask, OnConflict::KeepMine, OnConflict::SetAside].map(save).into(),
            vec![
                BoardSave::Saved { version: 4, kept_files: vec!["f1".into()] },
                BoardSave::ChangedElsewhere { version: 4 },
                BoardSave::SetAside { version: 4 },
            ],
        ),
        of(
            "board_versions",
            vec![VersionsOf { board_id: id() }],
            vec![[Reason::Auto, Reason::Shrunk, Reason::Replaced, Reason::SetAside, Reason::BeforeRestore].map(version).to_vec()],
        ),
        of("restore_board_version", vec![OneVersion { board_id: id(), version_id: "v1".into() }], vec![board()]),
        of("trash_board", vec![OneBoard { id: id() }], vec![()]),
        of("trashed_boards", vec![()], vec![vec![summary(Some(2000))]]),
        of("restore_board", vec![OneBoard { id: id() }], vec![()]),
        of("empty_trash", vec![()], vec![2]),
        of("icon_packs", vec![()], vec![vec![azure(581, Some(1000)), azure(0, None)]]),
        of(
            "pack_icons",
            vec![()],
            vec![vec![PackIcon { id: "icon-azure-redis".into(), name: "Redis".into(), svg: "<svg></svg>".into() }]],
        ),
        of(
            "add_icon_pack",
            vec![()],
            vec![Some(PackAdded { pack: azure(581, Some(1000)), skipped: vec!["Batch AI".into()] }), None],
        ),
        of("remove_icon_pack", vec![one_pack()], vec![()]),
        of("open_pack_page", vec![one_pack()], vec![()]),
        of(
            "claude_status",
            vec![()],
            vec![
                found(SignIn::Plan { plan: "Max".into() }),
                found(SignIn::SignedOut),
                found(SignIn::NotAPlan),
                found(SignIn::KeyBeside),
                found(SignIn::Unknown),
                status(None, None, Some(Payer::Credits)),
                status(None, None, Some(Payer::Key)),
                status(None, None, Some(Payer::Unseen)),
                // BOB Dev, which plays recordings.
                ClaudeStatus { recorded: true, ..found(SignIn::Plan { plan: "Max".into() }) },
            ],
        ),
        of("retry_claude", vec![()], vec![found(SignIn::Plan { plan: "Max".into() })]),
        of(
            "test_claude",
            vec![()],
            [(Some("claude-sonnet-5-6".to_string()), true), (None, false)]
                .map(|(model, plan_confirmed)| Tested {
                    text: "Yes, I am here.".into(),
                    model,
                    checked_ms: 400,
                    answered_ms: 4200,
                    plan_confirmed,
                })
                .into(),
        ),
        of("open_claude_page", [ClaudePage::Install, ClaudePage::Usage].map(|page| OneClaudePage { page }).into(), vec![()]),
        of("settings", vec![()], vec![settings()]),
        of("change_setting", vec![ChangeSetting { key: "model".into(), value: "sonnet".into() }], vec![settings()]),
        of("chat", vec![ChatOf { board_id: id() }], vec![messages()]),
        of("clear_chat", vec![ChatOf { board_id: id() }], vec![()]),
        of(
            "send_chat",
            [None, Some(Aim::Ask), Some(Aim::Review), Some(Aim::Solve), Some(Aim::Compare), Some(Aim::Teach)]
                .map(send_chat)
                .into(),
            vec![
                ChatReply { messages: messages(), left_out: 2, taught: false },
                ChatReply { messages: messages(), left_out: 0, taught: true },
                ChatReply { messages: vec![], left_out: 0, taught: false },
            ],
        ),
        of("stop_chat", vec![StopChat { request_id: "q1".into() }], vec![()]),
        of("settle_proposal", [ProposalState::Applied, ProposalState::Discarded].map(settle).into(), vec![()]),
        of(
            "teaching",
            vec![TeachingOf { board_id: id(), stage: 6 }],
            vec![Some(teaching(Some("6-1a2b3c"))), Some(teaching(None)), None],
        ),
    ]
    .into_iter()
    .chain(of_questions())
    .collect()
}

/// The samples of the commands of the questions.
fn of_questions() -> Vec<(&'static str, Value)> {
    let board_id = || "b1".to_string();
    let one = || AttemptOf { board_id: board_id() };
    let listed = |own, going| ChallengeSummary {
        id: "url-shortener".into(),
        title: "URL shortener".into(),
        difficulty: Difficulty::Easy,
        brief: "Design short links.".into(),
        own,
        going,
    };
    let board = BoardSummary {
        id: board_id(),
        title: "URL shortener".into(),
        version: 0,
        elements: 0,
        updated_at: 1000,
        deleted_at: None,
        attempt: Some(AttemptAt { title: "URL shortener".into(), stage: 1, finished: false }),
    };
    let attempt = |finished_at, compared: Option<&str>| AttemptShown {
        board_id: board_id(),
        question: "url-shortener".into(),
        title: "URL shortener".into(),
        difficulty: Difficulty::Medium,
        brief: "Design short links.".into(),
        questions: vec!["What must it do?".into()],
        stage: 1,
        answers: [(None, false, None), (Some(true), true, Some("1-1a2b3c")), (Some(false), false, None)]
            .map(|(ready, solved, judged)| Answer {
                text: "Short links".into(),
                version: 1,
                ready,
                solved,
                judged: judged.map(str::to_owned),
            })
            .into(),
        finished_at,
        compared: compared.map(str::to_owned),
    };
    let guide = Guide {
        stages: vec![GuideStage { covers: vec!["Reads outnumber writes".into()], mistakes: vec!["No numbers".into()] }],
        deep_dives: vec![DeepDive { title: "Keys".into(), covers: vec!["No two links alike".into()] }],
    };
    let going = |finished| Some(Going { board_id: board_id(), stage: 3, finished });
    vec![
        of("challenges", vec![()], vec![vec![listed(false, going(false)), listed(false, going(true)), listed(true, None)]]),
        of("start_challenge", vec![OneChallenge { id: "url-shortener".into() }], vec![board]),
        of("attempt", vec![one()], vec![Some(attempt(None, None)), Some(attempt(Some(2000), Some("9-1a2b3c"))), None]),
        of("open_stage", vec![OpenStage { board_id: board_id(), stage: 3 }], vec![()]),
        of("mark_solved", vec![MarkSolved { board_id: board_id(), stage: 3 }], vec![()]),
        of("finish_question", [true, false].map(|finished| FinishQuestion { board_id: board_id(), finished }).into(), vec![()]),
        of(
            "save_answer",
            vec![SaveAnswer { board_id: board_id(), stage: 2, text: "40 a second".into(), base_version: 0 }],
            vec![SavedAnswer { version: 1 }],
        ),
        of("marking_guide", vec![one()], vec![guide]),
        of(
            "write_challenge",
            vec![WriteChallenge { request_id: "w1".into(), question: "A parking garage".into() }],
            vec![Some(listed(true, None)), None],
        ),
        of("remove_challenge", vec![OneChallenge { id: "c1".into() }], vec![()]),
    ]
}

fn text() -> String {
    let mut text = String::from(
        "// Written by `npm run contract` from the Rust types. Do not edit.\nimport type { EventSamples, Samples } from \"../../src/api/commands.ts\";\n",
    );
    for (head, all) in [("samples: Samples", samples()), ("events: EventSamples", events())] {
        text.push_str(&format!("\nexport const {head} = {{\n"));
        for (name, sample) in all {
            let sample = serde_json::to_string_pretty(&sample).unwrap().replace('\n', "\n  ");
            let name = if name.contains('-') { format!("\"{name}\"") } else { name.into() };
            text.push_str(&format!("  {name}: {sample},\n"));
        }
        text.push_str("};\n");
    }
    text
}

#[test]
fn every_command_has_a_sample_and_the_screens_have_seen_them() {
    let sampled: Vec<_> = samples().into_iter().map(|(name, _)| name).collect();
    assert_eq!(sampled, NAMES);
    let file = Path::new(env!("CARGO_MANIFEST_DIR")).join("../tests/contract/samples.ts");
    if std::env::var_os("BOB_WRITE_CONTRACT").is_some_and(|v| v == "1") {
        std::fs::create_dir_all(file.parent().unwrap()).unwrap();
        std::fs::write(&file, text()).unwrap();
    }
    assert_eq!(std::fs::read_to_string(&file).unwrap_or_default(), text(), "run `npm run contract`");
}

/// The types above do not hold a listener against the name of its event, and Tauri says nothing when nobody listens.
#[test]
fn the_page_listens_for_every_event_that_it_is_sent() {
    let listeners = [
        (EDIT, "src/main.tsx", "listen<string>"),
        (SETTINGS, "src/settings/listen.ts", "listen"),
        (CHAT_TEXT, "src/chat/useChat.ts", "listen<ChatText>"),
    ];
    assert_eq!(listeners.map(|(event, ..)| event).to_vec(), events().into_iter().map(|(event, _)| event).collect::<Vec<_>>());
    for (event, file, listen) in listeners {
        let page = std::fs::read_to_string(Path::new(env!("CARGO_MANIFEST_DIR")).join("..").join(file)).unwrap_or_default();
        let listener = format!("{listen}(\"{event}\"");
        assert!(page.contains(&listener), "nobody hears \"{event}\": there is no `{listener}` in {file}");
    }
}

#[test]
fn no_name_is_listed_twice() {
    assert_eq!(NAMES.iter().collect::<BTreeSet<_>>().len(), NAMES.len());
}
