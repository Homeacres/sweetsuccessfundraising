import { parseBadgePreview } from "@/lib/badge-preview";

/** Round team mark. A saved preview is an image only. Anything else stays initials. */
export function TeamBadge({ name, preview }: { name: string; preview?: string | null }) {
  const saved = preview ? parseBadgePreview(preview) : null;
  if (saved?.ok) {
    return <img className="team-badge-img" src={saved.dataUrl} alt={`${name} team badge`} />;
  }
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const initials = (parts.length > 1 ? `${parts[0][0] ?? ""}${parts[1][0] ?? ""}` : (parts[0] || "T").slice(0, 2)).toUpperCase();
  return (
    <div className="team-badge" role="img" aria-label={`${name} team badge`}>
      <span>{initials}</span>
    </div>
  );
}
