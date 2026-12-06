"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { brandInText } from "@/lib/badge/brand-names";
import { drawBadge, type BadgeFonts } from "@/lib/badge/draw";
import { applyLogoPalette, coloursFromLogoUrl, readableLogoCombo } from "@/lib/badge/logo-colours";
import { BADGE_IDEAS } from "@/lib/badge/ideas";
import { BADGE_COPY, FLAVOUR_LABELS, GROUP_TYPES, type GroupTypeId } from "@/lib/badge/copy";
import {
  BADGE_PREVIEW_PX,
  BADGE_SHEET_PX,
  EMPTY_DESIGN,
  FLAVOUR_IDS,
  NAME_MAX,
  PREVIEW_FILENAME,
  PRINT_FILENAME,
  applyIdea,
  dataUrlLooksLikePngOrJpeg,
  issuesForLock,
  lockedRing,
  logoFileAllowed,
  printableDesign,
  type BadgeDesign,
  type BadgeIssue,
} from "@/lib/badge/spec";

type ColourTarget = "background" | "accent" | "text";
type LogoChoice = "upload" | "website";
type LogoHit = { source: "og" | "icon" | "img"; dataUrl: string };

function readFonts(): BadgeFonts {
  const root = getComputedStyle(document.documentElement);
  return {
    display: root.getPropertyValue("--font-condensed").trim(),
    text: root.getPropertyValue("--font-barlow").trim(),
  };
}

function issueMessage(issue: BadgeIssue): string {
  if (issue === "flavour") return BADGE_COPY.needFlavour;
  if (issue === "fundraiser_empty") return BADGE_COPY.needFundraiser;
  if (issue === "fundraiser_long" || issue === "group_long") return BADGE_COPY.nameTooLong;
  if (issue === "fundraiser_brand" || issue === "group_brand") return BADGE_COPY.brandBlocked;
  return BADGE_COPY.needRights;
}

function logoAlt(source: LogoHit["source"]): string {
  if (source === "og") return BADGE_COPY.logoAltOg;
  if (source === "img") return BADGE_COPY.logoAltImg;
  return BADGE_COPY.logoAltIcon;
}

