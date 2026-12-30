import type { Activity, Asset, Position } from '@finance-tracker/core';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAccounts } from '../accounts/queries.ts';
import { Dialog } from '../components/dialog.tsx';
import { LoadError } from '../components/load-error.tsx';
import { PanelBody, SidePanel } from '../components/side-panel.tsx';
import { localToday } from '../i18n/format-day.ts';
import { type ActivityDraft, ActivityForm } from './activity-form.tsx';
import { PriceForm } from './price-form.tsx';
import { useAssets, usePortfolio } from './queries.ts';

interface PortfolioPanels {
  /** Adds an activity, which may start as `draft`. */
  onAdd: (draft?: ActivityDraft) => void;
  onEdit: (activity: Activity) => void;
  /** Says what an asset is worth now. */
  onPrice: (asset: Asset, position: Position) => void;
  /** To put once in the page. */
  panels: ReactNode;
}

/** The panels that change investments, for any page that lists them. */
export function usePortfolioPanels(): PortfolioPanels {
  const { t } = useTranslation();
  // Without an activity, one is being added. Null while closed.
  const [editing, setEditing] = useState<{
    activity?: Activity;
    draft?: ActivityDraft | undefined;
  } | null>(null);
  const [pricing, setPricing] = useState<{ asset: Asset; position: Position } | null>(null);

  return {
    onAdd: (draft) => setEditing({ draft }),
    onEdit: (activity) => setEditing({ activity }),
    onPrice: (asset, position) => setPricing({ asset, position }),
    panels: (
      <>
        <SidePanel
          open={editing !== null}
          onClose={() => setEditing(null)}
          title={t(editing?.activity ? 'portfolio.form.editTitle' : 'portfolio.form.createTitle')}
        >
          <FormWithChoices
            activity={editing?.activity}
            draft={editing?.draft}
            onDone={() => setEditing(null)}
          />
        </SidePanel>
        <Dialog
          open={pricing !== null}
          onClose={() => setPricing(null)}
          title={t('portfolio.price.title', { code: pricing?.asset.code })}
        >
          {pricing && <PriceForm {...pricing} onDone={() => setPricing(null)} />}
        </Dialog>
      </>
    ),
  };
}

interface FormWithChoicesProps {
  activity: Activity | undefined;
  draft: ActivityDraft | undefined;
  onDone: () => void;
}

/** The form, once the assets and accounts it offers have loaded. */
function FormWithChoices(props: FormWithChoicesProps) {
  const { t } = useTranslation();
  const assets = useAssets();
  const accounts = useAccounts();
  const portfolio = usePortfolio(localToday());
  const failed = [assets, accounts, portfolio].find((query) => query.isError && !query.data);

  if (failed) {
    return (
      <PanelBody>
        <LoadError error={failed.error} onRetry={() => void failed.refetch()} />
      </PanelBody>
    );
  }
  if (!assets.data || !accounts.data || !portfolio.data) {
    return (
      <PanelBody>
        <p className="text-muted text-sm">{t('common.loading')}</p>
      </PanelBody>
    );
  }
  return (
    <ActivityForm
      {...props}
      assets={assets.data}
      accounts={accounts.data}
      positions={portfolio.data.positions}
    />
  );
}
