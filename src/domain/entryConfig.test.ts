import { beforeEach, describe, expect, test } from 'vitest';
import { db } from '../db';
import {
  addCategoryToGroup,
  deleteCategoryFromGroup,
  deleteCategoryGroup,
  loadCategoryGroups,
  saveCategoryGroup,
  updateCategoryInGroup,
} from './entryConfig';

describe('hierarchical category groups domain', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
  });

  test('loads defaults with expected groups and supports full group/category CRUD', async () => {
    const initial = await loadCategoryGroups();
    expect(initial.some((g) => g.title === 'Income')).toBe(true);
    expect(initial.some((g) => g.title === 'Essentials')).toBe(true);
    expect(initial.some((g) => g.title === 'Food & Drinks')).toBe(true);

    const withCustom = await saveCategoryGroup({
      title: 'Pets & Care',
      emoji: '🐾',
      color: '#7C3AED',
      type: 'expense',
    });
    const createdGroup = withCustom.find((g) => g.title === 'Pets & Care');
    expect(createdGroup).toBeTruthy();

    const withItem = await addCategoryToGroup(createdGroup!.id, {
      name: 'Vet Clinic',
      emoji: '🩺',
    });
    expect(
      withItem.find((g) => g.id === createdGroup!.id)?.items.map((i) => i.name)
    ).toContain('Vet Clinic');

    const renamedItem = await updateCategoryInGroup(
      createdGroup!.id,
      'Vet Clinic',
      { name: 'Pet Health', emoji: '💊' }
    );
    expect(
      renamedItem
        .find((g) => g.id === createdGroup!.id)
        ?.items.map((i) => i.name)
    ).toContain('Pet Health');

    const afterItemDelete = await deleteCategoryFromGroup(
      createdGroup!.id,
      'Pet Health'
    );
    expect(
      afterItemDelete.find((g) => g.id === createdGroup!.id)?.items.length
    ).toBe(0);

    const afterGroupDelete = await deleteCategoryGroup(createdGroup!.id);
    expect(afterGroupDelete.some((g) => g.id === createdGroup!.id)).toBe(false);
  });
});
