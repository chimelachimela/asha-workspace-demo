import {
  createDemoSeed,
  deriveCampaignSegments,
  deriveFinanceData,
  deriveOverviewData,
  deriveTeamWithCounts,
  type DemoState,
} from "./demo-seed";

const globalForDemo = globalThis as typeof globalThis & {
  __ashaDemoState?: DemoState;
};

export function getDemoServerState(): DemoState {
  if (!globalForDemo.__ashaDemoState) {
    globalForDemo.__ashaDemoState = createDemoSeed();
  }
  return globalForDemo.__ashaDemoState;
}

export function resetDemoServerState(): DemoState {
  globalForDemo.__ashaDemoState = createDemoSeed();
  return globalForDemo.__ashaDemoState;
}

export function getServerOverview() {
  return deriveOverviewData(getDemoServerState());
}

export function getServerFinance() {
  return deriveFinanceData(getDemoServerState());
}

export function getServerCampaigns() {
  const state = getDemoServerState();
  return {
    campaigns: state.campaigns,
    segments: deriveCampaignSegments(state),
  };
}

export function getServerTeam() {
  return deriveTeamWithCounts(getDemoServerState());
}
