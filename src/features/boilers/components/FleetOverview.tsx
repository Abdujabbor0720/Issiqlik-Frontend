import type { CSSProperties } from 'react';
import type { BoilerStatus, DashboardSummary } from '@/shared/api/types';
import { BOILER_STATUS, STATUS_ORDER } from '@/shared/constants/status';
import { thermalHex } from '@/shared/constants/thermal';
import { AnimatedNumber } from '@/shared/ui/AnimatedNumber';
import { KotyolBadge, type ThermoTrend } from '@/shared/ui/KotyolBelgi';
import { StatusRing } from '@/shared/ui/StatusRing';
import { cn } from '@/shared/utils/cn';
import {
  formatNumber,
  formatPercent,
  formatTemperature,
} from '@/shared/utils/format';

/**
 * QOZONXONALAR PARKI — «Kotyollar» sahifasi tepasidagi holat taqsimoti.
 *
 * ⚠️⚠️ Raqamlar DASHBOARD bilan AYNI manbadan (`/dashboard/summary`): ikki
 * ekranda «faol» soni har xil chiqsa, rahbar ikkalasiga ham ishonmay qo'yardi.
 * Jadvalning o'z sanog'idan (sahifalangan ro'yxat) hisoblanmaydi — u faqat
 * joriy sahifani biladi.
 *
 * ⚠️ Taqsimot chizig'i va belgilar BOSILADI — ostidagi jadval o'sha holatga
 * filtrlanadi (filtr tugmalari bilan bir xil holat). Ko'z «qizil bo'lak
 * katta» deb ko'rgan zahoti uni bosib, o'sha qozonxonalar ro'yxatiga o'tadi.
 */
export function FleetOverview({
  summary,
  trend,
  selected,
  onToggle,
}: {
  summary: DashboardSummary;
  /** O'rtacha harorat yo'nalishi — belgidagi ↑/↓ (dashboard bilan AYNI qator). */
  trend?: ThermoTrend;
  selected: BoilerStatus[];
  onToggle: (status: BoilerStatus) => void;
}) {
  const total = Math.max(1, summary.total);
  const working = summary.active + summary.medium;
  const anySelected = selected.length > 0;

  return (
    <section
      aria-label="Qozonxonalar holati"
      className="card reveal relative isolate overflow-hidden px-4 py-3.5 sm:px-5"
      style={{ '--i': 0 } as CSSProperties}
    >
      <span
        aria-hidden
        className="thermal-line absolute inset-x-0 top-0 h-[2px] opacity-80"
      />
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
        {/* Jami */}
        <div className="flex shrink-0 items-center gap-3 lg:w-[210px]">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[radial-gradient(120%_120%_at_30%_20%,#24364f,#0d1622)] shadow-[var(--shadow-card)] ring-1 ring-white/10 ring-inset">
            <KotyolBadge
              size={40}
              temperature={summary.avgTemperature}
              trend={trend}
            />
          </span>
          <div className="min-w-0">
            <p className="label-eyebrow !text-[10px]">Qozonxonalar</p>
            <p className="flex items-baseline gap-2">
              <AnimatedNumber
                value={formatNumber(summary.total)}
                className="figure-display text-[28px]"
              />
              <span className="text-micro text-muted">
                {formatNumber(summary.boilerUnits)} kotyol
              </span>
            </p>
          </div>
        </div>

        {/* Taqsimot */}
        <div className="min-w-0 flex-1">
          <div
            className="flex h-3 w-full gap-[3px] overflow-hidden rounded-full bg-[var(--surface-sunken)]"
            role="group"
            aria-label="Holatlar taqsimoti — bosib filtrlang"
          >
            {STATUS_ORDER.map((status) => {
              const value = summary[status];
              if (value === 0) return null;
              const on = selected.includes(status);
              return (
                <button
                  key={status}
                  type="button"
                  aria-pressed={on}
                  aria-label={`${BOILER_STATUS[status].label}: ${value} — filtrlash`}
                  title={`${BOILER_STATUS[status].label}: ${value}`}
                  onClick={() => onToggle(status)}
                  className={cn(
                    'stat-bar h-full transition-[flex-grow,opacity,filter] duration-700 ease-out-expo first:rounded-l-full last:rounded-r-full hover:brightness-110',
                    anySelected && !on && 'opacity-35',
                  )}
                  style={{
                    flexGrow: value / total,
                    flexBasis: 0,
                    background: BOILER_STATUS[status].hex,
                  }}
                />
              );
            })}
          </div>
          <div className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-1.5 sm:grid-cols-4">
            {STATUS_ORDER.map((status) => {
              const value = summary[status];
              const on = selected.includes(status);
              return (
                <button
                  key={status}
                  type="button"
                  aria-pressed={on}
                  onClick={() => onToggle(status)}
                  className={cn(
                    'group flex min-w-0 items-center justify-between gap-2 rounded-md px-1.5 py-1 text-left transition-colors hover:bg-[var(--surface-sunken)]',
                    on && 'bg-[var(--surface-sunken)]',
                    anySelected && !on && 'opacity-55',
                  )}
                >
                  <span className="flex min-w-0 items-center gap-1.5 text-micro text-muted">
                    <span
                      className="size-2 shrink-0 rounded-full transition-shadow"
                      style={{
                        background: BOILER_STATUS[status].hex,
                        boxShadow: on
                          ? `0 0 0 3px ${BOILER_STATUS[status].hex}2e`
                          : undefined,
                      }}
                    />
                    <span className="truncate group-hover:text-strong">
                      {BOILER_STATUS[status].short}
                    </span>
                  </span>
                  <span className="shrink-0 text-meta font-semibold text-strong tabular-nums">
                    {formatNumber(value)}
                    <span className="ml-1 font-mono text-[10px] font-medium text-faint">
                      {formatPercent((value / total) * 100, 0)}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Natija: ishlayotganlar ulushi va o'rtacha harorat */}
        <div className="flex shrink-0 items-center gap-4 border-t border-[var(--border-subtle)] pt-3 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-5">
          <StatusRing
            size={64}
            thickness={7}
            segments={STATUS_ORDER.map((status) => ({
              value: summary[status],
              color: BOILER_STATUS[status].hex,
              label: BOILER_STATUS[status].label,
            }))}
            title={`Ishlayapti: ${working} / ${summary.total}`}
          >
            <span className="font-display text-[14px] leading-none font-[760] text-strong tabular-nums">
              {summary.total === 0
                ? '—'
                : formatPercent(summary.workingPercent, 0)}
            </span>
          </StatusRing>
          <div className="min-w-0">
            <p className="label-eyebrow !text-[10px]">Ishlayapti</p>
            <p className="text-meta text-muted">
              <span className="font-semibold text-strong tabular-nums">
                {formatNumber(working)}
              </span>{' '}
              / {formatNumber(summary.total)}
            </p>
            <p className="mt-0.5 text-micro text-muted">
              o‘rtacha{' '}
              <span
                className="font-display font-[720] tabular-nums"
                style={{ color: thermalHex(summary.avgTemperature) }}
              >
                {formatTemperature(summary.avgTemperature)}
              </span>
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
