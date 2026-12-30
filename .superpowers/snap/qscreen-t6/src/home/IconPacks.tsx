import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { packs } from "../api/packs.ts";
import { call, errorText } from "../api/tauri.ts";
import type { IconPack } from "../api/types.ts";
import { ConfirmButton } from "../ui/ConfirmButton.tsx";
import { packWork } from "./packWork.ts";
import { packLine, packToGet } from "./packWords.ts";

const work = packWork({
  add: () => call("add_icon_pack"),
  remove: (id) => call("remove_icon_pack", { id }),
  page: (id) => call("open_pack_page", { id }),
  load: () => packs.load(),
});

/** The vendors' icon packs: which are there, adding one and removing one. */
export function IconPacks() {
  const { busy, said, failed, changes } = useSyncExternalStore(work.subscribe, work.state);
  const [list, setList] = useState<IconPack[] | null>(null);
  const [unlisted, setUnlisted] = useState("");
  /** Why the icons could not be read the last time, or nothing. */
  const [unread, setUnread] = useState("");
  // Folded like the Trash, but not over something that is on its way, nor over something there is to say.
  const [open, setOpen] = useState(() => busy !== null || said !== "" || failed !== "");
  const section = useRef<HTMLElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  // A change asked for here by something that had the focus, which is to be looked after when the change ends.
  const asked = useRef<"add" | "remove" | null>(null);

  // What there is to say can come after the section was folded again.
  useEffect(() => {
    if (said !== "" || failed !== "") setOpen(true);
  }, [said, failed]);

  useEffect(() => {
    let old = false;
    void call("icon_packs").then(
      (all) => {
        if (old) return;
        setList(all);
        setUnlisted("");
      },
      (e) => {
        if (old) return;
        setUnlisted(errorText(e));
        setOpen(true);
      },
    );
    // The reading that began when BOB started can still be on its way.
    void packs.ready().then(() => {
      if (old) return;
      const why = packs.failure();
      setUnread(why === null ? "" : errorText(why));
      if (why !== null) setOpen(true);
    });
    return () => {
      old = true;
    };
  }, [changes]);

  // The button that was pressed is disabled meanwhile, and a removed pack's is gone: the focus can be left nowhere.
  useEffect(() => {
    const what = asked.current;
    if (busy !== null || !what) return;
    asked.current = null;
    const at = document.activeElement;
    // After adding, whoever went on to another button stays there.
    if (!at || at === document.body || (what === "remove" && section.current?.contains(at))) addButton.current?.focus();
  }, [busy]);

  const start = (what: "add" | "remove", change: () => Promise<void>) => {
    // In WebKit a click gives a button no focus: then there is none to keep, and moving it would move the page.
    asked.current = document.activeElement === document.body ? null : what;
    void change();
  };

  if (!list && !unlisted && !unread) return null;
  const now = new Date();
  return (
    <section className="packs" ref={section}>
      <p>
        <button type="button" className="btn quiet" aria-expanded={open} onClick={() => setOpen(!open)}>
          Icon packs{list && ` (${list.filter((p) => p.added_at !== null).length})`}
        </button>
      </p>
      {open && (
        <>
          <p className="soft">
            Get a pack from its maker's page, then add what you downloaded: the zip, or the folder if your browser has unpacked it.
            The icons belong to their makers. They stay on this Mac.
          </p>
          {[...new Set([unlisted, unread, failed])].filter(Boolean).map((why) => (
            <p className="error" role="alert" key={why}>
              {why}
            </p>
          ))}
          {list && (
            <ul className="rows">
              {list.map((p) => (
                <li className="row" key={p.id}>
                  <span className="title">{p.name}</span>
                  <small>
                    {packLine(p, now)}
                    {p.added_at === null && packToGet(p.id) && `. ${packToGet(p.id)}`}
                  </small>
                  <span className="acts">
                    <button type="button" className="btn quiet" onClick={() => void work.openPage(p.id)}>
                      Open page <span className="unseen">for {p.name}</span>
                    </button>
                    {p.added_at !== null && (
                      <ConfirmButton
                        className="btn quiet"
                        confirm={
                          <>
                            Click again to remove it<span className="unseen">: {p.name}</span>
                          </>
                        }
                        disabled={busy !== null}
                        onConfirm={() => start("remove", () => work.remove(p))}
                      >
                        Remove <span className="unseen">{p.name}</span>
                      </ConfirmButton>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="add">
            <button
              ref={addButton}
              type="button"
              className="btn"
              disabled={busy !== null}
              onClick={() => start("add", work.add)}
              onKeyDown={(e) => {
                // The press that removed a pack brings the focus here, and its repeats would open the picker.
                if (e.repeat && e.key === "Enter") e.preventDefault();
              }}
            >
              {busy === "add" ? "Reading the pack" : "Add icon pack"}
            </button>
            {/* There before it has words, or a screen reader may not say them. */}
            <span role="status">{said}</span>
          </p>
        </>
      )}
    </section>
  );
}
