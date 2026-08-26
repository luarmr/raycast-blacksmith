import { Action, ActionPanel, Color, Icon, LaunchProps, List, Keyboard } from "@raycast/api";
import { useCachedPromise } from "@raycast/utils";
import { useState } from "react";
import { listCacheEntries, listStickyDisks } from "./blacksmith/commands/cache";
import { listJobs } from "./blacksmith/commands/jobs";
import { CacheEntry, StickyDisk } from "./blacksmith/schemas/cache";
import { SetupGuard } from "./components/SetupView";
import { useSetup } from "./hooks/useSetup";
import { formatRelativeTime, formatSizeMb, formatTimestamp } from "./utils/format";

/**
 * Read-only cache inspector: Actions/Bazel cache entries and sticky disks per
 * repository. Deletion is deliberately not exposed.
 */
export default function CacheCommand(props: LaunchProps<{ arguments: { repository?: string } }>) {
  const setup = useSetup();
  const initialRepo = props.arguments?.repository?.trim();
  return (
    <SetupGuard setup={setup}>
      {(org) => (initialRepo ? <CacheView org={org} repo={initialRepo} /> : <RepoPicker org={org} />)}
    </SetupGuard>
  );
}

/** Derive a repository list from recent job activity. */
function RepoPicker({ org }: { org: string }) {
  const { data, isLoading, error, revalidate } = useCachedPromise(
    async (orgSlug: string) => {
      const page = await listJobs({ org: orgSlug, since: "30d", limit: 200 });
      const repos = new Set<string>();
      for (const job of page.jobs) if (job.repo) repos.add(job.repo);
      return [...repos].sort();
    },
    [org],
  );

  return (
    <List isLoading={isLoading} searchBarPlaceholder="Select a repository">
      {error && (
        <List.EmptyView
          icon={Icon.Warning}
          title="Couldn't load repositories"
          description={error.message}
          actions={
            <ActionPanel>
              <Action title="Retry" icon={Icon.ArrowClockwise} onAction={revalidate} />
            </ActionPanel>
          }
        />
      )}
      {!error && (
        <List.Section title="Repositories with recent CI activity">
          {data?.map((repo) => (
            <List.Item
              key={repo}
              icon={Icon.Folder}
              title={repo}
              actions={
                <ActionPanel>
                  <Action.Push
                    title="Inspect Cache"
                    icon={Icon.HardDrive}
                    target={<CacheView org={org} repo={repo} />}
                  />
                </ActionPanel>
              }
            />
          ))}
        </List.Section>
      )}
      {!error && !isLoading && (data?.length ?? 0) === 0 && (
        <List.EmptyView
          icon={Icon.Folder}
          title="No repositories found"
          description="No CI activity in the last 30 days. Launch the command with a repository argument instead."
        />
      )}
    </List>
  );
}

type CacheKind = "cache" | "stickydisk";

/** The CLI caps --per-page at 100; each page costs a process spawn, so take the max. */
const PAGE_SIZE = 100;

function CacheView({ org, repo }: { org: string; repo: string }) {
  const [kind, setKind] = useState<CacheKind>("cache");
  const [showingDetail, setShowingDetail] = useState(false);

  const cacheResult = useCachedPromise(
    (orgSlug: string, repository: string) =>
      async ({ page }: { page: number }) => {
        // Raycast pages from 0; the CLI's --page is 1-based.
        const result = await listCacheEntries({
          org: orgSlug,
          repo: repository,
          page: page + 1,
          perPage: PAGE_SIZE,
        });
        return { data: result.items, hasMore: result.hasMore };
      },
    [org, repo],
    { execute: kind === "cache" },
  );
  const diskResult = useCachedPromise(
    (orgSlug: string, repository: string) =>
      async ({ page }: { page: number }) => {
        const result = await listStickyDisks({
          org: orgSlug,
          repo: repository,
          page: page + 1,
          perPage: PAGE_SIZE,
        });
        return { data: result.items, hasMore: result.hasMore };
      },
    [org, repo],
    { execute: kind === "stickydisk" },
  );

  const active = kind === "cache" ? cacheResult : diskResult;

  const refreshAction = (
    <Action
      title="Refresh"
      icon={Icon.ArrowClockwise}
      shortcut={Keyboard.Shortcut.Common.Refresh}
      onAction={active.revalidate}
    />
  );

  const itemActions = (
    <>
      <Action
        title={showingDetail ? "Hide Details" : "Show Details"}
        icon={Icon.Sidebar}
        shortcut={{ modifiers: ["cmd", "shift"], key: "d" }}
        onAction={() => setShowingDetail((value) => !value)}
      />
      {refreshAction}
    </>
  );

  return (
    <List
      navigationTitle={`Cache — ${repo}`}
      isLoading={active.isLoading}
      isShowingDetail={showingDetail && (active.data?.length ?? 0) > 0}
      pagination={active.pagination}
      searchBarPlaceholder={`Search ${kind === "cache" ? "cache keys" : "sticky disks"} in ${repo}`}
      searchBarAccessory={
        <List.Dropdown tooltip="Kind" value={kind} onChange={(value) => setKind(value as CacheKind)}>
          <List.Dropdown.Item title="Actions & Bazel Cache" value="cache" />
          <List.Dropdown.Item title="Sticky Disks" value="stickydisk" />
        </List.Dropdown>
      }
    >
      {active.error && (
        <List.EmptyView
          icon={Icon.Warning}
          title="Couldn't load cache data"
          description={active.error.message}
          actions={<ActionPanel>{refreshAction}</ActionPanel>}
        />
      )}

      {!active.error &&
        kind === "cache" &&
        cacheResult.data?.map((entry, index) => (
          <List.Item
            key={`${index}-${entry.key}`}
            icon={entry.type === "bazel" ? Icon.Cog : Icon.Box}
            title={entry.key}
            subtitle={showingDetail ? undefined : [entry.version, entry.scope].filter(Boolean).join(" · ")}
            keywords={[entry.type, entry.architecture, entry.scope].filter((keyword): keyword is string =>
              Boolean(keyword),
            )}
            accessories={
              showingDetail
                ? undefined
                : [
                    { tag: { value: entry.type, color: entry.type === "bazel" ? Color.Purple : Color.Blue } },
                    ...(entry.transparent ? [{ tag: "transparent", tooltip: "Blacksmith transparent cache" }] : []),
                    ...(entry.architecture ? [{ text: entry.architecture }] : []),
                    { text: formatSizeMb(entry.sizeMb), tooltip: "Size" },
                    { text: formatRelativeTime(entry.lastUsedAt), tooltip: "Last used" },
                  ]
            }
            detail={<CacheEntryDetail repo={repo} entry={entry} />}
            actions={
              <ActionPanel>
                <Action.CopyToClipboard title="Copy Cache Key" content={entry.key} />
                {itemActions}
              </ActionPanel>
            }
          />
        ))}

      {!active.error &&
        kind === "stickydisk" &&
        diskResult.data?.map((disk, index) => (
          <List.Item
            key={`${index}-${disk.key}`}
            icon={Icon.HardDrive}
            title={disk.key}
            subtitle={showingDetail ? undefined : disk.type}
            keywords={[disk.type, disk.architecture, disk.region].filter((keyword): keyword is string =>
              Boolean(keyword),
            )}
            accessories={
              showingDetail
                ? undefined
                : [
                    ...(disk.architecture ? [{ text: disk.architecture }] : []),
                    ...(disk.region ? [{ text: disk.region }] : []),
                    { text: formatSizeMb(disk.sizeMb), tooltip: "Size" },
                    { text: formatRelativeTime(disk.lastUsedAt), tooltip: "Last used" },
                  ]
            }
            detail={<StickyDiskDetail repo={repo} disk={disk} />}
            actions={
              <ActionPanel>
                <Action.CopyToClipboard title="Copy Sticky Disk Key" content={disk.key} />
                {itemActions}
              </ActionPanel>
            }
          />
        ))}

      {!active.error && !active.isLoading && (active.data?.length ?? 0) === 0 && (
        <List.EmptyView
          icon={kind === "cache" ? Icon.Box : Icon.HardDrive}
          title={kind === "cache" ? "No cache entries found" : "No sticky disks found"}
          description={`${repo} has no ${kind === "cache" ? "cache entries" : "sticky disks"}.`}
        />
      )}
    </List>
  );
}

