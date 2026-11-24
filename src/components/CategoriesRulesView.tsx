import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  GripVertical,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from '@ui-sdk/react/collapsible';
import { Field, FieldLabel } from '@ui-sdk/react/field';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from '@ui-sdk/react/select';
import {
  addCategoryToGroup,
  deleteCategoryFromGroup,
  deleteCategoryGroup,
  GROUP_COLOR_SWATCHES,
  loadCategoryGroups,
  saveCategoryGroup,
  updateCategoryInGroup,
  type CategoryGroupConfig,
} from '../domain/entryConfig';
import { previewQuickEntry } from '../domain/quickEntry';
import { type Account, type CurrencyCode } from '../db';
import { EmojiPickerPopoverField } from './EmojiPickerPanel';
import { SegmentedControl } from './SegmentedControl';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';
import { Input } from './ui/input';
import { cn, formatCurrency } from '../lib/utils';

interface CategoriesRulesViewProps {
  accounts: Account[];
  categorySpending: Map<string, number>;
  displayCurrency: CurrencyCode;
  usdToPhp: number;
}

export const CategoriesRulesView: React.FC<CategoriesRulesViewProps> = ({
  accounts,
  categorySpending,
  displayCurrency,
  usdToPhp,
}) => {
  const [scope, setScope] = useState<'all' | 'expense' | 'income'>('all');
  const [groups, setGroups] = useState<CategoryGroupConfig[]>([]);
  const [collapsedMap, setCollapsedMap] = useState<Record<string, boolean>>({});
  const [samplePhrase, setSamplePhrase] = useState('150 grab to bgc gcash');

  // Add / Edit Group dialog state
  const [groupDialogOpen, setGroupDialogOpen] = useState(false);
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [groupTitle, setGroupTitle] = useState('');
  const [groupEmoji, setGroupEmoji] = useState('🏠');
  const [groupColor, setGroupColor] = useState('#9A5B0C');
  const [groupType, setGroupType] = useState<'expense' | 'income'>('expense');

  // Add / Edit Category dialog state
  const [catDialogOpen, setCatDialogOpen] = useState(false);
  const [catTargetGroupId, setCatTargetGroupId] = useState<string>('');
  const [editingCatOldName, setEditingCatOldName] = useState<string | null>(null);
  const [catName, setCatName] = useState('');
  const [catEmoji, setCatEmoji] = useState('🏷️');
  const [catColor, setCatColor] = useState('#9A5B0C');

  useEffect(() => {
    void loadCategoryGroups().then(setGroups);
  }, []);

  const rulePreview = useMemo(
    () => previewQuickEntry(samplePhrase, accounts, usdToPhp),
    [samplePhrase, accounts, usdToPhp]
  );

  const visibleGroups = useMemo(() => {
    if (scope === 'all') return groups;
    return groups.filter((g) => g.type === scope);
  }, [groups, scope]);

  const groupSelectItems = useMemo(
    () => groups.map((g) => ({ value: g.id, label: `${g.emoji} ${g.title}` })),
    [groups]
  );

  const openAddGroupDialog = () => {
    setEditingGroupId(null);
    setGroupTitle('');
    setGroupEmoji('✨');
    setGroupColor('#9A5B0C');
    setGroupType(scope === 'income' ? 'income' : 'expense');
    setGroupDialogOpen(true);
  };

  const openEditGroupDialog = (group: CategoryGroupConfig) => {
    setEditingGroupId(group.id);
    setGroupTitle(group.title);
    setGroupEmoji(group.emoji);
    setGroupColor(group.color || '#9A5B0C');
    setGroupType(group.type);
    setGroupDialogOpen(true);
  };

  const handleSaveGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = groupTitle.trim();
    if (!clean) return;
    const next = await saveCategoryGroup({
      id: editingGroupId || undefined,
      title: clean,
      emoji: groupEmoji,
      color: groupColor,
      type: groupType,
    });
    setGroups(next);
    setGroupDialogOpen(false);
    toast.success(editingGroupId ? `Updated "${clean}"` : `Added group "${clean}"`);
  };

  const handleDeleteGroup = async (group: CategoryGroupConfig) => {
    const next = await deleteCategoryGroup(group.id);
    setGroups(next);
    toast.success(`Removed group "${group.title}"`);
  };

  const openAddCategoryDialog = (preselectedGroupId?: string) => {
    const fallbackGroup =
      groups.find((g) => g.id === preselectedGroupId) ||
      visibleGroups[0] ||
      groups[0];
    setCatTargetGroupId(fallbackGroup?.id || '');
    setEditingCatOldName(null);
    setCatName('');
    setCatEmoji(fallbackGroup?.emoji || '🏷️');
    setCatColor(fallbackGroup?.color || '#9A5B95');
    setCatDialogOpen(true);
  };

  const openEditCategoryDialog = (
    group: CategoryGroupConfig,
    item: { name: string; emoji: string; color?: string }
  ) => {
    setCatTargetGroupId(group.id);
    setEditingCatOldName(item.name);
    setCatName(item.name);
    setCatEmoji(item.emoji);
    setCatColor(item.color || group.color || '#9A5B0C');
    setCatDialogOpen(true);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = catName.trim();
    if (!clean || !catTargetGroupId) return;

    let next: CategoryGroupConfig[];
    if (editingCatOldName) {
      next = await updateCategoryInGroup(catTargetGroupId, editingCatOldName, {
        name: clean,
        emoji: catEmoji,
        color: catColor,
      });
      toast.success(`Updated category "${clean}"`);
    } else {
      next = await addCategoryToGroup(catTargetGroupId, {
        name: clean,
        emoji: catEmoji,
        color: catColor,
      });
      toast.success(`Added category "${clean}"`);
    }

    setGroups(next);
    setCatDialogOpen(false);
  };

  const handleDeleteCategory = async (groupId: string, name: string) => {
    const next = await deleteCategoryFromGroup(groupId, name);
    setGroups(next);
    toast.success(`Deleted category "${name}"`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Categories
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
            Organize income and expense category groups
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <SegmentedControl
            value={scope}
            onChange={setScope}
            ariaLabel="Filter category types"
            itemClassName="text-xs py-1! px-3! font-semibold"
            options={[
              { value: 'all', label: 'All' },
              { value: 'expense', label: 'Expenses' },
              { value: 'income', label: 'Income' },
            ]}
          />
          <Button
            type="button"
            variant="outline"
            onClick={openAddGroupDialog}
            className="rounded-xl gap-1.5 font-semibold"
          >
            <Plus className="size-4" aria-hidden="true" />
            <span>Add Group</span>
          </Button>
          <Button
            type="button"
            onClick={() => openAddCategoryDialog()}
            className="rounded-xl gap-1.5 font-semibold"
          >
            <Plus className="size-4" aria-hidden="true" />
            <span>Add Category</span>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 space-y-4">
          {visibleGroups.map((group) => {
            const isOpen = !collapsedMap[group.id];
            const accent = group.color || '#9A5B0C';
            return (
              <Card
                key={group.id}
                className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl ring-0 overflow-hidden"
              >
                <Collapsible
                  open={isOpen}
                  onOpenChange={(open) =>
                    setCollapsedMap((prev) => ({ ...prev, [group.id]: !open }))
                  }
                >
                  <div className="flex items-center justify-between px-4 py-3.5 gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="size-9 rounded-full flex items-center justify-center text-base shrink-0 border"
                        style={{
                          backgroundColor: `${accent}18`,
                          borderColor: `${accent}35`,
                        }}
                      >
                        {group.emoji}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h2 className="text-sm font-bold text-[var(--text-primary)] truncate">
                            {group.title}
                          </h2>
                          <Badge
                            variant="secondary"
                            className="text-[10px] font-semibold uppercase"
                          >
                            {group.type}
                          </Badge>
                        </div>
                        <p className="text-xs text-[var(--text-muted)]">
                          {group.items.length}{' '}
                          {group.items.length === 1 ? 'category' : 'categories'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <CollapsibleTrigger
                        aria-label={`Toggle ${group.title} category group`}
                        className="size-8 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                      >
                        {isOpen ? (
                          <ChevronUp className="size-4" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="size-4" aria-hidden="true" />
                        )}
                      </CollapsibleTrigger>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Edit group ${group.title}`}
                        onClick={() => openEditGroupDialog(group)}
                      >
                        <Pencil className="size-3.5" aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Delete group ${group.title}`}
                        onClick={() => handleDeleteGroup(group)}
                        className="text-[var(--text-muted)] hover:text-[var(--debt-rose)]"
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>

                  <CollapsiblePanel>
                    <div className="border-t border-[var(--border-subtle)] px-4 py-2.5 space-y-1">
                      {group.items.map((item) => {
                        const spent = categorySpending.get(item.name) || 0;
                        const itemColor = item.color || accent;
                        return (
                          <div
                            key={item.name}
                            className="group flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-[var(--bg-elevated)] transition-colors gap-3"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <GripVertical
                                className="size-3.5 text-[var(--text-muted)]/50 shrink-0"
                                aria-hidden="true"
                              />
                              <span
                                className="size-7 rounded-full flex items-center justify-center text-sm shrink-0"
                                style={{ backgroundColor: `${itemColor}1F` }}
                              >
                                {item.emoji}
                              </span>
                              <span className="text-sm font-medium text-[var(--text-primary)] truncate">
                                {item.name}
                              </span>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {spent > 0 && (
                                <span className="text-xs font-semibold tabular-nums text-[var(--text-secondary)]">
                                  {formatCurrency(spent, displayCurrency)}
                                </span>
                              )}
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                aria-label={`Edit category ${item.name}`}
                                onClick={() => openEditCategoryDialog(group, item)}
                              >
                                <Pencil className="size-3.5" aria-hidden="true" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                aria-label={`Delete category ${item.name}`}
                                onClick={() =>
                                  handleDeleteCategory(group.id, item.name)
                                }
                                className="text-[var(--text-muted)] hover:text-[var(--debt-rose)]"
                              >
                                <Trash2 className="size-3.5" aria-hidden="true" />
                              </Button>
                            </div>
                          </div>
                        );
                      })}

                      <button
                        type="button"
                        onClick={() => openAddCategoryDialog(group.id)}
                        className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--brand-primary-hover)] rounded-xl hover:bg-[var(--brand-tint)]/60 transition-colors"
                      >
                        <Plus className="size-3.5" aria-hidden="true" />
                        <span>Add category</span>
                      </button>
                    </div>
                  </CollapsiblePanel>
                </Collapsible>
              </Card>
            );
          })}
        </div>

        <div className="xl:col-span-4 space-y-5">
          <Card className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl ring-0">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-bold flex items-center gap-2">
                <Sparkles
                  className="size-4 text-[var(--brand-primary)]"
                  aria-hidden="true"
                />
                <span>Auto-Tagging Matcher Test</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-xs text-[var(--text-muted)]">
                Test how quick phrases automatically match merchants and e-wallets
                to categories:
              </p>
              <Input
                type="text"
                aria-label="Test quick phrase matcher"
                value={samplePhrase}
                onChange={(e) => setSamplePhrase(e.target.value)}
                placeholder="e.g. 4280 meralco bpi"
              />
              {rulePreview ? (
                <div className="p-3 rounded-xl bg-[var(--brand-tint)] border border-[var(--brand-primary)]/20 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--text-muted)]">Matched Category:</span>
                    <span className="font-bold text-[var(--brand-primary-hover)]">
                      {rulePreview.category}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--text-muted)]">Matched Account:</span>
                    <span className="font-semibold text-[var(--text-primary)]">
                      {rulePreview.sourceAccountName}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--text-muted)]">Parsed Type:</span>
                    <span className="capitalize font-semibold">{rulePreview.type}</span>
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-[var(--bg-elevated)] text-xs text-[var(--text-muted)]">
                  Include an amount and keyword (e.g. &ldquo;378 grab&rdquo;).
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Add / Edit Group Modal */}
      <Dialog open={groupDialogOpen} onOpenChange={setGroupDialogOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl bg-card border-border">
          <DialogHeader>
            <DialogTitle>
              {editingGroupId ? 'Edit Group' : 'Add Group'}
            </DialogTitle>
            <DialogDescription>
              {editingGroupId
                ? "Update this group's details."
                : 'Create a custom category group for income or expenses.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveGroup} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="group-name-input"
                className="text-xs font-semibold text-[var(--text-primary)]"
              >
                Name
              </label>
              <div className="flex items-center gap-2.5">
                <EmojiPickerPopoverField
                  selectedEmoji={groupEmoji}
                  accentColor={groupColor}
                  onSelect={setGroupEmoji}
                  buttonAriaLabel="Choose category group icon"
                  searchAriaLabel="Search category group emoji"
                />
                <Input
                  id="group-name-input"
                  type="text"
                  required
                  value={groupTitle}
                  onChange={(e) => setGroupTitle(e.target.value)}
                  placeholder="e.g. Travel, Pets, Side Hustle"
                  className="flex-1 rounded-xl"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-[var(--text-primary)] block">
                Type
              </span>
              <SegmentedControl
                value={groupType}
                onChange={setGroupType}
                ariaLabel="Category group type"
                itemClassName="text-xs py-1! font-semibold"
                options={[
                  { value: 'expense', label: 'Expense' },
                  { value: 'income', label: 'Income' },
                ]}
              />
            </div>

            <div className="space-y-2">
              <span className="text-xs font-semibold text-[var(--text-primary)] block">
                Color
              </span>
              <div className="p-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] grid grid-cols-9 gap-2">
                {GROUP_COLOR_SWATCHES.map((swatch) => {
                  const active =
                    groupColor.toLowerCase() === swatch.toLowerCase();
                  return (
                    <button
                      key={swatch}
                      type="button"
                      aria-label={`Choose group color ${swatch}`}
                      onClick={() => setGroupColor(swatch)}
                      style={{ backgroundColor: swatch }}
                      className={cn(
                        'size-7 rounded-lg flex items-center justify-center transition-transform hover:scale-105',
                        active && 'ring-2 ring-offset-2 ring-[var(--text-primary)]'
                      )}
                    >
                      {active && (
                        <Check
                          className="size-3.5 text-white drop-shadow"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setGroupDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={!groupTitle.trim()}>
                <Check className="size-4 mr-1" aria-hidden="true" />
                <span>{editingGroupId ? 'Save Changes' : 'Create Group'}</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add / Edit Category Modal */}
      <Dialog open={catDialogOpen} onOpenChange={setCatDialogOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl bg-card border-border">
          <DialogHeader>
            <DialogTitle>
              {editingCatOldName ? 'Edit Category' : 'Add Category'}
            </DialogTitle>
            <DialogDescription>
              Organize items inside a parent category group.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveCategory} className="space-y-4">
            <Field>
              <FieldLabel className="text-xs font-semibold text-[var(--text-primary)]">
                Parent category group
              </FieldLabel>
              <Select
                value={catTargetGroupId}
                onValueChange={(v) => v && setCatTargetGroupId(v)}
                items={groupSelectItems}
                disabled={Boolean(editingCatOldName)}
              >
                <SelectTrigger className="w-full h-10 px-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {groupSelectItems.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      <SelectItemIndicator />
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <div className="space-y-1.5">
              <label
                htmlFor="cat-name-input"
                className="text-xs font-semibold text-[var(--text-primary)]"
              >
                Category Name
              </label>
              <div className="flex items-center gap-2.5">
                <EmojiPickerPopoverField
                  selectedEmoji={catEmoji}
                  accentColor={catColor}
                  onSelect={setCatEmoji}
                  buttonAriaLabel="Choose category icon"
                  searchAriaLabel="Search category emoji"
                />
                <Input
                  id="cat-name-input"
                  type="text"
                  required
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="e.g. Milk Tea, Vet Bills"
                  className="flex-1 rounded-xl"
                />
              </div>
            </div>

            <div className="space-y-2">
              <span className="text-xs font-semibold text-[var(--text-primary)] block">
                Color
              </span>
              <div className="p-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] grid grid-cols-9 gap-2">
                {GROUP_COLOR_SWATCHES.map((swatch) => {
                  const active = catColor.toLowerCase() === swatch.toLowerCase();
                  return (
                    <button
                      key={swatch}
                      type="button"
                      aria-label={`Choose category color ${swatch}`}
                      onClick={() => setCatColor(swatch)}
                      style={{ backgroundColor: swatch }}
                      className={cn(
                        'size-7 rounded-lg flex items-center justify-center transition-transform hover:scale-105',
                        active && 'ring-2 ring-offset-2 ring-[var(--text-primary)]'
                      )}
                    >
                      {active && (
                        <Check
                          className="size-3.5 text-white drop-shadow"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setCatDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={!catName.trim()}>
                <Check className="size-4 mr-1" aria-hidden="true" />
                <span>
                  {editingCatOldName ? 'Save Changes' : 'Add Category'}
                </span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};
