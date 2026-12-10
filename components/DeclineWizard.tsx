"use client";

import { useState } from "react";
import { DECLINE_REASONS, DECLINE_REASON_LABELS, declineEmail, type DeclineReason } from "@/lib/decline-email";

const NOTE_LIMIT = 500;

export function DeclineWizard({
  organizerId,
  firstName,
  groupName,
  waitlistUrl,
  replyTo,
  previewInbox,
}: {
  organizerId: string;
  firstName: string;
  groupName: string;
  waitlistUrl: string;
  replyTo: string;
  previewInbox: string | null;
}) {
  const [reason, setReason] = useState<DeclineReason | "">("");
  const [note, setNote] = useState("");
  const [step, setStep] = useState<"choose" | "preview">("choose");
  const [error, setError] = useState("");

  function next() {
    if (!reason) {
      setError("Choose a reason.");
      return;
    }
    if (reason === "other" && !note.trim()) {
      setError("A note is required when the reason is Other.");
      return;
    }
    if ([...note.trim()].length > NOTE_LIMIT) {
      setError("The note has to be 500 characters or fewer.");
      return;
    }
    setError("");
    setStep("preview");
  }

  const mail = reason
    ? declineEmail({
        firstName,
        groupName,
        reason,
        note: reason === "other" ? note.trim() : null,
        waitlistUrl,
        replyTo,
      })
    : null;

  if (step === "preview" && mail) {
    return (
      <section className="panel">
        <h2>Email preview</h2>
        <p className="kicker">Subject</p>
        <p className="email-subject">{mail.subject}</p>
        <p className="kicker">Reply-To</p>
        <p>{replyTo}</p>
        <pre className="email-sheet">{mail.text}</pre>
        {previewInbox ? <p className="muted">Preview delivery goes to {previewInbox}.</p> : null}
        <div className="decline-actions">
          <form action={`/api/admin/applications/${organizerId}/decline`} method="post">
            <input type="hidden" name="reason" value={reason} />
            <input type="hidden" name="note" value={reason === "other" ? note.trim() : ""} />
            <button className="btn btn-navy" type="submit">Confirm &amp; send</button>
          </form>
          <button className="btn btn-ghost" type="button" onClick={() => setStep("choose")}>Back</button>
        </div>
      </section>
    );
  }

  return (
    <section className="panel">
      <h2>Why are you declining?</h2>
      {error ? <p className="alert error" role="alert">{error}</p> : null}
      <fieldset className="decline-reasons">
        <legend className="plain-label">Reason</legend>
        {DECLINE_REASONS.map((id) => (
          <label key={id} className="ship-choice">
            <input
              type="radio"
              name="reason-choice"
              value={id}
              checked={reason === id}
              onChange={() => setReason(id)}
            />
            {DECLINE_REASON_LABELS[id]}
          </label>
        ))}
      </fieldset>
      <label className="plain-label" htmlFor="decline-note">Sent to the organizer as written</label>
      <textarea
        id="decline-note"
        value={note}
        maxLength={NOTE_LIMIT}
        onChange={(event) => setNote(event.target.value.slice(0, NOTE_LIMIT))}
        required={reason === "other"}
      />
      <p className="char-count" aria-live="polite">{note.length} / {NOTE_LIMIT}</p>
      <p className="muted">Required when the reason is Other. For the other reasons, this note is not sent.</p>
      <div className="decline-actions">
        <button className="btn btn-navy" type="button" onClick={next}>Next</button>
      </div>
    </section>
  );
}
