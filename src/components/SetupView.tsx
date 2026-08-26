import { Action, ActionPanel, Icon, List, openExtensionPreferences, showToast, Toast, Keyboard } from "@raycast/api";
import { ReactNode } from "react";
import { launchLogin, Organization } from "../blacksmith/auth";
import { UseSetupResult } from "../hooks/useSetup";
import { ErrorView } from "./ErrorView";

const INSTALL_DOCS_URL = "https://docs.blacksmith.sh/blacksmith-cli/overview";

function CliMissingView({ onRetry }: { onRetry: () => void }) {
  return (
    <List>
      <List.EmptyView
        icon={Icon.Terminal}
        title="Blacksmith CLI Required"
        description={
          "The Blacksmith Raycast extension uses the official Blacksmith CLI.\n" +
          "Install it with: curl -fsSL https://get.blacksmith.sh | sh"
        }
        actions={
          <ActionPanel>
            <Action.OpenInBrowser title="Install Instructions" url={INSTALL_DOCS_URL} />
            <Action.CopyToClipboard title="Copy Install Command" content="curl -fsSL https://get.blacksmith.sh | sh" />
            <Action title="Configure CLI Location" icon={Icon.Gear} onAction={openExtensionPreferences} />
            <Action
              title="Retry Detection"
              icon={Icon.ArrowClockwise}
              shortcut={Keyboard.Shortcut.Common.Refresh}
              onAction={onRetry}
            />
          </ActionPanel>
        }
      />
    </List>
  );
}

function UnauthenticatedView({ onRecheck }: { onRecheck: () => void }) {
  async function authenticate() {
    try {
      await launchLogin();
      await showToast({
        style: Toast.Style.Success,
        title: "Browser authentication started",
        message: "Complete the login, then recheck status (⌘R)",
      });
    } catch (error) {
      await showToast({
        style: Toast.Style.Failure,
        title: "Couldn't start authentication",
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return (
    <List>
      <List.EmptyView
        icon={Icon.Key}
        title="Blacksmith isn't authenticated"
        description="Authenticate the Blacksmith CLI to use this extension."
        actions={
          <ActionPanel>
            <Action title="Authenticate" icon={Icon.Key} onAction={authenticate} />
            <Action.OpenInBrowser title="Open Documentation" url={INSTALL_DOCS_URL} />
            <Action
              title="Recheck Status"
              icon={Icon.ArrowClockwise}
              shortcut={Keyboard.Shortcut.Common.Refresh}
              onAction={onRecheck}
            />
          </ActionPanel>
        }
      />
    </List>
  );
}

function OrganizationPicker({
  organizations,
  onSelect,
}: {
  organizations: Organization[];
  onSelect: (slug: string) => void;
}) {
  return (
    <List searchBarPlaceholder="Select an organization">
      <List.Section title="Organization">
        {organizations.map((org) => (
          <List.Item
            key={org.slug}
            icon={Icon.Building}
            title={org.name}
            subtitle={org.slug !== org.name ? org.slug : undefined}
            actions={
              <ActionPanel>
                <Action title="Select Organization" icon={Icon.Check} onAction={() => onSelect(org.slug)} />
              </ActionPanel>
            }
          />
        ))}
      </List.Section>
      {organizations.length === 0 && (
        <List.EmptyView
          icon={Icon.Building}
          title="No organizations found"
          description="The Blacksmith CLI didn't report any organizations for this account."
        />
      )}
    </List>
  );
}

/**
 * Wraps a command's content behind the setup preconditions.
 * Renders the recovery flows (CLI missing, unauthenticated, org selection)
 * and only calls `children(org)` when everything is ready.
 */
export function SetupGuard({ setup, children }: { setup: UseSetupResult; children: (org: string) => ReactNode }) {
  const { state, revalidate, selectOrganization } = setup;

  switch (state.status) {
    case "loading":
      return <List isLoading />;
    case "cli-missing":
      return <CliMissingView onRetry={revalidate} />;
    case "unauthenticated":
      return <UnauthenticatedView onRecheck={revalidate} />;
    case "needs-org":
      return <OrganizationPicker organizations={state.organizations} onSelect={selectOrganization} />;
    case "error":
      return <ErrorView error={state.error} onRetry={revalidate} />;
    case "ready":
      return <>{children(state.org)}</>;
  }
}