/** Keys and hashes are long enough that inline code in the body reads better than a metadata row. */
function keyMarkdown(key: string, version?: string): string {
  const body = `**Key**\n\n\`${key}\``;
  return version ? `${body}\n\n**Version**\n\n\`${version}\`` : body;
}

function CacheEntryDetail({ repo, entry }: { repo: string; entry: CacheEntry }) {
  return (
    <List.Item.Detail
      markdown={keyMarkdown(entry.key, entry.version)}
      metadata={
        <List.Item.Detail.Metadata>
          <List.Item.Detail.Metadata.TagList title="Type">
            <List.Item.Detail.Metadata.TagList.Item
              text={entry.type}
              color={entry.type === "bazel" ? Color.Purple : Color.Blue}
            />
            {entry.transparent && <List.Item.Detail.Metadata.TagList.Item text="transparent" color={Color.Green} />}
          </List.Item.Detail.Metadata.TagList>
          <List.Item.Detail.Metadata.Label title="Size" text={formatSizeMb(entry.sizeMb)} />
          {entry.architecture && <List.Item.Detail.Metadata.Label title="Architecture" text={entry.architecture} />}
          {entry.scope && <List.Item.Detail.Metadata.Label title="Scope" text={entry.scope} />}
          <List.Item.Detail.Metadata.Separator />
          <List.Item.Detail.Metadata.Label title="Last Used" text={formatTimestamp(entry.lastUsedAt)} />
          <List.Item.Detail.Metadata.Label title="Created" text={formatTimestamp(entry.createdAt)} />
          <List.Item.Detail.Metadata.Separator />
          <List.Item.Detail.Metadata.Label title="Repository" text={repo} />
        </List.Item.Detail.Metadata>
      }
    />
  );
}

function StickyDiskDetail({ repo, disk }: { repo: string; disk: StickyDisk }) {
  return (
    <List.Item.Detail
      markdown={keyMarkdown(disk.key)}
      metadata={
        <List.Item.Detail.Metadata>
          {disk.type && (
            <List.Item.Detail.Metadata.TagList title="Type">
              <List.Item.Detail.Metadata.TagList.Item text={disk.type} color={Color.Orange} />
            </List.Item.Detail.Metadata.TagList>
          )}
          <List.Item.Detail.Metadata.Label title="Size" text={formatSizeMb(disk.sizeMb)} />
          {disk.architecture && <List.Item.Detail.Metadata.Label title="Architecture" text={disk.architecture} />}
          {disk.region && <List.Item.Detail.Metadata.Label title="Region" text={disk.region} />}
          <List.Item.Detail.Metadata.Separator />
          <List.Item.Detail.Metadata.Label title="Last Used" text={formatTimestamp(disk.lastUsedAt)} />
          <List.Item.Detail.Metadata.Label title="Created" text={formatTimestamp(disk.createdAt)} />
          <List.Item.Detail.Metadata.Separator />
          <List.Item.Detail.Metadata.Label title="Repository" text={repo} />
        </List.Item.Detail.Metadata>
      }
    />
  );
}
