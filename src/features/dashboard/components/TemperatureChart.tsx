import { useId, useMemo } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { TrendPoint } from '@/shared/api/types';
import { BOILER_STATUS } from '@/shared/constants/status';
import {
  THERMAL_STOPS,
  thermalGradientCss,
  thermalHex,
} from '@/shared/constants/thermal';
import { formatAxisLabel, formatDateTimeUz } from '@/shared/utils/date';
import { useUiStore } from '@/store/ui.store';

/** Afsona qatori balandligi, px — umumiy `height` dan ayiriladi. */
const LEGEND_H = 24;

const TICK = {
  fontSize: 10.5,
  fontFamily: 'JetBrains Mono Variable, monospace',
  fill: 'var(--ink-faint)',
} as const;

/**
 * HARORAT TRENDI.
 *
 * ⚠️ MAYDON (`Area`) min–max oralig'ini ko'rsatadi, chiziq esa o'rtachani.
 * Faqat o'rtacha chizilsa, «hamma 54 °C» degan tinch manzara chiqardi —
 * holbuki o'sha paytda bir qismi 20 °C, bir qismi 75 °C bo'lishi mumkin va
 * aynan shu TARQOQLIK muammoni ko'rsatadi.
 *
 * ⚠️⚠️ CHIZIQ RANGI — TERMAL SHKALA (`shared/constants/thermal.ts`), xarita
 * bilan AYNI: chiziq 60° atrofida qizg'ish-to'q sariq, 35° ga tushganda
 * ko'kka o'tadi. Ko'z «sovidi» degan joyni raqamni o'qimasdan topadi.
 *
 * ⚠️ Me'yor chizig'i (60 °C) FON CHIZIG'I sifatida: `ReferenceLine` emas,
 * chunki u tooltip'da uchinchi qiymat bo'lib ko'rinardi.
 *
 * ⚠️ `height` — afsona BILAN birga umumiy balandlik: sahifadagi skelet aynan
 * shu o'lchamda va grafik yuklangach karta sakramaydi.
 */
