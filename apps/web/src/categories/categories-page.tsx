import { CATEGORY_KINDS, type Category, type CategoryKind } from '@finance-tracker/core';
import { Plus } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/button.tsx';
import { Dialog } from '../components/dialog.tsx';
import { ArchivedSection, ItemList, ItemRow } from '../components/item-list.tsx';
import { LoadError } from '../components/load-error.tsx';
import { PageHeader } from '../components/page-header.tsx';
import { sortByName } from '../i18n/sort-by-name.ts';
import { CategoryForm } from './category-form.tsx';
import { CategoryTabs } from './category-tabs.tsx';
import { useCategories, useSetCategoryArchived } from './queries.ts';

/** What the dialog is doing: creating a category of a kind, or renaming one. */
type Editing = { kind: CategoryKind; category?: Category } | null;

export function CategoriesPage() {
  const { t, i18n } = useTranslation();
  const categories = useCategories();
  const [editing, setEditing] = useState<Editing>(null);

  const sorted = categories.data ? sortByName(categories.data, i18n.language) : [];
  const archived = sorted.filter((category) => category.archived);

  return (
    <>
      <PageHeader title={t('settings.sections.categories.title')} />
      <div className="mb-3.5">
        <CategoryTabs />
      </div>

      {categories.isPending ? (
        <p className="text-sm text-muted">{t('common.loading')}</p>
      ) : categories.isError ? (
        <LoadError error={categories.error} onRetry={() => void categories.refetch()} />
      ) : (
        <div className="flex flex-col gap-6">
          <div className="grid gap-6 xl:grid-cols-2">
            {CATEGORY_KINDS.map((kind) => (
              <KindSection
                key={kind}
                kind={kind}
                categories={sorted.filter((c) => c.kind === kind && !c.archived)}
                onAdd={() => setEditing({ kind })}
                onEdit={(category) => setEditing({ kind, category })}
              />
            ))}
          </div>

          {archived.length > 0 && (
            <ArchivedSection
              title={t('categories.archived.title')}
              count={archived.length}
              description={t('categories.archived.description')}
            >
              <CategoryList
                categories={archived}
                showKind
                onEdit={(category) => setEditing({ kind: category.kind, category })}
              />
            </ArchivedSection>
          )}
        </div>
      )}

      <Dialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={
          editing?.category
            ? t('categories.form.editTitle')
            : t(`categories.new.${editing?.kind ?? 'expense'}`)
        }
      >
        {editing && (
          <CategoryForm
            kind={editing.kind}
            category={editing.category}
            onDone={() => setEditing(null)}
          />
        )}
      </Dialog>
    </>
  );
}

interface KindSectionProps {
  kind: CategoryKind;
  categories: Category[];
  onAdd: () => void;
  onEdit: (category: Category) => void;
}

/** The active categories of one kind, with a button to add another. */
function KindSection({ kind, categories, onAdd, onEdit }: KindSectionProps) {
  const { t } = useTranslation();
  const titleId = useId();

  return (
    <section aria-labelledby={titleId}>
      <div className="mb-3 flex items-center justify-between gap-4">
        <h2 id={titleId} className="font-semibold text-base">
          {t(`categories.kinds.${kind}`)}
        </h2>
        <Button onClick={onAdd} aria-label={t(`categories.new.${kind}`)}>
          <Plus aria-hidden className="size-4" />
          {t('categories.add')}
        </Button>
      </div>
      {categories.length > 0 ? (
        <CategoryList categories={categories} onEdit={onEdit} />
      ) : (
        <p className="rounded-lg border border-line-strong border-dashed px-4 py-6 text-center text-sm text-muted">
          {t(`categories.none.${kind}`)}
        </p>
      )}
    </section>
  );
}

interface CategoryListProps {
  categories: Category[];
  /** Shows "Despesa" or "Receita" under each name, for lists that mix both kinds. */
  showKind?: boolean;
  onEdit: (category: Category) => void;
}

function CategoryList({ categories, showKind = false, onEdit }: CategoryListProps) {
  return (
    <ItemList>
      {categories.map((category) => (
        <CategoryRow
          key={category.id}
          category={category}
          showKind={showKind}
          onEdit={() => onEdit(category)}
        />
      ))}
    </ItemList>
  );
}

interface CategoryRowProps {
  category: Category;
  showKind: boolean;
  onEdit: () => void;
}

function CategoryRow({ category, showKind, onEdit }: CategoryRowProps) {
  const { t } = useTranslation();
  const setArchived = useSetCategoryArchived();

  return (
    <ItemRow
      name={category.name}
      detail={showKind ? t(`categories.kind.${category.kind}`) : undefined}
      archived={category.archived}
      onEdit={onEdit}
      onToggleArchived={() => setArchived.mutate({ id: category.id, archived: !category.archived })}
      busy={setArchived.isPending}
      error={setArchived.error}
    />
  );
}
