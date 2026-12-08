"use client";

import { useEffect, useState } from "react";

function parentName(): { first: string; last: string } {
  const first = (document.getElementById("parentFirst") as HTMLInputElement | null)?.value ?? "";
  const last = (document.getElementById("parentLast") as HTMLInputElement | null)?.value ?? "";
  return { first: first.slice(0, 40), last: last.trim().slice(0, 1) };
}

/** Copies the parent name into the participant fields while the box is ticked. */
export function ParticipantNameFields() {
  const [same, setSame] = useState(false);
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");

  useEffect(() => {
    if (!same) return;
    const copy = () => {
      const name = parentName();
      setFirst(name.first);
      setLast(name.last);
    };
    copy();
    const parentFirst = document.getElementById("parentFirst");
    const parentLast = document.getElementById("parentLast");
    parentFirst?.addEventListener("input", copy);
    parentLast?.addEventListener("input", copy);
    return () => {
      parentFirst?.removeEventListener("input", copy);
      parentLast?.removeEventListener("input", copy);
    };
  }, [same]);

  return (
    <>
      <label className="check">
        <input
          type="checkbox"
          checked={same}
          onChange={(event) => {
            const next = event.target.checked;
            setSame(next);
            if (next) {
              const name = parentName();
              setFirst(name.first);
              setLast(name.last);
            }
          }}
        />
        <span>Same as parent</span>
      </label>
      <label htmlFor="childFirst">Participant first name</label>
      <input
        id="childFirst"
        name="childFirst"
        required
        maxLength={40}
        value={first}
        readOnly={same}
        className={same ? "participant-locked" : undefined}
        onChange={(event) => setFirst(event.target.value)}
      />
      <label htmlFor="childLast">Participant last initial</label>
      <input
        id="childLast"
        name="childLast"
        required
        maxLength={20}
        value={last}
        readOnly={same}
        className={same ? "participant-locked" : undefined}
        onChange={(event) => setLast(event.target.value)}
      />
    </>
  );
}
