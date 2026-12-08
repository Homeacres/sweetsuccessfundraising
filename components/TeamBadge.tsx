/** Round team mark from the fundraiser name. The printed sticker is separate and is not stored yet. */
export function TeamBadge({ name }: { name: string }) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const initials = (parts.length > 1 ? `${parts[0][0] ?? ""}${parts[1][0] ?? ""}` : (parts[0] || "T").slice(0, 2)).toUpperCase();
  return (
    <div className="team-badge" role="img" aria-label={`${name} team badge`}>
      <span>{initials}</span>
    </div>
  );
}
