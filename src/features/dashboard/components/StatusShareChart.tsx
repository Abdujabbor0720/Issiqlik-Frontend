import { useId, useMemo } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { BoilerStatus, TrendPoint } from '@/shared/api/types';
import { BOILER_STATUS, STATUS_ORDER } from '@/shared/constants/status';
import { formatAxisLabel, formatDateTimeUz } from '@/shared/utils/date';

const LEGEND_H = 24;

const TICK = {
  fontSize: 10.5,
  fontFamily: 'JetBrains Mono Variable, monospace',
  fill: 'var(--ink-faint)',
} as const;

/**
 * HOLATLAR DINAMIKASI — qaysi soatda qozonxonalarning qancha qismi faol,
 * o'rta, ishlamayotgan va aloqasiz bo'lgan (100% to'plangan maydon).
 *
 * ⚠️⚠️ ULUSH (%), son EMAS: trenddagi sanoqlar — O'LCHOVLAR soni (har kotyol
 * soatiga bir necha marta yuboradi). Ularni «kotyol soni» deb chizish yolg'on
 * bo'lardi; ulush esa o'lchov chastotasidan qat'i nazar to'g'ri.
 *
 * ⚠️ Tartib pastdan: FAOL (asos) → o'rta → ishlamayapti → aloqa yo'q (tepada).
 * Yashil «yer» qisqarib, qizil «osmon» kengaysa — muammo kattalashyapti; bu
 * shaklni ko'z raqamsiz o'qiydi.
 */
export function StatusShareChart({
  data,
  bucket,
  height = 280,
}: {
  data: TrendPoint[];
  bucket: 'hour' | 'day' | 'dayHour';
  /** px yoki `'fill'` — ota konteyner balandligini to'liq egallaydi. */
  height?: number | 'fill';
}) {
  const uid = useId().replace(/:/g, '');
  const chartData = useMemo(
    () =>
      data.map((point) => {
        const sum =
          point.active + point.medium + point.inactive + point.offline;
        const share = (status: BoilerStatus): number | null =>
          /* ⚠️ Xom ulush (yaxlitlanmagan): to'rttasi aynan 100 ga teng.
             Yaxlitlansa, yig'indi 100,1 bo'lib, to'plam o'qdan chiqib qolardi;
             yaxlitlash faqat ko'rsatishda (tooltip). */
          sum > 0 ? (point[status] / sum) * 100 : null;
        return {
          t: point.t,
          label: formatAxisLabel(point.t, bucket),
          active: share('active'),
          medium: share('medium'),
          inactive: share('inactive'),
          offline: share('offline'),
        };
      }),
    [data, bucket],
  );

  return (
    <div
      className={
        height === 'fill' ? 'flex h-full min-h-0 flex-1 flex-col' : undefined
      }
      style={height === 'fill' ? undefined : { height }}
    >
      <div
        className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[10.5px] font-medium tracking-[0.04em] text-muted"
        style={{ height: LEGEND_H }}
      >
        {STATUS_ORDER.map((status) => (
          <span key={status} className="inline-flex items-center gap-1.5">
            <span
              aria-hidden
              className="h-2.5 w-4 rounded-[3px]"
              style={{ background: BOILER_STATUS[status].hex }}
            />
            {BOILER_STATUS[status].short}
          </span>
        ))}
      </div>

      <ResponsiveContainer
        width="100%"
        height={height === 'fill' ? '100%' : height - LEGEND_H}
        className={height === 'fill' ? 'min-h-0 flex-1' : undefined}
        minHeight={height === 'fill' ? 160 : undefined}
      >
        <AreaChart
          data={chartData}
          margin={{ top: 10, right: 20, bottom: 0, left: -8 }}
        >
          <defs>
            {STATUS_ORDER.map((status) => (
              <linearGradient
                key={status}
                id={`share-${status}-${uid}`}
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop
                  offset="0%"
                  stopColor={BOILER_STATUS[status].hex}
                  stopOpacity={0.92}
                />
                <stop
                  offset="100%"
                  stopColor={BOILER_STATUS[status].hex}
                  stopOpacity={0.62}
                />
              </linearGradient>
            ))}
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
            interval="preserveStartEnd"
            minTickGap={28}
          />
          <YAxis
            tick={TICK}
            tickLine={false}
            axisLine={false}
            width={46}
            domain={[0, 100]}
            ticks={[0, 25, 50, 75, 100]}
            tickFormatter={(value: number) => `${value}%`}
          />
          <Tooltip
            cursor={{
              stroke: 'var(--ink-faint)',
              strokeOpacity: 0.5,
              strokeDasharray: '3 3',
            }}
            content={({ active, payload, label }) => {
              if (!active || !payload?.length) return null;
              const point = payload[0].payload as (typeof chartData)[number];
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
                    {[...STATUS_ORDER].reverse().map((status) => (
                      <div
                        key={status}
                        className="flex items-center justify-between gap-6"
                      >
                        <span className="flex items-center gap-1.5 text-muted">
                          <span
                            className="size-2 rounded-full"
                            style={{ background: BOILER_STATUS[status].hex }}
                          />
                          {BOILER_STATUS[status].label}
                        </span>
                        <strong className="font-semibold text-strong tabular-nums">
                          {point[status] === null
                            ? '—'
                            : `${(point[status] as number)
                                .toFixed(1)
                                .replace('.', ',')}%`}
                        </strong>
                      </div>
                    ))}
                  </div>
                </div>
              );
            }}
          />
          {STATUS_ORDER.map((status) => (
            <Area
              key={status}
              type="monotone"
              dataKey={status}
              stackId="share"
              stroke={BOILER_STATUS[status].hex}
              strokeWidth={1}
              strokeOpacity={0.9}
              fill={`url(#share-${status}-${uid})`}
              activeDot={false}
              connectNulls={false}
              animationDuration={1000}
              animationEasing="ease-out"
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
