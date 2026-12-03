export function timeAgo(iso: string | null, now = Date.now()): string {
    if (!iso) return "unknown";
    const seconds = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
    if (seconds < 60) return "just now";
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes} min ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours} h ago`;
    return `${Math.floor(hours / 24)} d ago`;
}

// "Nov 28" for cards and captions.
export function formatDay(iso: string | null): string {
    if (!iso) return "unknown";
    return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
