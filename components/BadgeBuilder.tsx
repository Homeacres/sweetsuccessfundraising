"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { brandInText } from "@/lib/badge/brand-names";
import { inappropriateInText } from "@/lib/badge/blocked-words";
import { BADGE_PREVIEW_MAX_BYTES, BADGE_SHOP_PX } from "@/lib/badge-preview";
import { drawBadge, type BadgeFonts } from "@/lib/badge/draw";
import { BADGE_IDEAS, cycleSetIndex, namesFromSet } from "@/lib/badge/ideas";
import { applyLogoPalette, coloursFromLogoUrl, readableLogoCombo } from "@/lib/badge/logo-colours";
import { BADGE_COPY, FLAVOUR_LABELS, GROUP_TYPES, type GroupTypeId } from "@/lib/badge/copy";
import {
  BADGE_PREVIEW_PX,
  BADGE_SHEET_PX,
  BUNDLE_FILENAME,
  EMPTY_DESIGN,
  FLAVOUR_IDS,
  NAME_MAX,
  applyIdea,
  badgeFileName,
  dataUrlLooksLikePngOrJpeg,
  designForFlavour,
  issuesForLock,
  lockedRing,
  logoFileAllowed,
  printableDesign,
  type BadgeDesign,
  type BadgeIssue,
  type BadgeSet,
  type FlavourId,
} from "@/lib/badge/spec";
import { zipStored } from "@/lib/badge/zip";

type ColourTarget = "background" | "accent" | "text";
type LogoChoice = "upload" | "website";
type LogoHit = { source: "og" | "icon" | "img"; dataUrl: string };
type LockedFile = { preview: string; print: string };
type LockedFiles = { bundle: string; byFlavour: Record<FlavourId, LockedFile> };

function readFonts(): BadgeFonts {
  const root = getComputedStyle(document.documentElement);
  return {
    display: root.getPropertyValue("--font-condensed").trim(),
    text: root.getPropertyValue("--font-barlow").trim(),
  };
}

function issueMessage(issue: BadgeIssue): string {
  if (issue.endsWith("_empty")) return BADGE_COPY.needFundraiser;
  if (issue.endsWith("_long")) return BADGE_COPY.nameTooLong;
  if (issue.endsWith("_brand")) return BADGE_COPY.brandBlocked;
  if (issue.endsWith("_inappropriate")) return BADGE_COPY.inappropriateName;
  return BADGE_COPY.needRights;
}

function logoAlt(source: LogoHit["source"]): string {
  if (source === "og") return BADGE_COPY.logoAltOg;
  if (source === "img") return BADGE_COPY.logoAltImg;
  return BADGE_COPY.logoAltIcon;
}

function revokeLocked(files: LockedFiles | null) {
  if (!files) return;
  URL.revokeObjectURL(files.bundle);
  for (const flavour of FLAVOUR_IDS) {
    URL.revokeObjectURL(files.byFlavour[flavour].preview);
    URL.revokeObjectURL(files.byFlavour[flavour].print);
  }
}

