import {
  Activity,
  BellRing,
  Cpu,
  Flame,
  Gauge,
  ThermometerSnowflake,
  WifiOff,
  type LucideIcon,
} from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import type {
  BoilerStatus,
  DashboardSummary,
  TrendPoint,
} from '@/shared/api/types';
import { BOILER_STATUS, STATUS_ORDER } from '@/shared/constants/status';
import { thermalHex } from '@/shared/constants/thermal';
import { AnimatedNumber } from '@/shared/ui/AnimatedNumber';
import { KotyolBadge, seriesTrend } from '@/shared/ui/KotyolBelgi';
import { Sparkline } from '@/shared/ui/Sparkline';
import { StatusRing } from '@/shared/ui/StatusRing';
import { cn } from '@/shared/utils/cn';
import {
  formatNumber,
  formatPercent,
  formatTemperature,
} from '@/shared/utils/format';

/**
 * ASOSIY KO'RSATKICHLAR — «issiqlik ta'minoti» bloki.
 *
 * ⚠️⚠️ O'QISH TARTIBI: chapda BITTA katta javob («nechta foiz qozonxona
 * ishlayapti»), o'ngda uning tarkibi (faol / o'rta / ishlamayapti / aloqa
 * yo'q), pastda harorat va infratuzilma. Rahbar ekranga bir soniya qarasa
 * ham chapdagi halqadan javobni oladi.
 *
 * ⚠️ Raqamlar QO'SHILADI: jami = faol + o'rta + ishlamayotgan + aloqa yo'q.
 * Hammasi BITTA agregat so'rovdan (`summary`) — trend faqat SHAKL beradi.
 *
 * ⚠️⚠️ SPARKLINE — ULUSH (%), son EMAS. Trend so'rovidagi holat sanoqlari —
 * O'LCHOVLAR soni (har kotyol soatiga bir necha marta yuboradi), kotyollar
 * soni emas. Mutlaq son sifatida chizilsa, «Faol: 3 120» kabi yolg'on raqam
 * paydo bo'lardi; ulush esa o'lchov chastotasidan qat'i nazar to'g'ri.
 */
export function KpiRow({
  summary,
  trend,
  activeFilter,
  onFilter,
}: {
  summary: DashboardSummary;
  /** So'nggi 24 soat (soatlik) — sparkline'lar uchun. */
  trend?: TrendPoint[];
  activeFilter?: string | null;
  onFilter?: (status: string | null) => void;
}) {
  const shares = useMemo(() => shareSeries(trend), [trend]);
  const avgSeries = useMemo(() => (trend ?? []).map((p) => p.avg), [trend]);
  const range24 = useMemo(() => {
    const mins = (trend ?? [])
      .map((p) => p.min)
      .filter((v): v is number => v !== null);
    const maxs = (trend ?? [])
      .map((p) => p.max)
      .filter((v): v is number => v !== null);
    return {
      min: mins.length ? Math.min(...mins) : null,
      max: maxs.length ? Math.max(...maxs) : null,
    };
  }, [trend]);

  const toggle = (status: string) => (): void => {
    onFilter?.(activeFilter === status ? null : status);
  };

  return (
    <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4 xl:grid-cols-12">
      <HealthHero summary={summary} avgSeries={avgSeries} />

      {STATUS_ORDER.map((status, index) => (
        <StatusTile
          key={status}
          index={index + 1}
          status={status}
          count={summary[status]}
          percent={summary[`${status}Percent` as const]}
          series={shares[status]}
          onClick={onFilter ? toggle(status) : undefined}
          active={activeFilter === status}
        />
      ))}

      <TemperatureTile
        index={5}
        value={summary.avgTemperature}
        norm={summary.normTemperature}
        series={avgSeries}
        min={range24.min}
        max={range24.max}
      />

      <ModulesTile
        index={6}
        online={summary.devicesOnline}
        total={summary.devicesTotal}
      />

      <AlertsTile
        index={7}
        readings={summary.readingsLast24h}
        alerts={summary.openAlerts}
      />
    </div>
  );
}

/* ─────────────────────────── Hisob-kitob ─────────────────────────── */

type ShareSeries = Record<BoilerStatus, Array<number | null>>;

function shareSeries(trend: TrendPoint[] | undefined): ShareSeries {
  const out: ShareSeries = {
    active: [],
    medium: [],
    inactive: [],
    offline: [],
  };
  for (const point of trend ?? []) {
    const sum = point.active + point.medium + point.inactive + point.offline;
    for (const status of STATUS_ORDER) {
      out[status].push(sum > 0 ? (point[status] / sum) * 100 : null);
    }
  }
  return out;
}

