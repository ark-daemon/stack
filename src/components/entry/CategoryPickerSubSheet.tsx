import React, { useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Plus, Search } from 'lucide-react';
import {
  type CategoryGroup,
  type CustomCategoryEntry,
  EXPENSE_CATEGORY_GROUPS,
  INCOME_CATEGORY_GROUPS,
  loadCustomCategories,
  saveCustomCategory,
} from '../../domain/entryConfig';
import { Button } from '../ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import { Input } from '../ui/input';
import { cn } from '../../lib/utils';

interface CategoryPickerSubSheetProps {
  isOpen: boolean;
  txType: 'expense' | 'income' | 'transfer';
  selectedCategory: string;
  onSelect: (category: string) => void;
  onClose: () => void;
}

export const CategoryPickerSubSheet: React.FC<CategoryPickerSubSheetProps> = ({
  isOpen,
  txType,
  selectedCategory,
  onSelect,
  onClose,
}) => {
  const [search, setSearch] = useState('');
  const [customCategories, setCustomCategories] = useState<CustomCategoryEntry[]>([]);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [isAddingCustom, setIsAddingCustom] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');

  useEffect(() => {
    if (isOpen) {
      setSearch('');
      setIsAddingCustom(false);
      setNewCategoryName('');
      void loadCustomCategories().then(setCustomCategories);
    }
  }, [isOpen]);

  const effectiveType: 'expense' | 'income' =
    txType === 'income' ? 'income' : 'expense';

  const groups: CategoryGroup[] = useMemo(() => {
    const base =
      effectiveType === 'income'
        ? INCOME_CATEGORY_GROUPS
        : EXPENSE_CATEGORY_GROUPS;

    const customForType = customCategories
      .filter((c) => c.type === effectiveType)
      .map((c) => ({ name: c.name, emoji: '🏷️' }));

    const allGroups =
      customForType.length > 0
        ? [
            ...base,
            { id: 'custom', title: 'CUSTOM', emoji: '✨', items: customForType },
          ]
        : base;

    const q = search.trim().toLowerCase();
    if (!q) return allGroups;

    return allGroups
      .map((g) => ({
        ...g,
        items: g.items.filter((item) => item.name.toLowerCase().includes(q)),
      }))
      .filter((g) => g.items.length > 0);
  }, [effectiveType, customCategories, search]);

  const handleCreateCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newCategoryName.trim();
    if (!clean) return;
    const updated = await saveCustomCategory(clean, effectiveType);
    setCustomCategories(updated);
    onSelect(clean);
    onClose();
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="sm:max-w-md max-h-[84dvh] flex flex-col p-0 gap-0 rounded-2xl overflow-hidden bg-card border-border">
        <DialogHeader className="px-5 py-3.5 border-b border-border shrink-0">
          <div className="flex items-center justify-between pr-8">
            <DialogTitle className="text-base font-bold">
              Categories
            </DialogTitle>
            <Button
              type="button"
              variant="secondary"
              size="icon-sm"
              aria-label="Add custom category"
              onClick={() => setIsAddingCustom((v) => !v)}
              title="Add custom category"
            >
              <Plus className="size-4" />
            </Button>
          </div>
          <DialogDescription className="sr-only">
            Choose or create a transaction category
          </DialogDescription>

          {isAddingCustom && (
            <form onSubmit={handleCreateCustom} className="mt-3 flex gap-2">
              <Input
                type="text"
                autoFocus
                aria-label="New category name"
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="New category name (e.g. Pets)"
                className="flex-1 min-w-0"
              />
              <Button
                type="submit"
                disabled={!newCategoryName.trim()}
                size="sm"
              >
                Add
              </Button>
            </form>
          )}
        </DialogHeader>

        <div className="flex-1 overflow-y-auto px-5 py-3 space-y-4">
          {groups.length === 0 ? (
            <div className="py-8 text-center text-xs text-muted-foreground">
              No matching category. Tap + above to create “{search}”.
            </div>
          ) : (
            groups.map((group) => {
              const isCollapsed = collapsedGroups[group.id] && !search.trim();
              return (
                <div key={group.id} className="space-y-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      setCollapsedGroups((prev) => ({
                        ...prev,
                        [group.id]: !prev[group.id],
                      }))
                    }
                    className="w-full justify-between text-[11px] font-semibold tracking-wider text-muted-foreground px-1 h-7"
                  >
                    <span className="flex items-center gap-1.5">
                      <span>{group.emoji}</span>
                      <span>{group.title}</span>
                    </span>
                    {isCollapsed ? (
                      <ChevronDown className="size-3.5" />
                    ) : (
                      <ChevronUp className="size-3.5" />
                    )}
                  </Button>

                  {!isCollapsed && (
                    <div className="flex flex-col gap-1.5">
                      {group.items.map((item) => {
                        const active = selectedCategory === item.name;
                        return (
                          <Button
                            key={item.name}
                            type="button"
                            variant="ghost"
                            onClick={() => {
                              onSelect(item.name);
                              onClose();
                            }}
                            className={cn(
                              'w-full h-auto min-h-[46px] px-3.5 py-2.5 rounded-2xl border justify-between gap-2 text-left font-normal',
                              active
                                ? 'bg-accent border-primary/40 text-primary hover:bg-accent'
                                : 'bg-muted/60 hover:bg-muted border-border/70 text-foreground'
                            )}
                          >
                            <span className="flex items-center gap-2.5 text-sm font-medium min-w-0 truncate">
                              <span className="text-base shrink-0">
                                {item.emoji}
                              </span>
                              <span className="truncate">{item.name}</span>
                            </span>
                            {active && (
                              <span className="size-5 rounded-full bg-primary text-primary-foreground flex items-center justify-center shrink-0">
                                <Check className="size-3 stroke-[2.75]" />
                              </span>
                            )}
                          </Button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="px-5 py-3 border-t border-border bg-card shrink-0">
          <div className="relative flex items-center">
            <Search className="size-4 text-muted-foreground absolute left-3 pointer-events-none" />
            <Input
              type="search"
              aria-label="Search categories"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search categories"
              className="pl-9 rounded-full bg-muted border-border"
            />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
