import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getInteractiveTourStorageKey,
  shouldAutoLaunchInteractiveTour,
} from './onboarding';

test('auto-launches Interactive Tour on first login when onboarding is incomplete', () => {
  assert.equal(
    shouldAutoLaunchInteractiveTour({
      authLoading: false,
      dataLoading: false,
      userId: 'user-123',
      onboardingComplete: false,
      alreadySeenLocally: false,
    }),
    true
  );
});

test('does not auto-launch when onboarding is already complete', () => {
  assert.equal(
    shouldAutoLaunchInteractiveTour({
      authLoading: false,
      dataLoading: false,
      userId: 'user-123',
      onboardingComplete: true,
      alreadySeenLocally: false,
    }),
    false
  );
});

test('does not auto-launch when already seen in localStorage', () => {
  assert.equal(
    shouldAutoLaunchInteractiveTour({
      authLoading: false,
      dataLoading: false,
      userId: 'user-123',
      onboardingComplete: false,
      alreadySeenLocally: true,
    }),
    false
  );
});

test('skips auto-launch while loading, unauthenticated, or when autostart=1 is set', () => {
  assert.equal(
    shouldAutoLaunchInteractiveTour({
      authLoading: true,
      dataLoading: false,
      userId: 'user-123',
      onboardingComplete: false,
      alreadySeenLocally: false,
    }),
    false
  );

  assert.equal(
    shouldAutoLaunchInteractiveTour({
      authLoading: false,
      dataLoading: false,
      userId: null,
      onboardingComplete: false,
      alreadySeenLocally: false,
    }),
    false
  );

  assert.equal(
    shouldAutoLaunchInteractiveTour({
      authLoading: false,
      dataLoading: false,
      userId: 'user-123',
      onboardingComplete: false,
      alreadySeenLocally: false,
      search: '?autostart=1',
    }),
    false
  );
});

test('builds user-scoped Interactive Tour storage key', () => {
  assert.equal(getInteractiveTourStorageKey('abc'), 'stakd_interactive_tour_seen_abc');
});

test('skips auto-launch until user confirms their display name', () => {
  assert.equal(
    shouldAutoLaunchInteractiveTour({
      authLoading: false,
      dataLoading: false,
      userId: 'user-123',
      nameConfirmed: false,
      onboardingComplete: false,
      alreadySeenLocally: false,
    }),
    false
  );

  assert.equal(
    shouldAutoLaunchInteractiveTour({
      authLoading: false,
      dataLoading: false,
      userId: 'user-123',
      nameConfirmed: true,
      onboardingComplete: false,
      alreadySeenLocally: false,
    }),
    true
  );
});