/** Davr boshidan oxirigacha o'zgarish, foiz punkt (p.p.). */
function deltaOf(series: Array<number | null>): number | null {
  const values = series.filter((v): v is number => v !== null);
  if (values.length < 2) return null;
  return values[values.length - 1] - values[0];
}

/**
 * O'zgarish YAXSHIMI — holatga qarab: faol ulushi oshsa yaxshi, ishlamayotgan
 * yoki aloqasiz ulushi oshsa YOMON. ⚠️ Bitta «yashil = o'sish» qoidasi
 * «ishlamayotganlar +4%» ni yashil qilib ko'rsatgan bo'lardi.
 */
const GOOD_WHEN_UP: Record<BoilerStatus, boolean | null> = {
  active: true,
  medium: null,
  inactive: false,
  offline: false,
};

const STATUS_ICON: Record<BoilerStatus, LucideIcon> = {
  active: Flame,
  medium: Gauge,
  inactive: ThermometerSnowflake,
  offline: WifiOff,
};

const STATUS_RANGE: Record<BoilerStatus, string> = {
  active: '≥ 50 °C',
  medium: '40–50 °C',
  inactive: '20–40 °C',
  offline: 'signal yo‘q',
};

const TILE_TONE: Record<BoilerStatus, string> = {
  active:
    'bg-ok-50 text-ok-600 ring-ok-100 dark:bg-ok-500/12 dark:text-ok-300 dark:ring-ok-400/20',
  medium:
    'bg-warn-50 text-warn-600 ring-warn-100 dark:bg-warn-400/12 dark:text-warn-300 dark:ring-warn-400/20',
  inactive:
    'bg-danger-50 text-danger-600 ring-danger-100 dark:bg-danger-500/12 dark:text-danger-300 dark:ring-danger-400/20',
  offline:
    'bg-idle-100 text-idle-600 ring-idle-200 dark:bg-white/6 dark:text-idle-300 dark:ring-white/10',
};

/* ─────────────────────────── Bo'laklar ─────────────────────────── */

function Tile({
  index,
  className,
  children,
  onClick,
  active,
  tone,
  label,
}: {
  index: number;
  className?: string;
  children: ReactNode;
  onClick?: () => void;
  active?: boolean;
  tone?: string;
  label?: string;
}) {
  const Component = onClick ? 'button' : 'div';
  return (
    <Component
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      aria-pressed={onClick ? Boolean(active) : undefined}
      aria-label={label}
      style={{ '--i': index, '--tone': tone } as CSSProperties}
      className={cn(
        'card reveal group relative isolate flex flex-col overflow-hidden px-4 pt-3.5 pb-3 text-left',
        onClick && 'card-hover cursor-pointer outline-none',
        active &&
          'ring-2 ring-[color:var(--tone)] ring-offset-2 ring-offset-[var(--canvas)]',
        className,
      )}
    >
      {tone ? (
        <span
          aria-hidden
          className="pointer-events-none absolute -top-20 -right-16 -z-10 size-44 rounded-full opacity-[0.12] blur-2xl transition-opacity duration-500 group-hover:opacity-[0.24] dark:opacity-[0.18] dark:group-hover:opacity-[0.3]"
          style={{ background: 'var(--tone)' }}
        />
      ) : null}
      {children}
    </Component>
  );
}

function TileHead({
  label,
  icon: Icon,
  iconClass,
}: {
  label: string;
  icon: LucideIcon;
  iconClass: string;
}) {
  return (
    <div className="flex items-start justify-between gap-2">
      <span className="label-eyebrow line-clamp-2 min-w-0 pt-1 !text-[10px] !leading-[1.35] !tracking-[0.07em]">
        {label}
      </span>
      <span
        className={cn(
          'grid size-7 shrink-0 place-items-center rounded-md ring-1 ring-inset transition-transform duration-300 ease-out-expo group-hover:scale-110 group-hover:-rotate-6',
          iconClass,
        )}
      >
        <Icon className="size-3.5" strokeWidth={2.3} />
      </span>
    </div>
  );
}

/**
 * ASOSIY JAVOB — ishlayotgan qozonxonalar ulushi (faol + o'rta).
 * Halqa — to'rt holat taqsimoti; markazda — bitta raqam.
 */