export function TemperatureChart({
  data,
  bucket,
  normTemperature,
  height = 280,
}: {
  data: TrendPoint[];
  bucket: 'hour' | 'day' | 'dayHour';
  normTemperature: number;
  /** px yoki `'fill'` — ota konteyner balandligini to'liq egallaydi. */
  height?: number | 'fill';
}) {
  const dark = useUiStore((state) => state.theme === 'dark');
  /* ⚠️ Gradient identifikatori NUSXAGA xos: sahifada ikkita grafik bo'lsa,
     bir xil `id` li ikkinchi `<linearGradient>` birinchisini bosib ketardi. */
  const uid = useId().replace(/:/g, '');
  const bandId = `tempBand-${uid}`;
  const lineId = `tempLine-${uid}`;

  const chartData = useMemo(
    () =>
      data.map((point) => ({
        ...point,
        label: formatAxisLabel(point.t, bucket),
        /* ⚠️ `Area` ikki qiymatli massiv bilan chiziladi (`[min, max]`):
           ikkita alohida `Area` bo'lsa, ular bir-birining ustiga chizilib,
           pastki qismi quyuqroq bo'lib ko'rinardi. */
        band:
          point.min !== null && point.max !== null
            ? ([point.min, point.max] as [number, number])
            : null,
      })),
    [data, bucket],
  );

  /*
   * ⚠️ Chiziq gradienti chiziqning O'Z chegaralovchi qutisiga (eng yuqori →
   * eng past o'rtacha) moslanadi. Tekis chiziqda quti balandligi 0 bo'lib,
   * gradientli chiziq UMUMAN chizilmasdi (SVG qoidasi) — shunda bitta rang.
   */
  const avgRange = useMemo(() => {
    const values = data
      .map((p) => p.avg)
      .filter((v): v is number => v !== null);
    if (values.length === 0) return null;
    return { lo: Math.min(...values), hi: Math.max(...values) };
  }, [data]);
  const flat = !avgRange || avgRange.hi - avgRange.lo < 0.6;
  const solid = thermalHex(avgRange ? (avgRange.hi + avgRange.lo) / 2 : null);
  const stroke = flat ? solid : `url(#${lineId})`;

  /* ⚠️ «Jonli» nuqta faqat ENG SO'NGGI davrda o'lchov bo'lsa: oxirgi soatlar
     bo'sh bo'lsa, eski nuqtani «hozir» deb ko'rsatish yolg'on bo'lardi. */
  const lastIndex =
    chartData.length > 0 && chartData[chartData.length - 1].avg !== null
      ? chartData.length - 1
      : -1;

  const normStroke = dark ? 'rgba(255,255,255,.3)' : 'rgba(20,45,80,.3)';

  return (
    <div
      className={
        height === 'fill' ? 'flex h-full min-h-0 flex-1 flex-col' : undefined
      }
      style={height === 'fill' ? undefined : { height }}
    >
      {/* AFSONA — chiziq, maydon va me'yor nima ekanini so'z bilan aytadi. */}
      <div
        className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[10.5px] font-medium tracking-[0.04em] text-muted"
        style={{ height: LEGEND_H }}
      >
        <span className="inline-flex items-center gap-1.5">
          <span
            aria-hidden
            className="h-[3px] w-5 rounded-full"
            style={{ background: thermalGradientCss() }}
          />
          O‘rtacha (rang — harorat)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            aria-hidden
            className="h-2.5 w-4 rounded-[3px]"
            style={{ background: 'rgb(255 127 31 / 0.2)' }}
          />
          Eng past – eng yuqori
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            aria-hidden
            className="w-4 border-t-[1.5px] border-dashed"
            style={{ borderColor: normStroke }}
          />
          Me‘yor {normTemperature} °C
        </span>
      </div>

      <ResponsiveContainer
        width="100%"
        height={height === 'fill' ? '100%' : height - LEGEND_H}
        className={height === 'fill' ? 'min-h-0 flex-1' : undefined}
        minHeight={height === 'fill' ? 180 : undefined}
      >
        <AreaChart
          data={chartData}
          margin={{ top: 10, right: 20, bottom: 0, left: -8 }}
        >
          <defs>
            <linearGradient id={bandId} x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="0%"
                stopColor="#ff7f1f"
                stopOpacity={dark ? 0.26 : 0.2}
              />
              <stop offset="60%" stopColor="#ffb25e" stopOpacity={0.08} />
              <stop offset="100%" stopColor="#2fa8f0" stopOpacity={0.05} />
            </linearGradient>
            {avgRange && !flat ? (
              <linearGradient id={lineId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={thermalHex(avgRange.hi)} />
                {THERMAL_STOPS.filter(
                  ([t]) => t < avgRange.hi && t > avgRange.lo,
                ).map(([t, color]) => (
                  <stop
                    key={t}
                    offset={`${(((avgRange.hi - t) / (avgRange.hi - avgRange.lo)) * 100).toFixed(1)}%`}
                    stopColor={color}
                  />
                ))}
                <stop offset="100%" stopColor={thermalHex(avgRange.lo)} />
              </linearGradient>
            ) : null}
          </defs>

          <CartesianGrid
            stroke="var(--border-subtle)"
            strokeDasharray="3 4"
            vertical={false}
          />

          <XAxis
            dataKey="label"
            tick={TICK}
            tickLine={false}
            axisLine={false}
            dy={4}
            /* ⚠️ Yorliqlar ORALATIB: 48 ta soatlik nuqtada hammasi
               ko'rsatilsa, ular o'qilmaydigan qora chiziqqa aylanardi. */
            interval="preserveStartEnd"
            minTickGap={28}
          />

          <YAxis
            tick={TICK}
            tickLine={false}
            axisLine={false}
            width={46}
            /*
             * ⚠️⚠️ `allowDataOverflow` SHART: usiz nosoz datchikning bitta
             * −40 °C qiymati butun o'qni cho'zib, normal 50–70 oralig'ini
             * o'qib bo'lmas holga keltirardi. Nosoz qiymat YO'QOLMAYDI — u
             * kotyol kartasida va jadvalda ko'rinadi.
             */
            allowDataOverflow
            domain={[0, 'dataMax + 10']}
            tickFormatter={(value: number) => `${Math.round(value)}°`}
          />

          <Tooltip
            cursor={{
              stroke: 'var(--ink-faint)',
              strokeOpacity: 0.5,
              strokeWidth: 1,
              strokeDasharray: '3 3',
            }}
            content={({ active, payload, label }) => {
              if (!active || !payload?.length) return null;
              const point = payload[0].payload as TrendPoint & {
                label: string;
              };
              return (
                <div className="relative min-w-[200px] overflow-hidden rounded-[10px] bg-[var(--surface)] px-3 pt-2.5 pb-2 text-micro shadow-[var(--shadow-pop)]">
                  <span
                    aria-hidden
                    className="thermal-line absolute inset-x-0 top-0 h-[2px]"
                  />
                  <p className="font-display text-[13px] font-[720] text-strong [font-stretch:106%]">
                    {label}
                  </p>
                  <p className="font-mono text-[10.5px] text-faint">
                    {formatDateTimeUz(point.t)}
                  </p>
                  <div className="mt-2 flex flex-col gap-0.5">
                    <Row label="O‘rtacha" value={point.avg} strong />
                    <Row label="Eng past" value={point.min} />
                    <Row label="Eng yuqori" value={point.max} />
                  </div>
                  <div className="mt-2 flex gap-3 border-t border-[var(--border-subtle)] pt-1.5">
                    {(['active', 'medium', 'inactive', 'offline'] as const).map(
                      (status) => (
                        <Share
                          key={status}
                          color={BOILER_STATUS[status].hex}
                          value={point[status]}
                          total={
                            point.active +
                            point.medium +
                            point.inactive +
                            point.offline
                          }
                        />
                      ),
                    )}
                  </div>
                </div>
              );
            }}
          />

          {/* Me'yor chizig'i — eng pastda, fon sifatida. */}
          <Line
            type="monotone"
            dataKey={() => normTemperature}
            stroke={normStroke}
            strokeDasharray="4 4"
            strokeWidth={1.2}
            dot={false}
            activeDot={false}
            isAnimationActive={false}
            legendType="none"
          />

          <Area
            type="monotone"
            dataKey="band"
            stroke="none"
            fill={`url(#${bandId})`}
            activeDot={false}
            animationDuration={900}
            animationEasing="ease-out"
          />

          {/* ⚠️ «Nur» — o'rtacha chiziq ostidagi keng, xira nusxa. Faqat
              bezak: tooltip `payload[0]` dan o'qiydi. */}
          <Line
            type="monotone"
            dataKey="avg"
            stroke={stroke}
            strokeOpacity={dark ? 0.26 : 0.18}
            strokeWidth={8}
            strokeLinecap="round"
            dot={false}
            activeDot={false}
            legendType="none"
            connectNulls={false}
            animationDuration={1100}
            animationEasing="ease-out"
          />

          <Line
            type="monotone"
            dataKey="avg"
            stroke={stroke}
            strokeWidth={2.5}
            strokeLinecap="round"
            /* ⚠️ Faqat OXIRGI nuqtada «jonli» puls — «hozir shu yerdamiz». */
            dot={(props: { cx?: number; cy?: number; index?: number }) =>
              props.index === lastIndex &&
              props.cx !== undefined &&
              props.cy !== undefined ? (
                <LiveDot
                  key="live"
                  cx={props.cx}
                  cy={props.cy}
                  color={thermalHex(chartData[lastIndex]?.avg ?? null)}
                />
              ) : (
                <g key={`d-${props.index}`} />
              )
            }
            activeDot={(props: {
              cx?: number;
              cy?: number;
              payload?: TrendPoint;
            }) => (
              <HaloDot
                cx={props.cx}
                cy={props.cy}
                color={thermalHex(props.payload?.avg ?? null)}
              />
            )}
            animationDuration={1100}
            animationEasing="ease-out"
            /* ⚠️ `connectNulls` O'CHIQ: o'lchov kelmagan 6 soat «tekis
               chiziq» bo'lib, hammasi joyida ko'rinmasligi kerak. */
            connectNulls={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Oxirgi nuqta — rangli yadro va undan tarqaladigan sokin to'lqin. */
function LiveDot({ cx, cy, color }: { cx: number; cy: number; color: string }) {
  return (
    <g>
      <circle
        cx={cx}
        cy={cy}
        r={5}
        fill="none"
        stroke={color}
        strokeWidth={1.5}
        className="chart-live-ring"
        style={{ transformOrigin: `${cx}px ${cy}px` }}
      />
      <circle
        cx={cx}
        cy={cy}
        r={4.25}
        fill={color}
        stroke="var(--surface)"
        strokeWidth={2}
      />
    </g>
  );
}

/** Faol nuqta — rangli yadro va uning atrofida yumshoq nur halqasi. */
function HaloDot({
  cx,
  cy,
  color,
}: {
  cx?: number;
  cy?: number;
  color: string;
}) {
  if (cx === undefined || cy === undefined) return null;
  return (
    <g>
      <circle cx={cx} cy={cy} r={11} fill={color} fillOpacity={0.14} />
      <circle cx={cx} cy={cy} r={6.5} fill={color} fillOpacity={0.24} />
      <circle
        cx={cx}
        cy={cy}
        r={4}
        fill={color}
        stroke="var(--surface)"
        strokeWidth={2}
      />
    </g>
  );
}

function Row({
  label,
  value,
  strong,
}: {
  label: string;
  value: number | null;
  strong?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-6">
      <span className="text-muted">{label}</span>
      <strong
        className={
          strong
            ? 'font-display text-[13px] font-[740] [font-stretch:106%]'
            : 'font-semibold text-ink'
        }
        style={strong ? { color: thermalHex(value) } : undefined}
        data-numeric
      >
        {value === null ? '—' : `${value.toFixed(1).replace('.', ',')} °C`}
      </strong>
    </div>
  );
}

/** Holat ulushi (o'lchovlar bo'yicha), foizda. */
function Share({
  color,
  value,
  total,
}: {
  color: string;
  value: number;
  total: number;
}) {
  return (
    <span className="flex items-center gap-1 font-mono text-[10.5px] text-muted tabular-nums">
      <span
        className="size-1.5 rounded-full"
        style={{ backgroundColor: color }}
      />
      {total > 0 ? `${Math.round((value / total) * 100)}%` : '—'}
    </span>
  );
}
