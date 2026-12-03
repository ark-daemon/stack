import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getInteractiveTourStorageKey,
  shouldAutoLaunchInteractiveTour,
} from './onboarding';
import {
  STARTER_ACCOUNT_TEMPLATES,
  STARTER_CATEGORIES,
  STARTER_CATEGORY_GROUPS,
  getPinnedStarterCategoryIds,
} from './seedData';
import type {CommuteStyle} from '../types/finance';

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

test('STARTER_CATEGORY_GROUPS and STARTER_CATEGORIES are valid, unique, and lifestyle-pinnable', () => {
  const groupIds = new Set(STARTER_CATEGORY_GROUPS.map((g) => g.id));
  assert.equal(groupIds.size, STARTER_CATEGORY_GROUPS.length);

  const catIds = new Set<string>();
  for (const cat of STARTER_CATEGORIES) {
    assert.equal(catIds.has(cat.id), false, `Duplicate starter category id: ${cat.id}`);
    catIds.add(cat.id);
    assert.equal(groupIds.has(cat.groupId), true, `Missing group ${cat.groupId} for ${cat.id}`);
  }

  const styles: CommuteStyle[] = ['commute', 'drive', 'both', 'wfh'];
  for (const style of styles) {
    const pinned = getPinnedStarterCategoryIds(style);
    assert.equal(pinned.length, 9);
    for (const id of pinned) {
      assert.equal(catIds.has(id), true, `Pinned id ${id} for ${style} not in STARTER_CATEGORIES`);
    }
  }

  assert.equal(STARTER_ACCOUNT_TEMPLATES.length, 5);
});
