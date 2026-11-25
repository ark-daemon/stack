export interface AutoTourCheckParams {
  authLoading: boolean;
  dataLoading: boolean;
  userId?: string | null;
  nameConfirmed?: boolean | null;
  onboardingComplete?: boolean | null;
  alreadySeenLocally: boolean;
  search?: string;
}

export const getInteractiveTourStorageKey = (userId: string): string =>
  `stakd_interactive_tour_seen_${userId}`;

export const shouldAutoLaunchInteractiveTour = ({
  authLoading,
  dataLoading,
  userId,
  nameConfirmed,
  onboardingComplete,
  alreadySeenLocally,
  search = '',
}: AutoTourCheckParams): boolean => {
  if (authLoading || dataLoading) return false;
  if (!userId) return false;
  if (nameConfirmed === false) return false;
  if (onboardingComplete !== false) return false;
  if (alreadySeenLocally) return false;

  if (search) {
    const params = new URLSearchParams(search);
    if (params.get('autostart') === '1') return false;
  }

  return true;
};
