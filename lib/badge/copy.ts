/**
 * Organizer-facing badge builder copy (draft v1).
 * Edit strings here. Idea names and colour moods live in lib/badge/ideas.ts.
 * Draft only — not for organizers until the owner approves.
 */

export const BADGE_COPY = {
  pageTitle: "Design your group’s round badge",
  intro:
    "Design three round badges for your group, one for each flavour: Original, Berry and Sour. Each outer ring is set by its flavour’s colour and stays put. Everything inside is yours. Your group name, logo and colours carry across all three, and each one gets its own name.",
  signOff: "The Sweet Success Family",

  safeHint: "Keep names and logos inside the dotted line so they aren’t cut.",
  cutHint: "The dashed line is where the sticker is cut.",
  previewAlt: "Preview of your round badge",

  productsHeading: "Name your products",
  productsHelp:
    "You’ll be offering all three flavours, so give each one its own name. This is your chance to personalize your fundraiser. Please refrain from using candy brand names.",
  flavourOriginal: "Original (orange rim)",
  flavourBerry: "Berry (red rim)",
  flavourSour: "Sour (lime rim)",

  groupLabel: "Group name",
  groupHelp: "Curves along the bottom. Your studio, team, school, or group.",

  logoLabel: "Logo",
  logoHelp: "Optional. It fills the centre. A simple, high-contrast image works best. Please use a PNG or JPG.",

  logoColoursHeading: "Colours from your logo",
  logoColoursHelp: "Tap a colour to use it inside your badge. The outer ring always stays your flavour’s colour.",
  useLogoColours: "Use my logo colours",

  backgroundLabel: "Background colour",
  backgroundHelp: "The colour inside the rim.",

  accentLabel: "Accent colour",
  accentHelp: "For small details, like a band or underline.",

  textLabel: "Text colour",
  textHelp: "Choose a colour that stands out clearly on your background.",

  outlineLabel: "Text outline",
  outlineHelp: "A thin outline can help the words stand out. Turn it off for a cleaner look.",
  outlineOn: "On",
  outlineOff: "Off",

  ideasHeading: "Need ideas?",
  ideasIntro:
    "Choose your group type and we’ll suggest a few names and colour moods. Use one as a starting point, or keep designing your own.",
  groupTypeLabel: "Group type",
  groupTypeHelp: "This only shapes the ideas. It doesn’t appear on the badge unless you type it in.",
  groupDance: "Dance",
  groupHockey: "Hockey",
  groupSchool: "School",
  groupChurch: "Church or faith group",
  groupScouts: "Scouts or youth group",
  groupOther: "Other",

  getIdeas: "Get ideas",
  hideIdeas: "Get ideas",
  shuffleIdeas: "Shuffle ideas",
  useIdea: "Use this idea",
  preview: "Preview",
  lock: "Lock my design",
  startOver: "Start over",
  downloadPreview: "Download preview",
  downloadPrint: "Download print file",
  downloadBundle: "Download all files",
  downloadBundleHelp: "A zip with all three print files and previews.",

  rights: "I have the right to use this logo.",

  lockTitle: "Lock this design?",
  lockBody:
    "Once locked, this is the design we’ll print. Our team does a final check before printing. If you want changes after locking, you’ll need to start a new design.",
  lockConfirm: "Lock my design",
  lockCancel: "Keep editing",
  locked: "Your design is locked. We’ll do a final check before any printing.",

  nameTooLong: "That name is a bit long for the badge. Try shortening it.",
  logoTooBig: "That file is too big. Please upload a smaller image.",
  logoWrongType: "Please upload a PNG or JPG.",
  needRights: "Please confirm you have the right to use this logo.",
  needFundraiser: "Please name your product.",
  brandBlocked: "Please leave candy brand names off your badge. Try a name of your own.",
  inappropriateName: "[PLACEHOLDER — CORA] Please pick a different name. That word isn’t one we can print on a badge.",
  downloadFailed: "We couldn’t prepare the download. Please try again.",
  rateLimit: "Please wait a moment and try again.",

  logoSourceLabel: "Logo and colours",
  logoSourceHelp:
    "Upload your logo, or paste your group's website and we'll try to pull your logo and colours from it.",
  uploadChoice: "Upload a logo",
  websiteChoice: "Use our website",
  websiteLabel: "Your website",
  websitePlaceholder: "e.g. yourstudio.ca",
  fetchLogo: "Get my logo and colours",
  fetchLoading: "Looking for your logo and colours…",
  fetchFound: "Found it! Check the preview and change anything that doesn't look right.",
  fetchPartial: "We found your colours but not a clear logo. You can upload one instead.",
  fetchMissing: "We couldn't pull a logo from that site. Please upload one instead.",
  fetchBadAddress: "That web address doesn't look right. Please check it and try again.",

  useColourFor: "Use this colour for",
  logoAltOg: "Page preview image",
  logoAltIcon: "Site icon",
  logoAltImg: "Logo from the page",
} as const;

export const GROUP_TYPES = [
  { id: "dance", label: BADGE_COPY.groupDance },
  { id: "hockey", label: BADGE_COPY.groupHockey },
  { id: "school", label: BADGE_COPY.groupSchool },
  { id: "church", label: BADGE_COPY.groupChurch },
  { id: "scouts", label: BADGE_COPY.groupScouts },
  { id: "other", label: BADGE_COPY.groupOther },
] as const;

export type GroupTypeId = (typeof GROUP_TYPES)[number]["id"];

export const FLAVOUR_LABELS = {
  original: BADGE_COPY.flavourOriginal,
  berry: BADGE_COPY.flavourBerry,
  sour: BADGE_COPY.flavourSour,
} as const;