function HealthHero({
  summary,
  avgSeries,
}: {
  summary: DashboardSummary;
  /** Soatlik o'rtacha harorat — belgidagi ↑/↓ yo'nalish shundan. */
  avgSeries: Array<number | null>;
}) {
  const segments = STATUS_ORDER.map((status) => ({
    value: summary[status],
    color: BOILER_STATUS[status].hex,
    label: BOILER_STATUS[status].label,
  }));
  const working = summary.active + summary.medium;
  const tone =
    summary.total === 0
      ? 'var(--color-idle-400)'
      : summary.workingPercent >= 80
        ? 'var(--color-ok-500)'
        : summary.workingPercent >= 55
          ? 'var(--color-warn-400)'
          : 'var(--color-danger-500)';

  return (
    <Tile
      index={0}
      tone={tone}
      className="col-span-2 !px-5 !pt-4 md:col-span-4 xl:col-span-4 xl:row-span-2"
    >
      <span
        aria-hidden
        className="thermal-line absolute inset-x-0 top-0 h-[2px] opacity-90"
      />
      {/* Halqa ortidagi sokin «issiqlik» nuri — sekin nafas oladi. */}
      <span
        aria-hidden
        className="kpi-heat pointer-events-none absolute top-[56%] left-[24%] -z-10 size-60 -translate-x-1/2 -translate-y-1/2 rounded-full"
      />

      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="label-eyebrow !text-[10px] !tracking-[0.1em]">
            Issiqlik ta’minoti
          </p>
          <p className="mt-0.5 font-display text-[15px] leading-tight font-[720] text-strong [font-stretch:106%]">
            Ishlayotgan qozonxonalar
          </p>
        </div>
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[radial-gradient(120%_120%_at_30%_20%,#24364f,#0d1622)] shadow-[var(--shadow-card)] ring-1 ring-white/10 ring-inset">
          {/* Belgi — o'rtacha harorat: simob va rang qiymatdan, strelka esa
              oxirgi ikki soatlik o'rtachadan (isiyaptimi / soviyaptimi). */}
          <KotyolBadge
            size={36}
            temperature={summary.avgTemperature}
            trend={seriesTrend(avgSeries)}
          />
        </span>
      </div>

      <div className="mt-3 flex flex-1 flex-col items-center gap-4 sm:flex-row sm:items-center">
        <StatusRing
          segments={segments}
          size={164}
          thickness={13}
          title={`Holatlar taqsimoti: ${segments
            .map((s) => `${s.label} ${s.value}`)
            .join(', ')}`}
        >
          <AnimatedNumber
            value={
              summary.total === 0
                ? '—'
                : formatPercent(summary.workingPercent, 0)
            }
            className="font-display text-[38px] leading-none font-[780] tracking-[-0.03em] text-strong [font-stretch:108%]"
          />
          <span className="mt-1 text-[9.5px] font-semibold tracking-[0.12em] text-faint uppercase">
            ishlayapti
          </span>
          <span className="mt-1 font-mono text-[11px] font-semibold text-muted tabular-nums">
            {formatNumber(working)} / {formatNumber(summary.total)}
          </span>
        </StatusRing>

        <ul className="flex w-full min-w-0 flex-1 flex-col gap-2">
          {STATUS_ORDER.map((status) => {
            const value = summary[status];
            const pct = summary.total > 0 ? (value / summary.total) * 100 : 0;
            return (
              <li key={status} className="min-w-0">
                <div className="flex items-baseline justify-between gap-2 text-micro">
                  <span className="flex min-w-0 items-center gap-1.5 text-muted">
                    <span
                      className="size-2 shrink-0 rounded-full"
                      style={{ background: BOILER_STATUS[status].hex }}
                    />
                    <span className="truncate">
                      {BOILER_STATUS[status].short}
                    </span>
                  </span>
                  <span className="font-semibold text-strong tabular-nums">
                    {formatNumber(value)}
                    <span className="ml-1.5 font-mono text-[10px] font-medium text-faint">
                      {formatPercent(pct, 0)}
                    </span>
                  </span>
                </div>
                <div className="mt-1 h-[5px] overflow-hidden rounded-full bg-[var(--surface-sunken)]">
                  <div
                    className="stat-bar h-full rounded-full transition-[width] duration-700 ease-out-expo"
                    style={{
                      width: `${pct}%`,
                      background: BOILER_STATUS[status].hex,
                    }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[var(--border-subtle)] pt-2.5 text-micro text-muted">
        <span>
          <span className="font-semibold text-strong tabular-nums">
            {formatNumber(summary.total)}
          </span>{' '}
          qozonxona
        </span>
        <span>
          <span className="font-semibold text-strong tabular-nums">
            {formatNumber(summary.boilerUnits)}
          </span>{' '}
          kotyol
        </span>
        <span className="ml-auto inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-[0.08em] text-ok-600 uppercase dark:text-ok-300">
          <span className="relative flex size-1.5">
            <span className="rail-live-ping absolute inset-0 rounded-full bg-current" />
            <span className="relative size-1.5 rounded-full bg-current" />
          </span>
          Jonli
        </span>
      </div>
    </Tile>
  );
}

function StatusTile({
  index,
  status,
  count,
  percent,
  series,
  onClick,
  active,
}: {
  index: number;
  status: BoilerStatus;
  count: number;
  percent: number;
  series: Array<number | null>;
  onClick?: () => void;
  active?: boolean;
}) {
  const meta = BOILER_STATUS[status];
  const delta = deltaOf(series);
  const good = GOOD_WHEN_UP[status];
  const deltaTone =
    delta === null || Math.abs(delta) < 0.05 || good === null
      ? 'text-faint'
      : delta > 0 === good
        ? 'text-ok-600 dark:text-ok-300'
        : 'text-danger-600 dark:text-danger-300';
  const peak = Math.max(10, ...series.filter((v): v is number => v !== null));

  return (
    <Tile
      index={index}
      tone={meta.hex}
      onClick={onClick}
      active={active}
      label={onClick ? `${meta.label}: ${count} — filtrlash` : undefined}
      className="col-span-1 xl:col-span-2"
    >
      <TileHead
        label={meta.label}
        icon={STATUS_ICON[status]}
        iconClass={TILE_TONE[status]}
      />
      <div className="mt-2 flex items-baseline gap-2">
        <AnimatedNumber
          value={formatNumber(count)}
          className="figure-display text-figure"
        />
        <span className="font-mono text-[11px] font-semibold text-muted tabular-nums">
          {formatPercent(percent, 1)}
        </span>
      </div>
      <Sparkline
        values={series}
        color={meta.hex}
        domain={[0, peak * 1.05]}
        height={30}
        className="mt-1.5"
        label={`${meta.label} ulushi, 24 soat`}
      />
      <div className="mt-1 flex items-center justify-between gap-2 text-[10.5px]">
        <span className="font-mono text-faint">{STATUS_RANGE[status]}</span>
        <span
          className={cn('font-mono font-semibold tabular-nums', deltaTone)}
          title="24 soat ichida ulush o‘zgarishi"
        >
          {delta === null
            ? '24 soat'
            : `${delta > 0 ? '▲' : delta < 0 ? '▼' : '•'} ${Math.abs(delta)
                .toFixed(1)
                .replace('.', ',')} p.p.`}
        </span>
      </div>
    </Tile>
  );
}

/**
 * O'RTACHA HARORAT — termometr shkalasi (0–90 °C) + me'yor belgisi.
 * ⚠️ Yalang'och «54,7 °C» o'z-o'zidan yaxshi ham, yomon ham emas — ma'no
 * faqat ME'YORGA nisbatan paydo bo'ladi, shuning uchun shkalada ikkalasi bor.
 */
function TemperatureTile({
  index,
  value,
  norm,
  series,
  min,
  max,
}: {
  index: number;
  value: number | null;
  norm: number;
  series: Array<number | null>;
  min: number | null;
  max: number | null;
}) {
  const SCALE_MAX = 90;
  const at = (t: number): number =>
    Math.max(0, Math.min(100, (t / SCALE_MAX) * 100));
  const color = thermalHex(value);
  const gap = value === null ? null : value - norm;

  return (
    <Tile
      index={index}
      tone={color}
      className="col-span-2 md:col-span-2 xl:col-span-4"
    >
      <TileHead
        label="O‘rtacha chiqish harorati"
        icon={Activity}
        iconClass="bg-heat-200/40 text-heat-600 ring-heat-300/40 dark:bg-heat-500/12 dark:text-heat-300 dark:ring-heat-400/20"
      />
      <div className="mt-2 flex items-end justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
          <AnimatedNumber
            value={formatTemperature(value)}
            className="figure-display text-figure"
          />
          {gap !== null ? (
            <span
              className={cn(
                'font-mono text-[11px] font-semibold tabular-nums',
                gap >= 0
                  ? 'text-ok-600 dark:text-ok-300'
                  : 'text-warn-600 dark:text-warn-300',
              )}
            >
              {gap >= 0 ? '+' : '−'}
              {Math.abs(gap).toFixed(1).replace('.', ',')}° me’yorga
            </span>
          ) : null}
        </div>
        <Sparkline
          values={series}
          color={value === null ? '#8494a9' : '#ff7f1f'}
          height={34}
          className="w-[38%] max-w-[180px] min-w-[90px]"
          label="O‘rtacha harorat, 24 soat"
        />
      </div>

      {/* Termometr shkalasi: sovuqdan issiqqa. */}
      <div
        className="relative mt-3.5 h-2 rounded-full"
        style={{ background: 'var(--thermal)' }}
      >
        {min !== null && max !== null ? (
          <span
            className="absolute -top-[3px] h-[14px] rounded-full bg-white/25 ring-1 ring-[color-mix(in_srgb,var(--ink-strong)_28%,transparent)]"
            style={{
              left: `${at(min)}%`,
              width: `${Math.max(1, at(max) - at(min))}%`,
            }}
            title="24 soatdagi eng past – eng yuqori"
          />
        ) : null}
        <span
          className="absolute -top-1.5 h-5 w-[1.5px] rounded-full bg-[var(--ink-strong)] opacity-60"
          style={{ left: `${at(norm)}%` }}
          title={`Me’yor: ${formatTemperature(norm)}`}
        />
        {value !== null ? (
          <span
            className="kpi-thumb absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-[3px] ring-[var(--surface)]"
            style={
              {
                left: `${at(value)}%`,
                background: color,
                '--glow': color,
              } as CSSProperties
            }
          />
        ) : null}
      </div>
      <div className="relative mt-1.5 h-3 font-mono text-[9.5px] text-faint">
        <span className="absolute left-0">0°</span>
        <span
          className="absolute -translate-x-1/2 whitespace-nowrap"
          style={{ left: `${at(norm)}%` }}
        >
          me’yor {norm}°
        </span>
        <span className="absolute right-0">{SCALE_MAX}°</span>
      </div>
      {min !== null && max !== null ? (
        <p className="mt-1.5 text-[10.5px] text-muted">
          24 soat: eng past{' '}
          <span className="font-semibold text-strong">
            {formatTemperature(min)}
          </span>{' '}
          · eng yuqori{' '}
          <span className="font-semibold text-strong">
            {formatTemperature(max)}
          </span>
        </p>
      ) : null}
    </Tile>
  );
}

function ModulesTile({
  index,
  online,
  total,
}: {
  index: number;
  online: number;
  total: number;
}) {
  const pct = total > 0 ? Math.min(100, (online / total) * 100) : 0;
  return (
    <Tile
      index={index}
      tone="var(--color-brand-500)"
      className="col-span-1 xl:col-span-2"
    >
      <TileHead
        label="ESP32 modullar onlayn"
        icon={Cpu}
        iconClass="bg-brand-50 text-brand-600 ring-brand-100 dark:bg-brand-400/12 dark:text-brand-200 dark:ring-brand-400/20"
      />
      <div className="mt-2 flex flex-1 items-center gap-3">
        <StatusRing
          size={58}
          thickness={6}
          segments={[
            { value: online, color: '#1673d6', label: 'Onlayn' },
            {
              value: Math.max(0, total - online),
              color: '#aeb9c9',
              label: 'Oflayn',
            },
          ]}
        >
          <span className="font-display text-[12.5px] font-[760] text-strong tabular-nums">
            {formatPercent(pct, 0)}
          </span>
        </StatusRing>
        <div className="min-w-0">
          <AnimatedNumber
            value={formatNumber(online)}
            className="figure-display text-[26px]"
          />
          <p className="font-mono text-[10.5px] text-faint">
            / {formatNumber(total)} modul
          </p>
        </div>
      </div>
    </Tile>
  );
}

function AlertsTile({
  index,
  readings,
  alerts,
}: {
  index: number;
  readings: number;
  alerts: number;
}) {
  return (
    <Tile
      index={index}
      tone="var(--color-danger-500)"
      className="col-span-1 xl:col-span-2"
    >
      <TileHead
        label="Ochiq ogohlantirish"
        icon={BellRing}
        iconClass="bg-danger-50 text-danger-600 ring-danger-100 dark:bg-danger-500/12 dark:text-danger-300 dark:ring-danger-400/20"
      />
      <AnimatedNumber
        value={formatNumber(alerts)}
        className="figure-display mt-2 block text-figure"
      />
      <div className="mt-auto flex items-center justify-between gap-2 pt-1 text-[10.5px]">
        <span className="truncate text-muted">
          <span className="font-semibold text-strong tabular-nums">
            {formatNumber(readings)}
          </span>{' '}
          o‘lchov / 24 soat
        </span>
        <Link
          to="/alerts"
          className="shrink-0 font-semibold text-brand-600 hover:text-brand-700 dark:text-brand-300"
        >
          Ko‘rish →
        </Link>
      </div>
    </Tile>
  );
}
