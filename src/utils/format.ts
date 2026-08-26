export function formatDuration(seconds: number | undefined): string {
  if (seconds === undefined || !Number.isFinite(seconds) || seconds < 0) return "—";
  const total = Math.round(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${secs.toString().padStart(2, "0")}s`;
  return `${secs}s`;
}

export function formatMoney(amount: number | undefined, options?: { perMonth?: boolean }): string {
  if (amount === undefined || !Number.isFinite(amount)) return "—";
  const formatted = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: amount < 1 && amount > 0 ? 4 : 0,
    maximumFractionDigits: amount < 1 && amount > 0 ? 4 : 0,
  }).format(amount);
  return options?.perMonth ? `${formatted}/mo` : formatted;
}

export function formatMemory(gigabytes: number | undefined): string {
  if (gigabytes === undefined || !Number.isFinite(gigabytes)) return "—";
  if (gigabytes >= 1) return `${Number(gigabytes.toFixed(1))} GB`;
  return `${Math.round(gigabytes * 1024)} MB`;
}

export function formatSizeMb(megabytes: number | undefined): string {
  if (megabytes === undefined || !Number.isFinite(megabytes)) return "—";
  if (megabytes >= 1024) return `${Number((megabytes / 1024).toFixed(1))} GB`;
  return `${Math.round(megabytes)} MB`;
}

export function formatPercent(pct: number | undefined): string {
  if (pct === undefined || !Number.isFinite(pct)) return "—";
  return `${Math.round(pct)}%`;
}

export function formatCount(count: number | undefined): string {
  if (count === undefined || !Number.isFinite(count)) return "—";
  return new Intl.NumberFormat("en-US").format(Math.round(count));
}

/** Absolute local date-time, for detail panels where precision beats brevity. */
export function formatTimestamp(iso: string | undefined): string {
  if (!iso) return "—";
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return "—";
  return new Date(time).toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatRelativeTime(iso: string | undefined): string {
  if (!iso) return "—";
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return "—";
  const deltaSeconds = Math.round((Date.now() - time) / 1000);
  if (deltaSeconds < 60) return "just now";
  const minutes = Math.floor(deltaSeconds / 60);
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} day${days === 1 ? "" : "s"} ago`;
  return new Date(time).toLocaleDateString();
}
