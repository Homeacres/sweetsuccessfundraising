import { ConfirmRequestForm } from "@/components/ConfirmRequestForm";
import { CopyLink } from "@/components/CopyLink";
import { ParticipantNameFields } from "@/components/ParticipantNameFields";
import { TeamBadge } from "@/components/TeamBadge";
import { confirmSuccessCopy } from "@/lib/confirm-copy";
import { LEADERBOARD_OPT_IN_LABEL, requestTurnaroundText } from "@/lib/launch";
import { starSellerLine } from "@/lib/standings";

export type WindowChoice = { id: string; label: string };

export type ConfirmDetails = {
  team: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  sport: string;
  city: string;
  postal: string;
  province: string;
  howHeard: string;
  participants: number;
  goal: number;
};

export function StartRequestForm(props: {
  details: ConfirmDetails;
  windows: WindowChoice[];
  token: string;
  already?: boolean;
  customizeHref?: string;
}) {
  const details = props.details;
  if (props.already) {
    const copy = confirmSuccessCopy(details.team, requestTurnaroundText());
    return (
      <main className="page wrap">
        <div className="card" style={{ maxWidth: 640 }}>
          <h1>{copy.heading}</h1>
          <p>{copy.body}</p>
          {props.customizeHref ? <p><a className="btn btn-navy" href={props.customizeHref}>Name your candy</a></p> : null}
        </div>
      </main>
    );
  }
  return (
    <main className="page wrap">
      <ConfirmRequestForm details={details} windows={props.windows} token={props.token} />
    </main>
  );
}

export function PickWindowForm(props: { team: string; windows: WindowChoice[]; token: string }) {
  return (
    <main className="page wrap">
      <div className="card" style={{ maxWidth: 560 }}>
        <h1>Pick another window</h1>
        <p>None of the offered windows worked for {props.team}. Choose another open slot, or park the request.</p>
        <form method="post" action="/api/o/window">
          <input type="hidden" name="token" value={props.token} />
          <label htmlFor="windowId">Open windows</label>
          <select id="windowId" name="windowId" required defaultValue="">
            <option value="" disabled>Select a window</option>
            {props.windows.map((window) => <option key={window.id} value={window.id}>{window.label}</option>)}
          </select>
          <button className="btn btn-navy" type="submit" name="choice" value="resubmit" style={{ marginTop: 16 }}>Send this window for review</button>
        </form>
        <form method="post" action="/api/o/window" style={{ marginTop: 12 }}>
          <input type="hidden" name="token" value={props.token} />
          <button className="btn btn-ghost" type="submit" name="choice" value="waitlist">Join the waitlist</button>
        </form>
        <form method="post" action="/api/o/window">
          <input type="hidden" name="token" value={props.token} />
          <button className="btn btn-ghost" type="submit" name="choice" value="not_this_season">Not right now</button>
        </form>
      </div>
    </main>
  );
}

export function AcceptWindow(props: { team: string; windowLabel: string; token: string }) {
  return (
    <main className="page wrap">
      <div className="card" style={{ maxWidth: 560 }}>
        <h1>Confirm {props.windowLabel}</h1>
        <p>If {props.windowLabel} works for {props.team}, confirm it below. That approves your fundraiser. Nothing goes on sale before your start date.</p>
        <p>After you confirm, we'll take you to your team dashboard.</p>
        <form method="post" action="/api/o/window">
          <input type="hidden" name="token" value={props.token} />
          <button className="btn btn-navy" type="submit" name="choice" value="accept">Confirm {props.windowLabel}</button>
        </form>
      </div>
    </main>
  );
}

export function ApprovedWindow(props: { team: string; windowLabel: string; customizeHref: string; dashboardHref: string }) {
  return (
    <main className="page wrap">
      <div className="card" style={{ maxWidth: 560 }}>
        <h1>{props.team} is approved</h1>
        <p>Your fundraiser is confirmed for {props.windowLabel}. Nothing goes on sale before your start date.</p>
        <p>Next, name the candy and make the team badge. Then share participant links.</p>
        <p><a className="btn btn-navy" href={props.customizeHref}>Name your candy</a></p>
        <p><a href={props.dashboardHref}>Open your team dashboard</a></p>
      </div>
    </main>
  );
}

export const PARENT_OPT_IN_LABEL = LEADERBOARD_OPT_IN_LABEL;

export function ParentSignupDone(props: {
  team: string;
  links: { name: string; href: string }[];
}) {
  return (
    <main className="page wrap">
      <h1>You're signed up</h1>
      <p className="sub">{props.team}. Share this participant's link.</p>
      {props.links.map((item) => (
        <CopyLink key={item.href} label={item.name} href={item.href} />
      ))}
    </main>
  );
}

