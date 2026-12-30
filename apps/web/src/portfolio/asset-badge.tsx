import type { Asset } from '@finance-tracker/core';
import { CLASS_COLORS } from './asset-classes.ts';

/** The first letters of an asset's name, on its class's color. The name is always beside it. */
export function AssetBadge({ asset }: { asset: Asset }) {
  // Without words such as "do", and "FII" or "CDB" before the name that tells them apart.
  const capitalized = asset.name.split(/\s+/).filter((word) => /^\p{Lu}/u.test(word));
  const words =
    capitalized.length > 2 ? capitalized.filter((word) => !/^\p{Lu}{3}$/u.test(word)) : capitalized;
  const letters =
    words.length > 1
      ? words
          .slice(0, 2)
          .map((word) => word.charAt(0))
          .join('')
      : asset.name.slice(0, 2);
  return <Badge color={CLASS_COLORS[asset.class]}>{letters.toUpperCase()}</Badge>;
}

export function CashBadge() {
  return <Badge color={CLASS_COLORS.cash}>R$</Badge>;
}

function Badge({ color, children }: { color: string; children: string }) {
  return (
    <span
      aria-hidden
      className="grid size-7.5 shrink-0 place-items-center rounded-full font-bold text-[#fffcf0] text-[0.59375rem] tracking-tight"
      // Darker than in charts, so the letters are easy to read in both themes.
      style={{ background: `color-mix(in oklab, ${color} 72%, #100f0f)` }}
    >
      {children}
    </span>
  );
}
