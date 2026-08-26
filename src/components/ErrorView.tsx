import { Action, ActionPanel, Icon, List, Keyboard } from "@raycast/api";
import { BlacksmithError } from "../blacksmith/errors";

/** Full-view error state with a retry action. */
export function ErrorView({ error, onRetry }: { error: Error; onRetry?: () => void }) {
  const title = error instanceof BlacksmithError ? error.title : "Something Went Wrong";
  return (
    <List>
      <List.EmptyView
        icon={Icon.Warning}
        title={title}
        description={error.message}
        actions={
          onRetry ? (
            <ActionPanel>
              <Action
                title="Retry"
                icon={Icon.ArrowClockwise}
                shortcut={Keyboard.Shortcut.Common.Refresh}
                onAction={onRetry}
              />
            </ActionPanel>
          ) : undefined
        }
      />
    </List>
  );
}