export function ParentSignupForm(props: { team: string; token: string; badgePreview?: string | null; candyNames?: string[] }) {
  return (
    <main className="page wrap">
      <h1>Sign up your participant</h1>
      <TeamBadge name={props.team} preview={props.badgePreview} />
      {props.candyNames && props.candyNames.length > 0 ? <p>{props.candyNames.join(" · ")}</p> : null}
      <p className="sub">Register one participant for {props.team}.</p>
      <form method="post" action="/api/p/join" className="panel">
        <input type="hidden" name="token" value={props.token} />
        <label htmlFor="parentFirst">Your first name</label>
        <input id="parentFirst" name="parentFirst" required />
        <label htmlFor="parentLast">Your last name</label>
        <input id="parentLast" name="parentLast" required />
        <label htmlFor="email">Email</label>
        <input id="email" name="email" type="email" required />
        <label htmlFor="phone">Phone <span className="fine">(optional)</span></label>
        <input id="phone" name="phone" type="tel" />
        <ParticipantNameFields />
        <label className="check">
          <input type="checkbox" name="leaderboard" />
          <span>{PARENT_OPT_IN_LABEL}</span>
        </label>
        <label className="check">
          <input type="checkbox" name="consent" required />
          <span>I agree to be contacted about this fundraiser. I can unsubscribe at any time.</span>
        </label>
        <button className="btn btn-navy" type="submit">Sign up</button>
      </form>
    </main>
  );
}

export function TeamDashboardView(props: {
  team: string;
  phase: "before" | "open" | "after";
  startLabel: string;
  endLabel: string;
  progress: string;
  periodStars: string[];
  overallStars: string[];
  roster: { name: string; href: string }[];
  customizeHref?: string;
  badgePreview?: string | null;
  candyNames?: string[];
}) {
  const period = starSellerLine("Star sellers since our last update", props.periodStars);
  const overall = starSellerLine("Top sellers so far", props.overallStars);
  const stages = [
    { id: "setup", label: "Setup", state: props.phase === "before" ? "Now" : "Done" },
    { id: "selling", label: "Selling", state: props.phase === "open" ? "Now" : props.phase === "after" ? "Done" : "Coming" },
    { id: "close", label: "Order close", state: "Coming" },
    { id: "delivery", label: "Delivery", state: "Coming" },
    { id: "payout", label: "Payout", state: "Coming" },
  ];
  return (
    <main className="page wrap">
      <p className="kicker">Team dashboard</p>
      <h1>{props.team}</h1>
      <TeamBadge name={props.team} preview={props.badgePreview} />
      {props.candyNames && props.candyNames.length > 0 ? <p>{props.candyNames.join(" · ")}</p> : null}
      {props.customizeHref ? <p><a className="btn btn-navy" href={props.customizeHref}>Name your candy and badge</a></p> : null}
      <p>{props.startLabel} to {props.endLabel}</p>
      <p>{props.phase === "open" || props.phase === "after" ? props.progress : "Selling has not started."}</p>
      <ul className="prices">
        {stages.map((stage) => <li key={stage.id}><strong>{stage.label}</strong> · {stage.state}</li>)}
      </ul>
      {props.phase === "after" ? <p>The whole order is delivered to the organizer.</p> : null}
      {period ? <p>{period}</p> : null}
      {overall ? <p>{overall}</p> : null}
      <h2>Roster</h2>
      {props.roster.length === 0 ? <p>No participants yet.</p> : props.roster.map((person) => (
        <p key={person.href}><a href={person.href}>{person.name}</a></p>
      ))}
    </main>
  );
}

export function StartsOn(props: { team: string; dateLabel: string }) {
  return (
    <main className="page wrap">
      <h1>{props.team}</h1>
      <p>This fundraiser starts on {props.dateLabel}.</p>
    </main>
  );
}

export function ReviewQueue(props: {
  rows: { id: string; name: string; team: string; windowLabel: string; participants: number; goal: string }[];
  windows: WindowChoice[];
}) {
  return (
    <main className="page wrap">
      <h1>Review queue</h1>
      {props.rows.length === 0 ? <p>No requests waiting.</p> : (
        <div className="table-wrap panel">
          <table>
            <thead><tr><th>Name</th><th>Team</th><th>Window</th><th>Participants</th><th>Goal</th><th></th></tr></thead>
            <tbody>
              {props.rows.map((row) => (
                <tr key={row.id}>
                  <td>{row.name}</td>
                  <td>{row.team}</td>
                  <td>{row.windowLabel}</td>
                  <td>{row.participants}</td>
                  <td>{row.goal}</td>
                  <td>
                    <form method="post" action={`/api/admin/reviews/${row.id}/approve`}>
                      <button className="btn btn-navy" type="submit">Approve</button>
                    </form>
                    <form method="post" action={`/api/admin/reviews/${row.id}/alternate`}>
                      <label htmlFor={`alt-${row.id}`}>Alternate window</label>
                      <select id={`alt-${row.id}`} name="windowId" required defaultValue="">
                        <option value="" disabled>Select</option>
                        {props.windows.map((window) => <option key={window.id} value={window.id}>{window.label}</option>)}
                      </select>
                      <button className="btn btn-ghost" type="submit">Offer alternate</button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
