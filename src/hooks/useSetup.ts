import { useCallback, useEffect, useState } from "react";
import { AuthStatus, getAuthStatus, Organization } from "../blacksmith/auth";
import { BlacksmithError, CliNotFoundError } from "../blacksmith/errors";
import { isCliInstalled } from "../blacksmith/executable";
import { getSelectedOrganization, setSelectedOrganization } from "../blacksmith/organization";

export type SetupState =
  | { status: "loading" }
  | { status: "cli-missing" }
  | { status: "unauthenticated" }
  | { status: "needs-org"; organizations: Organization[] }
  | { status: "ready"; org: string; organizations: Organization[] }
  | { status: "error"; error: BlacksmithError | Error };

export interface UseSetupResult {
  state: SetupState;
  revalidate: () => void;
  selectOrganization: (slug: string) => Promise<void>;
}

/**
 * Establishes the preconditions every command shares:
 * CLI installed → authenticated → organization selected.
 */
export function useSetup(): UseSetupResult {
  const [state, setState] = useState<SetupState>({ status: "loading" });
  const [generation, setGeneration] = useState(0);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        if (!(await isCliInstalled())) {
          if (!cancelled) setState({ status: "cli-missing" });
          return;
        }

        let auth: AuthStatus;
        try {
          auth = await getAuthStatus();
        } catch (error) {
          if (error instanceof CliNotFoundError) {
            if (!cancelled) setState({ status: "cli-missing" });
            return;
          }
          throw error;
        }

        if (!auth.authenticated) {
          if (!cancelled) setState({ status: "unauthenticated" });
          return;
        }

        const persisted = await getSelectedOrganization();
        const organizations = auth.organizations;

        // Keep a persisted org only if it's still available (or if the CLI
        // didn't enumerate orgs at all, in which case trust the selection).
        const persistedValid =
          persisted !== undefined &&
          (organizations.length === 0 || organizations.some((org) => org.slug === persisted));

        if (persistedValid && persisted) {
          if (!cancelled) setState({ status: "ready", org: persisted, organizations });
          return;
        }

        if (organizations.length === 1) {
          await setSelectedOrganization(organizations[0].slug);
          if (!cancelled) setState({ status: "ready", org: organizations[0].slug, organizations });
          return;
        }

        if (!cancelled) setState({ status: "needs-org", organizations });
      } catch (error) {
        if (!cancelled) {
          setState({ status: "error", error: error instanceof Error ? error : new Error(String(error)) });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [generation]);

  const revalidate = useCallback(() => {
    setState({ status: "loading" });
    setGeneration((current) => current + 1);
  }, []);

  const selectOrganization = useCallback(async (slug: string) => {
    await setSelectedOrganization(slug);
    setState({ status: "loading" });
    setGeneration((current) => current + 1);
  }, []);

  return { state, revalidate, selectOrganization };
}