export function BadgeBuilder() {
  const [design, setDesign] = useState<BadgeDesign>(EMPTY_DESIGN);
  const [rights, setRights] = useState(false);
  const [logoChoice, setLogoChoice] = useState<LogoChoice>("upload");
  const [website, setWebsite] = useState("");
  const [lookupNote, setLookupNote] = useState("");
  const [lookupBusy, setLookupBusy] = useState(false);
  const [candidates, setCandidates] = useState<LogoHit[]>([]);
  const [suggested, setSuggested] = useState<string[]>([]);
  const [logoColours, setLogoColours] = useState<string[]>([]);
  const [colourTarget, setColourTarget] = useState<ColourTarget>("background");
  const [fileNote, setFileNote] = useState("");
  const [ideasOpen, setIdeasOpen] = useState(false);
  const [groupType, setGroupType] = useState<GroupTypeId>("dance");
  const [nameOrder, setNameOrder] = useState<string[]>([...BADGE_IDEAS.dance.names]);
  const [nameIndex, setNameIndex] = useState(0);
  const [moodIndex, setMoodIndex] = useState(0);
  const [issues, setIssues] = useState<BadgeIssue[]>([]);
  const [locked, setLocked] = useState(false);
  const [locking, setLocking] = useState(false);
  const [lockNote, setLockNote] = useState("");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [printUrl, setPrintUrl] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const designRef = useRef(design);
  const lockedRef = useRef(locked);
  const tokenRef = useRef(0);
  designRef.current = design;
  lockedRef.current = locked;

  const redraw = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const token = ++tokenRef.current;
    const snapshot = designRef.current;
    const showGuides = !lockedRef.current;
    const width = canvas.clientWidth || 320;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const sheet = Math.max(280, Math.round(width * dpr));
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    if (canvas.width !== sheet || canvas.height !== sheet) {
      canvas.width = sheet;
      canvas.height = sheet;
    }
    await document.fonts.ready;
    if (token !== tokenRef.current) return;
    const fonts = readFonts();
    const family = fonts.display.replace(/["']/g, "");
    if (family) {
      try { await document.fonts.load(`800 64px "${family}"`); } catch { /* the canvas falls back to a generic face */ }
    }
    await drawBadge(ctx, snapshot, { sheetPx: sheet, guides: showGuides, fonts }, () => token === tokenRef.current);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const parent = canvas?.parentElement;
    if (!parent) return;
    void redraw();
    const observer = new ResizeObserver(() => {
      void redraw();
    });
    observer.observe(parent);
    return () => observer.disconnect();
  }, [design, locked, redraw]);

  useEffect(() => {
    let cancel = false;
    if (!design.logoDataUrl) {
      setLogoColours([]);
      return;
    }
    void coloursFromLogoUrl(design.logoDataUrl).then((colours) => {
      if (!cancel) setLogoColours(colours);
    });
    return () => {
      cancel = true;
    };
  }, [design.logoDataUrl]);

  useEffect(() => {
    setNameOrder([...BADGE_IDEAS[groupType].names]);
    setNameIndex(0);
    setMoodIndex(0);
  }, [groupType]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      if (printUrl) URL.revokeObjectURL(printUrl);
    };
  }, [previewUrl, printUrl]);

  function update(patch: Partial<BadgeDesign>) {
    if (locked) return;
    setDesign((current) => ({ ...current, ...patch }));
    setIssues([]);
  }

  function chooseLogo(dataUrl: string | null) {
    if (locked) return;
    setDesign((current) => ({ ...current, logoDataUrl: dataUrl }));
    setRights(false);
    setIssues([]);
    setFileNote("");
  }

  function onFile(file: File | undefined) {
    if (!file || locked) return;
    const allowed = logoFileAllowed(file.type, file.name, file.size);
    if (allowed === "size") {
      setFileNote(BADGE_COPY.logoTooBig);
      return;
    }
    if (allowed === "type") {
      setFileNote(BADGE_COPY.logoWrongType);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      if (!dataUrlLooksLikePngOrJpeg(result)) {
        setFileNote(BADGE_COPY.logoWrongType);
        return;
      }
      chooseLogo(result);
    };
    reader.readAsDataURL(file);
  }

  async function onFetchLogo(event: React.FormEvent) {
    event.preventDefault();
    if (locked || lookupBusy) return;
    setLookupBusy(true);
    setLookupNote(BADGE_COPY.fetchLoading);
    setCandidates([]);
    setSuggested([]);
    try {
      const response = await fetch("/api/badge/logos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: website }),
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        code?: string;
        logos?: LogoHit[];
        colors?: string[];
      };
      if (payload.code === "rate_limit") {
        setLookupNote(BADGE_COPY.rateLimit);
        return;
      }
      if (payload.code === "bad_address" || !payload.ok) {
        setLookupNote(BADGE_COPY.fetchBadAddress);
        return;
      }
      const logos = payload.logos ?? [];
      const colors = payload.colors ?? [];
      setCandidates(logos);
      setSuggested(colors);
      if (payload.code === "partial") setLookupNote(BADGE_COPY.fetchPartial);
      else if (payload.code === "found") {
        setLookupNote(BADGE_COPY.fetchFound);
        if (!designRef.current.logoDataUrl && logos[0]) chooseLogo(logos[0].dataUrl);
      } else setLookupNote(BADGE_COPY.fetchMissing);
    } catch {
      setLookupNote(BADGE_COPY.fetchMissing);
    } finally {
      setLookupBusy(false);
    }
  }

  function useLogoColours() {
    if (!logoColours.length || locked) return;
    const palette = readableLogoCombo(logoColours);
    setDesign((current) => applyLogoPalette(current, palette));
    setIssues([]);
  }

  function applyColour(color: string) {
    if (colourTarget === "background") update({ background: color });
    else if (colourTarget === "accent") update({ accent: color });
    else update({ text: color });
  }

  function useIdea() {
    const name = nameOrder[nameIndex];
    const mood = BADGE_IDEAS[groupType].moods[moodIndex];
    if (!name || !mood || locked) return;
    setDesign((current) => applyIdea(current, name, mood));
    setIssues([]);
  }

  function shuffleIdeas() {
    const next = [...nameOrder];
    for (let index = next.length - 1; index > 0; index -= 1) {
      const swap = Math.floor(Math.random() * (index + 1));
      [next[index], next[swap]] = [next[swap], next[index]];
    }
    const selected = nameOrder[nameIndex];
    setNameOrder(next);
    const kept = next.indexOf(selected);
    setNameIndex(kept >= 0 ? kept : 0);
  }

  function collectIssues(): BadgeIssue[] {
    const printable = printableDesign(design);
    return issuesForLock({
      flavour: printable.flavour,
      fundraiserName: printable.fundraiserName,
      groupName: printable.groupName,
      hasLogo: Boolean(printable.logoDataUrl),
      rights,
    });
  }

  function onPreview() {
    const next = collectIssues().filter((issue) => issue !== "rights");
    setIssues(next);
    if (next.length) return;
    document.getElementById("badge-preview")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function openLock() {
    const next = collectIssues();
    setIssues(next);
    setLockNote("");
    if (next.length) return;
    dialogRef.current?.showModal();
  }

  async function confirmLock() {
    if (locking) return;
    const next = collectIssues();
    if (next.length) {
      setIssues(next);
      dialogRef.current?.close();
      return;
    }
    setLocking(true);
    setLockNote("");
    try {
      const printable = printableDesign(design);
      const reviewed = await fetch("/api/badge/names", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fundraiserName: printable.fundraiserName, groupName: printable.groupName }),
      });
      const verdict = (await reviewed.json()) as { ok?: boolean; code?: string };
      if (!reviewed.ok || !verdict.ok) {
        setIssues(collectIssues());
        setLockNote(verdict.code === "brand" ? BADGE_COPY.brandBlocked : BADGE_COPY.downloadFailed);
        dialogRef.current?.close();
        setLocking(false);
        return;
      }
      const fonts = readFonts();
      const [printBlob, previewBlob] = await Promise.all([
        renderPng(printable, BADGE_SHEET_PX, fonts),
        renderPng(printable, BADGE_PREVIEW_PX, fonts),
      ]);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      if (printUrl) URL.revokeObjectURL(printUrl);
      setPreviewUrl(URL.createObjectURL(previewBlob));
      setPrintUrl(URL.createObjectURL(printBlob));
      setDesign(printable);
      setLocked(true);
      dialogRef.current?.close();
    } catch {
      setLockNote(BADGE_COPY.downloadFailed);
    } finally {
      setLocking(false);
    }
  }

  function startOver() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    if (printUrl) URL.revokeObjectURL(printUrl);
    setPreviewUrl(null);
    setPrintUrl(null);
    setDesign(EMPTY_DESIGN);
    setRights(false);
    setWebsite("");
    setLookupNote("");
    setCandidates([]);
    setSuggested([]);
    setFileNote("");
    setIssues([]);
    setLockNote("");
    setLocked(false);
    setLogoChoice("upload");
    setIdeasOpen(false);
    setGroupType("dance");
    dialogRef.current?.close();
  }

  const ideaNames = nameOrder;
  const moods = BADGE_IDEAS[groupType].moods;

  return (
    <div className="badge-layout">
      <div className="badge-preview-col">
        <div className="badge-stage" id="badge-preview">
          <canvas ref={canvasRef} className="badge-canvas" role="img" aria-label={BADGE_COPY.previewAlt} />
          {locked ? null : (
            <>
              <p className="muted" id="badge-safe-hint">{BADGE_COPY.safeHint}</p>
              <p className="muted">{BADGE_COPY.cutHint}</p>
            </>
          )}
        </div>
        <fieldset className="badge-fields badge-names" id="badge-names" disabled={locked}>
          <TextField
            id="fundraiser-name"
            label={BADGE_COPY.fundraiserLabel}
            help={BADGE_COPY.fundraiserHelp}
            value={design.fundraiserName}
            error={brandInText(design.fundraiserName) ? BADGE_COPY.brandBlocked : ""}
            onChange={(value) => update({ fundraiserName: value })}
          />
          <TextField
            id="group-name"
            label={BADGE_COPY.groupLabel}
            help={BADGE_COPY.groupHelp}
            value={design.groupName}
            error={brandInText(design.groupName) ? BADGE_COPY.brandBlocked : ""}
            onChange={(value) => update({ groupName: value })}
          />
        </fieldset>
      </div>

      <div className="badge-controls">
        {locked && previewUrl && printUrl ? (
          <div className="panel badge-locked" id="lock-success">
            <p>{BADGE_COPY.locked}</p>
            <p className="badge-signoff">{BADGE_COPY.signOff}</p>
            <div className="badge-actions">
              <a className="btn btn-gold" href={previewUrl} download={PREVIEW_FILENAME}>{BADGE_COPY.downloadPreview}</a>
              <a className="btn btn-navy" href={printUrl} download={PRINT_FILENAME}>{BADGE_COPY.downloadPrint}</a>
            </div>
          </div>
        ) : null}

        <fieldset className="badge-fields" disabled={locked}>
          <div className="badge-field">
            <label id="flavour-label">{BADGE_COPY.flavourLabel}</label>
            <p className="muted" id="flavour-help">{BADGE_COPY.flavourHelp}</p>
            <div className="flavour-picks" role="group" aria-labelledby="flavour-label" aria-describedby="flavour-help">
              {FLAVOUR_IDS.map((id) => (
                <button
                  key={id}
                  type="button"
                  id={`flavour-${id}`}
                  aria-pressed={design.flavour === id}
                  onClick={() => update({ flavour: id })}
                >
                  <span className="flavour-swatch" style={{ background: lockedRing(id) }} aria-hidden="true" />
                  {FLAVOUR_LABELS[id]}
                </button>
              ))}
            </div>
          </div>

          <div className="badge-field">
            <label>{BADGE_COPY.logoSourceLabel}</label>
            <p className="muted">{BADGE_COPY.logoSourceHelp}</p>
            <div className="badge-choices">
              <button type="button" className={logoChoice === "upload" ? "pay-option is-selected" : "pay-option"} aria-pressed={logoChoice === "upload"} onClick={() => setLogoChoice("upload")}>
                {BADGE_COPY.uploadChoice}
              </button>
              <button type="button" className={logoChoice === "website" ? "pay-option is-selected" : "pay-option"} aria-pressed={logoChoice === "website"} onClick={() => setLogoChoice("website")}>
                {BADGE_COPY.websiteChoice}
              </button>
            </div>
            {logoChoice === "upload" ? (
              <div className="badge-field">
                <label htmlFor="logo-file">{BADGE_COPY.logoLabel}</label>
                <p className="muted">{BADGE_COPY.logoHelp}</p>
                <input
                  id="logo-file"
                  type="file"
                  accept="image/png,image/jpeg"
                  onChange={(event) => onFile(event.target.files?.[0])}
                />
                {fileNote ? <p className="alert error" role="alert">{fileNote}</p> : null}
              </div>
            ) : (
              <form className="badge-field" id="logo-website" onSubmit={onFetchLogo}>
                <label htmlFor="website-url">{BADGE_COPY.websiteLabel}</label>
                <input
                  id="website-url"
                  type="text"
                  inputMode="url"
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder={BADGE_COPY.websitePlaceholder}
                  value={website}
                  onChange={(event) => setWebsite(event.target.value)}
                />
                <button className="btn btn-navy" type="submit" disabled={lookupBusy || !website.trim()}>
                  {lookupBusy ? BADGE_COPY.fetchLoading : BADGE_COPY.fetchLogo}
                </button>
                {lookupNote ? <p className="alert" role="status" aria-live="polite">{lookupNote}</p> : null}
                {candidates.length ? (
                  <div className="logo-picks" id="logo-results">
                    {candidates.map((logo, index) => (
                      <button
                        key={`${logo.source}-${index}`}
                        type="button"
                        aria-pressed={design.logoDataUrl === logo.dataUrl}
                        onClick={() => chooseLogo(logo.dataUrl)}
                      >
                        <img src={logo.dataUrl} alt={logoAlt(logo.source)} />
                      </button>
                    ))}
                  </div>
                ) : null}
                {suggested.length ? (
                  <div className="badge-field">
                    <label htmlFor="colour-target">{BADGE_COPY.useColourFor}</label>
                    <select id="colour-target" value={colourTarget} onChange={(event) => setColourTarget(event.target.value as ColourTarget)}>
                      <option value="background">{BADGE_COPY.backgroundLabel}</option>
                      <option value="accent">{BADGE_COPY.accentLabel}</option>
                      <option value="text">{BADGE_COPY.textLabel}</option>
                    </select>
                    <div className="colour-swatches">
                      {suggested.map((color) => (
                        <button key={color} type="button" style={{ background: color }} aria-label={color} onClick={() => applyColour(color)} />
                      ))}
                    </div>
                  </div>
                ) : null}
              </form>
            )}
            {design.logoDataUrl ? (
              <label className="check">
                <input type="checkbox" checked={rights} onChange={(event) => { setRights(event.target.checked); setIssues([]); }} />
                <span>{BADGE_COPY.rights}</span>
              </label>
            ) : null}
          </div>

          {logoColours.length ? (
            <div className="badge-field" id="logo-colours">
              <p className="badge-logo-colours-label" id="logo-colours-label">{BADGE_COPY.logoColoursHeading}</p>
              <p className="muted">{BADGE_COPY.logoColoursHelp}</p>
              <button id="use-logo-colours" className="btn btn-navy" type="button" onClick={useLogoColours}>{BADGE_COPY.useLogoColours}</button>
            </div>
          ) : null}
          <ColourField id="background-colour" swatchId="logo-colour-swatches" label={BADGE_COPY.backgroundLabel} help={BADGE_COPY.backgroundHelp} value={design.background} swatches={logoColours} onSwatch={(color) => update({ background: color })} onChange={(value) => update({ background: value })} />
          <ColourField id="accent-colour" label={BADGE_COPY.accentLabel} help={BADGE_COPY.accentHelp} value={design.accent} swatches={logoColours} onSwatch={(color) => update({ accent: color })} onChange={(value) => update({ accent: value })} />
          <ColourField id="text-colour" label={BADGE_COPY.textLabel} help={BADGE_COPY.textHelp} value={design.text} swatches={logoColours} onSwatch={(color) => update({ text: color })} onChange={(value) => update({ text: value })} />

          <div className="badge-field">
            <label id="outline-label">{BADGE_COPY.outlineLabel}</label>
            <p className="muted">{BADGE_COPY.outlineHelp}</p>
            <div className="outline-toggle" role="group" aria-labelledby="outline-label">
              <button type="button" aria-pressed={design.outline} onClick={() => update({ outline: true })}>{BADGE_COPY.outlineOn}</button>
              <button type="button" aria-pressed={!design.outline} onClick={() => update({ outline: false })}>{BADGE_COPY.outlineOff}</button>
            </div>
          </div>

          <div className="badge-field">
            <button type="button" className="btn btn-ghost" aria-expanded={ideasOpen} aria-controls="idea-panel" onClick={() => setIdeasOpen((open) => !open)}>
              {BADGE_COPY.getIdeas}
            </button>
            {ideasOpen ? (
              <div className="panel badge-ideas" id="idea-panel">
                <h2>{BADGE_COPY.ideasHeading}</h2>
                <p>{BADGE_COPY.ideasIntro}</p>
                <label htmlFor="group-type">{BADGE_COPY.groupTypeLabel}</label>
                <p className="muted" id="group-type-help">{BADGE_COPY.groupTypeHelp}</p>
                <select id="group-type" aria-describedby="group-type-help" value={groupType} onChange={(event) => setGroupType(event.target.value as GroupTypeId)}>
                  {GROUP_TYPES.map((group) => (
                    <option key={group.id} value={group.id}>{group.label}</option>
                  ))}
                </select>
                <div className="idea-names" role="radiogroup" aria-label={BADGE_COPY.fundraiserLabel}>
                  {ideaNames.map((name, index) => (
                    <button key={name} type="button" role="radio" aria-checked={index === nameIndex} onClick={() => setNameIndex(index)}>
                      {name}
                    </button>
                  ))}
                </div>
                <div className="idea-moods" role="radiogroup" aria-label={BADGE_COPY.backgroundLabel}>
                  {moods.map((mood, index) => (
                    <button key={mood.name} type="button" role="radio" aria-checked={index === moodIndex} onClick={() => setMoodIndex(index)}>
                      <span className="mood-dots" aria-hidden="true">
                        <i style={{ background: mood.background }} />
                        <i style={{ background: mood.accent }} />
                        <i style={{ background: mood.text }} />
                      </span>
                      {mood.name}
                    </button>
                  ))}
                </div>
                <div className="badge-actions">
                  <button type="button" className="btn btn-gold" onClick={useIdea}>{BADGE_COPY.useIdea}</button>
                  <button type="button" className="btn btn-ghost" onClick={shuffleIdeas}>{BADGE_COPY.shuffleIdeas}</button>
                </div>
              </div>
            ) : null}
          </div>

          {issues.length ? (
            <div className="alert error" role="alert">
              {issues.map((issue) => <p key={issue}>{issueMessage(issue)}</p>)}
            </div>
          ) : null}
          {lockNote ? <p className="alert error" role="alert">{lockNote}</p> : null}

          {locked ? null : (
            <div className="badge-actions">
              <button type="button" className="btn btn-ghost" onClick={onPreview}>{BADGE_COPY.preview}</button>
              <button type="button" className="btn btn-gold" onClick={openLock} disabled={Boolean(brandInText(design.fundraiserName) || brandInText(design.groupName))}>{BADGE_COPY.lock}</button>
            </div>
          )}
        </fieldset>

        <button type="button" className="btn btn-ghost" onClick={startOver}>{BADGE_COPY.startOver}</button>
        {locked ? null : <p className="badge-signoff">{BADGE_COPY.signOff}</p>}
      </div>

      <dialog ref={dialogRef} className="badge-dialog" aria-labelledby="lock-title">
        <h2 id="lock-title">{BADGE_COPY.lockTitle}</h2>
        <p>{BADGE_COPY.lockBody}</p>
        <div className="badge-dialog-actions">
          <button type="button" className="btn btn-gold" onClick={() => void confirmLock()} disabled={locking}>{BADGE_COPY.lockConfirm}</button>
          <button type="button" className="btn btn-ghost" onClick={() => dialogRef.current?.close()} disabled={locking}>{BADGE_COPY.lockCancel}</button>
        </div>
      </dialog>
    </div>
  );
}