export function BadgeBuilder({
  startingNames,
  campaignToken,
  orderLocked = false,
}: {
  startingNames?: Partial<Record<FlavourId, string>>;
  campaignToken?: string;
  orderLocked?: boolean;
} = {}) {
  const [design, setDesign] = useState<BadgeSet>(() => ({
    ...EMPTY_DESIGN,
    names: {
      original: startingNames?.original ?? "",
      berry: startingNames?.berry ?? "",
      sour: startingNames?.sour ?? "",
    },
  }));
  const [focus, setFocus] = useState<FlavourId>("original");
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
  const [setIndex, setSetIndex] = useState(0);
  const [moodIndex, setMoodIndex] = useState(0);
  const [issues, setIssues] = useState<BadgeIssue[]>([]);
  const [locked, setLocked] = useState(false);
  const [locking, setLocking] = useState(false);
  const [lockNote, setLockNote] = useState("");
  const [lockedFiles, setLockedFiles] = useState<LockedFiles | null>(null);

  const heroRef = useRef<HTMLCanvasElement>(null);
  const canvasRefs = useRef<Record<FlavourId, HTMLCanvasElement | null>>({ original: null, berry: null, sour: null });
  const stageRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const designRef = useRef(design);
  const lockedRef = useRef(locked);
  const focusRef = useRef(focus);
  const tokenRef = useRef(0);
  designRef.current = design;
  lockedRef.current = locked;
  focusRef.current = focus;

  const paintCanvas = useCallback(async (canvas: HTMLCanvasElement, flavour: FlavourId, token: number, fonts: BadgeFonts) => {
    const width = canvas.clientWidth;
    if (width < 40) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const sheet = Math.max(80, Math.round(width * dpr));
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    if (canvas.width !== sheet || canvas.height !== sheet) {
      canvas.width = sheet;
      canvas.height = sheet;
    }
    await drawBadge(
      ctx,
      designForFlavour(designRef.current, flavour),
      { sheetPx: sheet, guides: !lockedRef.current, fonts },
      () => token === tokenRef.current,
    );
  }, []);

  const redraw = useCallback(async () => {
    const token = ++tokenRef.current;
    await document.fonts.ready;
    if (token !== tokenRef.current) return;
    const fonts = readFonts();
    const family = fonts.display.replace(/["']/g, "");
    if (family) {
      try { await document.fonts.load(`800 64px "${family}"`); } catch { /* the canvas falls back to a generic face */ }
    }
    const hero = heroRef.current;
    if (hero) await paintCanvas(hero, focusRef.current, token, fonts);
    for (const flavour of FLAVOUR_IDS) {
      const canvas = canvasRefs.current[flavour];
      if (canvas) await paintCanvas(canvas, flavour, token, fonts);
    }
  }, [paintCanvas]);

  useEffect(() => {
    const parent = stageRef.current;
    if (!parent) return;
    void redraw();
    const observer = new ResizeObserver(() => {
      void redraw();
    });
    observer.observe(parent);
    return () => observer.disconnect();
  }, [design, locked, focus, redraw]);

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
    setSetIndex(0);
    setMoodIndex(0);
  }, [groupType]);

  useEffect(() => {
    return () => revokeLocked(lockedFiles);
  }, [lockedFiles]);

  function update(patch: Partial<BadgeSet>) {
    if (locked) return;
    setDesign((current) => ({ ...current, ...patch }));
    setIssues([]);
  }

  function setProductName(flavour: FlavourId, value: string) {
    if (locked) return;
    setFocus(flavour);
    setDesign((current) => ({ ...current, names: { ...current.names, [flavour]: value } }));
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
    const mood = BADGE_IDEAS[groupType].moods[moodIndex];
    const set = BADGE_IDEAS[groupType].sets[setIndex];
    if (!set || !mood || locked) return;
    setDesign((current) => applyIdea(current, namesFromSet(set), mood));
    setIssues([]);
  }

  function shuffleIdeas() {
    setSetIndex((index) => cycleSetIndex(index, BADGE_IDEAS[groupType].sets.length));
  }

  function collectIssues(): BadgeIssue[] {
    const printable = printableDesign(design);
    return issuesForLock({
      names: printable.names,
      groupName: printable.groupName,
      hasLogo: Boolean(printable.logoDataUrl),
      rights,
    });
  }

  function onPreview() {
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
        body: JSON.stringify({ names: printable.names, groupName: printable.groupName }),
      });
      const verdict = (await reviewed.json()) as { ok?: boolean; code?: string };
      if (!reviewed.ok || !verdict.ok) {
        setIssues(collectIssues());
        const note = verdict.code === "brand"
          ? BADGE_COPY.brandBlocked
          : verdict.code === "inappropriate"
            ? BADGE_COPY.inappropriateName
            : BADGE_COPY.downloadFailed;
        setLockNote(note);
        dialogRef.current?.close();
        setLocking(false);
        return;
      }
      const fonts = readFonts();
      if (campaignToken) {
        const saved = await saveShopPreview(designForFlavour(printable, "original"), fonts, campaignToken);
        if (!saved.ok) {
          setLockNote(saved.note);
          dialogRef.current?.close();
          setLocking(false);
          return;
        }
      }
      const rendered = await Promise.all(FLAVOUR_IDS.map(async (flavour) => {
        const one = designForFlavour(printable, flavour);
        const [printBlob, previewBlob] = await Promise.all([
          renderPng(one, BADGE_SHEET_PX, fonts),
          renderPng(one, BADGE_PREVIEW_PX, fonts),
        ]);
        return { flavour, printBlob, previewBlob };
      }));
      const zipParts: { name: string; bytes: Uint8Array }[] = [];
      const byFlavour = {} as Record<FlavourId, LockedFile>;
      for (const item of rendered) {
        const printBytes = new Uint8Array(await item.printBlob.arrayBuffer());
        const previewBytes = new Uint8Array(await item.previewBlob.arrayBuffer());
        zipParts.push({ name: badgeFileName(item.flavour, "print"), bytes: printBytes });
        zipParts.push({ name: badgeFileName(item.flavour, "preview"), bytes: previewBytes });
        byFlavour[item.flavour] = {
          print: URL.createObjectURL(item.printBlob),
          preview: URL.createObjectURL(item.previewBlob),
        };
      }
      const zipped = zipStored(zipParts);
      const zippedCopy = new ArrayBuffer(zipped.byteLength);
      new Uint8Array(zippedCopy).set(zipped);
      const bundle = URL.createObjectURL(new Blob([zippedCopy], { type: "application/zip" }));
      setLockedFiles({ bundle, byFlavour });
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
    setLockedFiles(null);
    setDesign(EMPTY_DESIGN);
    setFocus("original");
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

  const ideaSets = BADGE_IDEAS[groupType].sets;
  const moods = BADGE_IDEAS[groupType].moods;
  const textBlocked = (value: string) => Boolean(brandInText(value) || inappropriateInText(value));
  const nameError = (value: string) => (brandInText(value) ? BADGE_COPY.brandBlocked : inappropriateInText(value) ? BADGE_COPY.inappropriateName : "");
  const brandHit = FLAVOUR_IDS.some((flavour) => textBlocked(design.names[flavour])) || textBlocked(design.groupName);
  const issueLines = [...new Set(issues.map(issueMessage))];

  return (
    <div className="badge-layout">
      <div className="badge-preview-col">
        <div className="badge-stage" id="badge-preview" ref={stageRef}>
          <div className="badge-hero-wrap">
            <canvas ref={heroRef} id="badge-hero" className="badge-canvas" role="img" aria-label={`${FLAVOUR_LABELS[focus]}. ${BADGE_COPY.previewAlt}`} />
          </div>
          <div className="badge-trio" role="tablist" aria-label={BADGE_COPY.productsHeading}>
            {FLAVOUR_IDS.map((id) => (
              <button
                key={id}
                type="button"
                className="badge-one"
                role="tab"
                id={`badge-tab-${id}`}
                aria-selected={focus === id}
                onClick={() => setFocus(id)}
              >
                <canvas
                  ref={(node) => { canvasRefs.current[id] = node; }}
                  className="badge-canvas"
                  role="img"
                  aria-label={`${FLAVOUR_LABELS[id]}. ${BADGE_COPY.previewAlt}`}
                />
                <span className="badge-one-caption">
                  <span className="flavour-swatch" style={{ background: lockedRing(id) }} aria-hidden="true" />
                  {FLAVOUR_LABELS[id]}
                </span>
              </button>
            ))}
          </div>
          {locked ? null : (
            <>
              <p className="muted" id="badge-safe-hint">{BADGE_COPY.safeHint}</p>
              <p className="muted">{BADGE_COPY.cutHint}</p>
            </>
          )}
        </div>

        {locked && lockedFiles ? (
          <div className="panel badge-locked" id="lock-success">
            <p>{BADGE_COPY.locked}</p>
            <p className="badge-signoff">{BADGE_COPY.signOff}</p>
            <div className="badge-actions">
              <a className="btn btn-gold" href={lockedFiles.bundle} download={BUNDLE_FILENAME}>{BADGE_COPY.downloadBundle}</a>
              <p className="muted">{BADGE_COPY.downloadBundleHelp}</p>
            </div>
            <div className="badge-download-list">
              {FLAVOUR_IDS.map((id) => (
                <div key={id} className="badge-download-row">
                  <span className="badge-one-caption">
                    <span className="flavour-swatch" style={{ background: lockedRing(id) }} aria-hidden="true" />
                    {FLAVOUR_LABELS[id]}
                  </span>
                  <a href={lockedFiles.byFlavour[id].preview} download={badgeFileName(id, "preview")}>{BADGE_COPY.downloadPreview}</a>
                  <a href={lockedFiles.byFlavour[id].print} download={badgeFileName(id, "print")}>{BADGE_COPY.downloadPrint}</a>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        <fieldset className="badge-fields badge-names" id="badge-names" disabled={locked}>
          <div className="badge-products-intro">
            <h2 id="products-label" className="badge-products-heading">{BADGE_COPY.productsHeading}</h2>
            <p className="muted" id="products-help">{BADGE_COPY.productsHelp}</p>
          </div>
          {FLAVOUR_IDS.map((id) => (
            <div className="badge-field badge-product-field" key={id}>
              <label className="badge-product-label" htmlFor={`product-${id}`}>
                <span className="flavour-swatch" style={{ background: lockedRing(id) }} aria-hidden="true" />
                {FLAVOUR_LABELS[id]}
              </label>
              <input
                id={`product-${id}`}
                aria-describedby="products-help"
                aria-invalid={textBlocked(design.names[id])}
                maxLength={NAME_MAX}
                value={design.names[id]}
                onChange={(event) => setProductName(id, event.target.value)}
              />
              {nameError(design.names[id]) ? <p className="alert error" role="alert">{nameError(design.names[id])}</p> : null}
            </div>
          ))}
          <div className="badge-ideas-slot">
            <button type="button" className="btn btn-ghost" aria-expanded={ideasOpen} aria-controls="idea-panel" onClick={() => setIdeasOpen((open) => !open)}>
              {BADGE_COPY.getIdeas}
            </button>
          </div>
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
              <div className="idea-names" role="radiogroup" aria-label={BADGE_COPY.productsHeading}>
                {ideaSets.map((set, index) => (
                  <button key={set.join("|")} type="button" role="radio" aria-checked={index === setIndex} onClick={() => setSetIndex(index)}>
                    {set.map((name) => <span key={name}>{name}</span>)}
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
          <TextField
            id="group-name"
            label={BADGE_COPY.groupLabel}
            help={BADGE_COPY.groupHelp}
            value={design.groupName}
            error={nameError(design.groupName)}
            onChange={(value) => update({ groupName: value })}
          />
        </fieldset>
      </div>

      <div className="badge-controls">
        <fieldset className="badge-fields" disabled={locked}>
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

          {issueLines.length ? (
            <div className="alert error" role="alert">
              {issueLines.map((line) => <p key={line}>{line}</p>)}
            </div>
          ) : null}
          {orderLocked ? <p className="alert" role="status">{BADGE_COPY.locked}</p> : null}
          {lockNote ? <p className="alert error" role="alert">{lockNote}</p> : null}

          {locked || orderLocked ? null : (
            <div className="badge-actions">
              <button type="button" className="btn btn-ghost" onClick={onPreview}>{BADGE_COPY.preview}</button>
              <button type="button" className="btn btn-gold" onClick={openLock} disabled={brandHit}>{BADGE_COPY.lock}</button>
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

async function saveShopPreview(design: BadgeDesign, fonts: BadgeFonts, token: string): Promise<{ ok: true } | { ok: false; note: string }> {
  let dataUrl = "";
  for (const size of [BADGE_SHOP_PX, 384, 256, 192]) {
    const blob = await renderPng(design, size, fonts);
    if (blob.size <= BADGE_PREVIEW_MAX_BYTES) {
      dataUrl = await blobToDataUrl(blob);
      break;
    }
  }
  if (!dataUrl.startsWith("data:image/png;base64,")) return { ok: false, note: BADGE_COPY.downloadFailed };
  const response = await fetch("/api/o/badge-preview", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, preview: dataUrl }),
  });
  if (response.status === 409) return { ok: false, note: BADGE_COPY.locked };
  if (!response.ok) return { ok: false, note: BADGE_COPY.downloadFailed };
  return { ok: true };
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("png"));
    reader.readAsDataURL(blob);
  });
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
