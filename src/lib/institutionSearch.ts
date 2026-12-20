import type {InstitutionDirectoryItem} from '../types/finance';

export interface InstitutionSearchGroup {
  label: string;
  items: InstitutionDirectoryItem[];
}

export type InstitutionSearchResult =
  | {mode: 'grouped'; sections: InstitutionSearchGroup[]}
  | {mode: 'flat'; items: InstitutionDirectoryItem[]};

/**
 * Filters the institution directory by query.
 * - When `query` is empty, preserves category-grouped sections for browsing.
 * - When `query` is non-empty, returns a single flat, unified list so matches
 *   across categories (e.g. "cash" -> GCash, Cash App, Physical Cash) stay tight
 *   with zero fragmented category headers or vertical gaps.
 */
export function buildInstitutionSearchResults(
  directory: ReadonlyArray<InstitutionDirectoryItem>,
  query: string
): InstitutionSearchResult {
  const q = query.trim().toLowerCase();
  if (!q) {
    const groups = new Map<string, InstitutionDirectoryItem[]>();
    for (const item of directory) {
      const list = groups.get(item.group);
      if (list) list.push(item);
      else groups.set(item.group, [item]);
    }
    return {
      mode: 'grouped',
      sections: Array.from(groups.entries()).map(([label, items]) => ({label, items})),
    };
  }

  const items = directory.filter(
    (item) =>
      item.name.toLowerCase().includes(q) ||
      item.institution.toLowerCase().includes(q) ||
      item.group.toLowerCase().includes(q) ||
      item.keywords.some((kw) => kw.toLowerCase().includes(q))
  );

  return {mode: 'flat', items};
}
