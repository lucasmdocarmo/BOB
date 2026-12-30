// A choice of a design as a card: the options by type, and what each means for this job. Closed it is one line.
import { useState, type ReactNode } from "react";
import { entry } from "../catalogue/catalogue.ts";
import type { Card, Option, Sketch } from "./lesson.ts";
import { List, Says } from "./words.tsx";

export const FITS: Readonly<Record<Option["fit"], string>> = { fits: "Fits", price: "Works, at a price", no: "Not here" };

function OptionOf({ option: { type, fit, why, take, leave, sketch }, onShow }: { option: Option; onShow: (sketch: Sketch) => void }): ReactNode {
  return (
    <li className="option" data-fit={fit}>
      <h4>
        {entry(type)?.name ?? type} <b className="fit">{FITS[fit]}</b>
      </h4>
      <p>{why}</p>
      {take.length > 0 && (
        <p>
          <b>Take</b> {take.map((id) => entry(id)?.name ?? id).join(", ")}
        </p>
      )}
      {leave && (
        <p>
          <b>Leave</b> {leave.product}: {leave.why}
        </p>
      )}
      {sketch && (
        <button type="button" className="btn" onClick={() => onShow(sketch)}>
          Show its drawing
        </button>
      )}
    </li>
  );
}

/** BOB opens no page: the address can be copied. */
function Address({ page }: { page: string }): ReactNode {
  const [says, setSays] = useState("Copy");
  const copy = () =>
    navigator.clipboard.writeText(page).then(
      () => setSays("Copied"),
      () => setSays("Select it to copy"),
    );
  return (
    <>
      <span className="address">{page}</span>{" "}
      <button type="button" className="btn quiet" onClick={() => void copy()}>
        {says}
      </button>
    </>
  );
}

export function CardOf({ card, onShow }: { card: Card; onShow: (sketch: Sketch) => void }): ReactNode {
  const { job, decides, options, switchWhen, interview, sources } = card;
  return (
    <details className="option-card">
      <summary>
        <span className="soft">Choice</span> {job}
      </summary>
      <Says title="What decides it here">
        <List lines={decides} />
      </Says>
      <ul className="options">
        {options.map((option) => (
          <OptionOf key={option.type} option={option} onShow={onShow} />
        ))}
      </ul>
      <Says title="When I would switch">{switchWhen}</Says>
      <Says title="To say">{interview}</Says>
      <Says title="Where this comes from">
        <ul className="sources">
          {sources.map(({ says, page, read }) => (
            <li key={says}>
              {says} <span className="soft">Read on {read}.</span> <Address page={page} />
            </li>
          ))}
        </ul>
      </Says>
    </details>
  );
}