function TextField({ id, label, help, value, error, onChange }: { id: string; label: string; help: string; value: string; error?: string; onChange: (value: string) => void }) {
  return (
    <div className="badge-field">
      <label htmlFor={id}>{label}</label>
      <p className="muted" id={`${id}-help`}>{help}</p>
      <input id={id} aria-describedby={`${id}-help`} aria-invalid={Boolean(error)} maxLength={NAME_MAX} value={value} onChange={(event) => onChange(event.target.value)} />
      {error ? <p className="alert error" role="alert">{error}</p> : null}
    </div>
  );
}

function ColourField({
  id,
  label,
  help,
  value,
  swatches,
  swatchId,
  onSwatch,
  onChange,
}: {
  id: string;
  label: string;
  help: string;
  value: string;
  swatches: string[];
  swatchId?: string;
  onSwatch: (color: string) => void;
  onChange: (value: string) => void;
}) {
  return (
    <div className="badge-field">
      <label htmlFor={id}>{label}</label>
      <p className="muted" id={`${id}-help`}>{help}</p>
      {swatches.length ? (
        <div className="colour-swatches" id={swatchId} role="group" aria-labelledby="logo-colours-label">
          {swatches.map((color) => (
            <button key={`${id}-${color}`} type="button" className="logo-colour-swatch" style={{ background: color }} aria-label={`${label} ${color}`} onClick={() => onSwatch(color)} />
          ))}
        </div>
      ) : null}
      <div className="badge-colour">
        <input id={id} aria-describedby={`${id}-help`} type="color" value={value.toLowerCase()} onChange={(event) => onChange(event.target.value.toUpperCase())} />
        <span>{value.toUpperCase()}</span>
      </div>
    </div>
  );
}

async function renderPng(design: BadgeDesign, sheetPx: number, fonts: BadgeFonts): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = sheetPx;
  canvas.height = sheetPx;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  await document.fonts.ready;
  const family = fonts.display.replace(/["']/g, "");
  if (family) {
    try { await document.fonts.load(`800 64px "${family}"`); } catch { /* the canvas falls back to a generic face */ }
  }
  await drawBadge(ctx, design, { sheetPx, guides: false, fonts });
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("png");
  return blob;
}
