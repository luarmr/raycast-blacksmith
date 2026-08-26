import { DEFAULT_ANALYSIS_PERIOD } from "./blacksmith/periods";
import { CostOverviewView } from "./components/CostOverviewView";
import { SetupGuard } from "./components/SetupView";
import { useSetup } from "./hooks/useSetup";

export default function CiCostsCommand() {
  const setup = useSetup();
  return (
    <SetupGuard setup={setup}>
      {(org) => <CostOverviewView org={org} initialPeriod={DEFAULT_ANALYSIS_PERIOD} />}
    </SetupGuard>
  );
}
