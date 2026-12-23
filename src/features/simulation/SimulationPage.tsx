import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  ArrowLeft,
  Building2,
  Gauge,
  PencilLine,
  PlugZap,
  Search,
  ShieldAlert,
  Shuffle,
  SlidersHorizontal,
  ThermometerSnowflake,
  Trash2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { errorMessage, get, patch, post } from '@/shared/api/client';
import { API, qk } from '@/shared/api/endpoints';
import type {
  AndijonKeptReason,
  AndijonPreview,
  AndijonRemovalJob,
  AndijonRemovalPlan,
  AndijonRemovalState,
  AndijonReport,
  AndijonRowState,
  BoilerStatus,
  SimulationList,
  SimulationRow,
  SimulationThresholds,
} from '@/shared/api/types';
import { BOILER_STATUS, STATUS_ORDER } from '@/shared/constants/status';
import {
  Badge,
  Button,
  Card,
  CardBody,
  ConfirmModal,
  EmptyState,
  ErrorState,
  Field,
  Input,
  Modal,
  PageHeader,
  Segmented,
  Skeleton,
  StatCard,
  StatusBadge,
  Switch,
  Table,
  Td,
  Th,
  Tr,
  type StatTone,
} from '@/shared/ui';
import { cn } from '@/shared/utils/cn';
import { formatRelativeUz } from '@/shared/utils/date';
import { formatNumber, formatTemperature } from '@/shared/utils/format';
import { useAuthStore } from '@/store/auth.store';

type KindFilter = 'all' | 'school' | 'kindergarten';

interface UpdateBody {
  preset?: BoilerStatus;
  outletC?: number;
  inletC?: number;
  connected?: boolean;
}

const STATUS_TONE: Record<BoilerStatus, StatTone> = {
  active: 'ok',
  medium: 'warn',
  inactive: 'danger',
  offline: 'idle',
};

const STATUS_ICON = {
  active: Activity,
  medium: Gauge,
  inactive: ThermometerSnowflake,
  offline: PlugZap,
} as const;

/**
 * Harorat qaysi holatni beradi — serverdagi `resolveBoilerStatus` bilan
 * AYNI qoida (chegaralar serverdan keladi, bu yerda qotirilmaydi).
 */
function statusForTemp(value: number, t: SimulationThresholds): BoilerStatus {
  if (value >= t.activeMinC) return 'active';
  if (value >= t.mediumMinC) return 'medium';
  if (value >= t.criticalMinC) return 'inactive';
  return 'offline';
}

/** Bosh administrator NIMANI tanlagani (hozirgi holat emas). */
function targetStatus(
  row: SimulationRow,
  t: SimulationThresholds,
): BoilerStatus {
  return row.connected ? statusForTemp(row.targetOutletC, t) : 'offline';
}

/**
 * BOSHQARISH — sun'iy platalarning graduslari va aloqasi.
 *
 * ⚠️ Menyuda YO'Q: faqat «Sozlamalar» ostidagi kichik tugmadan ochiladi.
 *
 * ⚠️⚠️ Bu yerda o'zgartirilgan harorat xarita, dashboard, «Muassasalar»,
 * kotyol grafigi va XAVF ga ODDIY o'lchov bo'lib tushadi (server uni
 * telemetriya yo'lidan o'tkazadi). Telegram xabari esa sun'iy kotyol
 * bo'yicha yuborilmaydi.
 *
 * ⚠️ Harorat SAKRAMAYDI — yangi qiymatga bir necha daqiqada egilib yetadi
 * (haqiqiy kotyoldagidek). Aloqa esa DARHOL uziladi/tiklanadi.
 */
export function SimulationPage() {
  const can = useAuthStore((state) => state.can);
  const allowed = can('simulation.manage');
  const queryClient = useQueryClient();

  const [kind, setKind] = useState<KindFilter>('all');
  const [statusFilter, setStatusFilter] = useState<BoilerStatus | null>(null);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<SimulationRow | null>(null);
  const [confirmRandom, setConfirmRandom] = useState(false);
  const [seedOpen, setSeedOpen] = useState(false);
  const [removalOpen, setRemovalOpen] = useState(false);

  const query = useQuery({
    queryKey: qk.simulation,
    queryFn: () => get<SimulationList>(API.simulation.list),
    /* Harorat maqsadga daqiqalar ichida yetadi — jarayon fon yangilanishi
       (5 s) bilan ko'rinib turadi. */
    enabled: allowed,
  });

  /** Monitoring ekranlari ham yangilansin — aks holda eski raqam turadi. */
  const refreshMonitoring = () => {
    for (const key of [
      'simulation',
      'summary',
      'districtRows',
      'gauges',
      'attention',
      'map',
      'points',
      'boilers',
      'boiler',
      'alerts',
    ]) {
      void queryClient.invalidateQueries({ queryKey: [key] });
    }
  };

  const updateMutation = useMutation({
    mutationFn: ({ id, body }: { id: string; body: UpdateBody }) =>
      patch<SimulationRow>(API.simulation.one(id), body),
    onSuccess: (row) => {
      queryClient.setQueryData<SimulationList>(qk.simulation, (old) =>
        old
          ? {
              ...old,
              items: old.items.map((item) => (item.id === row.id ? row : item)),
            }
          : old,
      );
      refreshMonitoring();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const randomizeMutation = useMutation({
    mutationFn: () => post<SimulationList>(API.simulation.randomize),
    onSuccess: (data) => {
      queryClient.setQueryData(qk.simulation, data);
      refreshMonitoring();
      setConfirmRandom(false);
      toast.success(
        'Holatlar qayta taqsimlandi — graduslar bir necha daqiqada yetib boradi',
      );
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const data = query.data;
  const thresholds = data?.thresholds;
  const items = data?.items ?? [];

  const counts = useMemo(() => {
    const result: Record<BoilerStatus, number> = {
      active: 0,
      medium: 0,
      inactive: 0,
      offline: 0,
    };
    items.forEach((item) => (result[item.status] += 1));
    return result;
  }, [items]);

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return items.filter(
      (item) =>
        (kind === 'all' || item.objectTypeCode === kind) &&
        (!statusFilter || item.status === statusFilter) &&
        (!needle || item.name.toLowerCase().includes(needle)),
    );
  }, [items, kind, statusFilter, search]);

  if (!allowed) {
    return (
      <Card>
        <EmptyState
          icon={ShieldAlert}
          title="Bu bo‘lim faqat bosh administrator uchun"
          description="Sun’iy graduslar va aloqani faqat bosh administrator boshqaradi."
        />
      </Card>
    );
  }

  const busyId = updateMutation.isPending
    ? updateMutation.variables?.id
    : undefined;

  return (
    <div className="flex flex-col gap-3">
      <Link
        to="/settings"
        className="group inline-flex w-fit items-center gap-1.5 rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold tracking-[0.08em] text-muted uppercase transition-colors hover:text-strong"
      >
        <ArrowLeft className="size-3.5 transition-transform duration-300 ease-out-expo group-hover:-translate-x-0.5" />
        Sozlamalar
      </Link>

      <PageHeader
        eyebrow="Kotyollar"
        title="Boshqarish"
        subtitle="Kotyollarning graduslari va aloqasi — o‘zgarish xarita, dashboard va XAVF ga darhol tushadi"
        actions={
          <>
            <Button
              variant="ghost"
              icon={<Trash2 className="size-4" />}
              onClick={() => setRemovalOpen(true)}
            >
              Demo obyektlarni olib tashlash
            </Button>
            {items.length > 0 ? (
              <Button
                variant="secondary"
                icon={<Shuffle className="size-4" />}
                onClick={() => setConfirmRandom(true)}
              >
                Tasodifiy taqsimlash
              </Button>
            ) : null}
          </>
        }
      />

      {/* ───── Holatlar (hozirgi) — bosilsa filtr ───── */}
      {items.length > 0 ? (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {STATUS_ORDER.map((status, index) => (
            <StatCard
              key={status}
              index={index}
              label={BOILER_STATUS[status].label}
              value={String(counts[status])}
              icon={STATUS_ICON[status]}
              tone={STATUS_TONE[status]}
              share={items.length ? (counts[status] / items.length) * 100 : 0}
              active={statusFilter === status}
              onClick={() =>
                setStatusFilter((current) =>
                  current === status ? null : status,
                )
              }
            />
          ))}
        </div>
      ) : null}

      {items.length > 0 ? (
        <Card>
          <CardBody className="flex flex-wrap items-center gap-2.5 py-3">
            <Segmented
              size="md"
              ariaLabel="Obyekt turi"
              value={kind}
              onChange={setKind}
              options={[
                { value: 'all', label: 'Hammasi', count: items.length },
                {
                  value: 'school',
                  label: 'Maktablar',
                  count: items.filter((i) => i.objectTypeCode === 'school')
                    .length,
                },
                {
                  value: 'kindergarten',
                  label: 'Bog‘chalar',
                  count: items.filter(
                    (i) => i.objectTypeCode === 'kindergarten',
                  ).length,
                },
              ]}
            />
            <div className="min-w-[220px] flex-1">
              <Input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Muassasa nomi…"
                leading={<Search className="size-4" />}
              />
            </div>
          </CardBody>
        </Card>
      ) : null}

      <Card className="overflow-hidden">
        {query.isLoading || (!data && !query.isError) ? (
          <CardBody>
            <Skeleton className="h-80" />
          </CardBody>
        ) : query.isError ? (
          <ErrorState
            message={errorMessage(query.error)}
            onRetry={() => void query.refetch()}
          />
        ) : items.length === 0 ? (
          <EmptyState
            icon={SlidersHorizontal}
            title="Boshqariladigan kotyol yo‘q"
            description="Andijon tumanining 11 ta bog‘cha va 19 ta maktabini qo‘shing — holatlar tasodifiy, tabiiy ulushda taqsimlanadi."
            action={
              <Button
                variant="primary"
                icon={<Building2 className="size-4" />}
                onClick={() => setSeedOpen(true)}
              >
                Andijon obyektlarini qo‘shish
              </Button>
            }
          />
        ) : visible.length === 0 ? (
          <EmptyState
            icon={Search}
            title="Mos kotyol topilmadi"
            description="Filtr yoki qidiruvni o‘zgartiring."
          />
        ) : thresholds ? (
          <Table>
            <thead>
              <tr>
                <Th>Muassasa</Th>
                <Th>Hozirgi holat</Th>
                <Th align="right">Chiqish</Th>
                <Th align="right">Kirish</Th>
                <Th>Oxirgi signal</Th>
                <Th align="center">Aloqa</Th>
                <Th>Holatni tanlash</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => (
                <SimulationTableRow
                  key={row.id}
                  row={row}
                  thresholds={thresholds}
                  busy={busyId === row.id}
                  onUpdate={(body) =>
                    updateMutation.mutate({ id: row.id, body })
                  }
                  onEdit={() => setEditing(row)}
                />
              ))}
            </tbody>
          </Table>
        ) : null}
      </Card>

      {editing && thresholds ? (
        <EditModal
          row={editing}
          thresholds={thresholds}
          loading={updateMutation.isPending}
          onClose={() => setEditing(null)}
          onSave={(body) =>
            updateMutation.mutate(
              { id: editing.id, body },
              {
                onSuccess: () => {
                  setEditing(null);
                  toast.success(
                    'Saqlandi — graduslar bir necha daqiqada yetib boradi',
                  );
                },
              },
            )
          }
        />
      ) : null}

      <ConfirmModal
        open={confirmRandom}
        onClose={() => setConfirmRandom(false)}
        onConfirm={() => randomizeMutation.mutate()}
        loading={randomizeMutation.isPending}
        tone="primary"
        title="Holatlarni tasodifiy taqsimlash"
        confirmLabel="Taqsimlash"
        message={
          <>
            Barcha {items.length} ta kotyolga yangi holat beriladi: ko‘pchiligi
            faol, qolgani o‘rta, ishlamayotgan va aloqasiz — har safar boshqacha
            ulushda. Graduslar bir necha daqiqada asta-sekin yetib boradi.
          </>
        }
      />

      {removalOpen ? (
        <RemovalModal
          onClose={() => setRemovalOpen(false)}
          onDone={refreshMonitoring}
        />
      ) : null}

      {seedOpen ? (
        <SeedModal
          onClose={() => setSeedOpen(false)}
          onDone={() => {
            setSeedOpen(false);
            refreshMonitoring();
          }}
        />
      ) : null}
    </div>
  );
}

// ───────────────────────── Jadval qatori ─────────────────────────

function SimulationTableRow({
  row,
  thresholds,
  busy,
  onUpdate,
  onEdit,
}: {
  row: SimulationRow;
  thresholds: SimulationThresholds;
  busy: boolean;
  onUpdate: (body: UpdateBody) => void;
  onEdit: () => void;
}) {
  const locked = row.realDevice;
  const moving =
    row.connected && Math.abs(row.currentOutletC - row.targetOutletC) >= 0.3;
  const Trend =
    row.targetOutletC < row.currentOutletC ? TrendingDown : TrendingUp;
  const chosen = targetStatus(row, thresholds);

  return (
    <Tr className={cn(busy && 'opacity-60')}>
      <Td>
        <div className="font-semibold text-strong">{row.name}</div>
        <div className="text-micro text-faint">
          {[row.objectTypeName, row.districtName].filter(Boolean).join(' · ')}
        </div>
        {locked ? (
          <Badge className="mt-1 bg-brand-50 text-brand-700 ring-1 ring-brand-200 dark:bg-brand-400/12 dark:text-brand-200 dark:ring-brand-400/25">
            Haqiqiy plata ulangan — sun’iy graduslar to‘xtatilgan
          </Badge>
        ) : null}
      </Td>
      <Td>
        <StatusBadge status={row.status} />
      </Td>
      <Td align="right" className="font-mono tabular-nums">
        <div className="font-semibold text-strong">
          {formatTemperature(row.lastOutletC)}
        </div>
        {moving ? (
          <div
            className="inline-flex items-center gap-1 text-micro text-brand-600 dark:text-brand-300"
            title="Harorat yangi qiymatga asta-sekin yetib boryapti"
          >
            <Trend className="size-3" />
            {formatTemperature(row.targetOutletC)}
          </div>
        ) : null}
      </Td>
      <Td align="right" className="font-mono text-muted tabular-nums">
        {formatTemperature(row.lastInletC)}
      </Td>
      <Td className="text-meta text-muted">
        {formatRelativeUz(row.lastReadingAt)}
      </Td>
      <Td align="center">
        <Switch
          checked={row.connected}
          disabled={locked || busy}
          label={row.connected ? 'Aloqa bor' : 'Aloqa yo‘q'}
          onChange={(value) => onUpdate({ connected: value })}
        />
      </Td>
      <Td>
        <Segmented
          size="xs"
          ariaLabel="Holatni tanlash"
          value={chosen}
          onChange={(status) => {
            if (status !== chosen) onUpdate({ preset: status });
          }}
          options={STATUS_ORDER.map((status) => ({
            value: status,
            label: BOILER_STATUS[status].short,
            disabled: locked || busy,
            title: BOILER_STATUS[status].label,
          }))}
        />
      </Td>
      <Td align="right">
        <Button
          variant="ghost"
          size="sm"
          icon={<PencilLine className="size-4" />}
          disabled={locked}
          onClick={onEdit}
        >
          Gradus
        </Button>
      </Td>
    </Tr>
  );
}

// ───────────────────────── Aniq gradus ─────────────────────────

function EditModal({
  row,
  thresholds,
  loading,
  onClose,
  onSave,
}: {
  row: SimulationRow;
  thresholds: SimulationThresholds;
  loading: boolean;
  onClose: () => void;
  onSave: (body: UpdateBody) => void;
}) {
  const [outlet, setOutlet] = useState(String(row.targetOutletC));
  const [inlet, setInlet] = useState(String(row.targetInletC));
  const [connected, setConnected] = useState(row.connected);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setOutlet(String(row.targetOutletC));
    setInlet(String(row.targetInletC));
    setConnected(row.connected);
  }, [row]);

  const outletValue = Number(outlet.replace(',', '.'));
  const inletValue =
    inlet.trim() === '' ? null : Number(inlet.replace(',', '.'));
  const preview =
    outlet.trim() !== '' && Number.isFinite(outletValue)
      ? connected
        ? statusForTemp(outletValue, thresholds)
        : 'offline'
      : null;

  const submit = () => {
    if (
      !Number.isFinite(outletValue) ||
      outletValue < -55 ||
      outletValue > 125
    ) {
      setError('Chiqish harorati -55…125 °C oralig‘ida bo‘lishi kerak');
      return;
    }
    if (
      inletValue !== null &&
      (!Number.isFinite(inletValue) || inletValue < -55 || inletValue > 125)
    ) {
      setError('Kirish harorati -55…125 °C oralig‘ida bo‘lishi kerak');
      return;
    }
    if (inletValue !== null && inletValue > outletValue) {
      setError('Kirish (obratka) harorati chiqishdan yuqori bo‘lmaydi');
      return;
    }
    setError(null);
    onSave({
      outletC: Math.round(outletValue * 100) / 100,
      ...(inletValue !== null
        ? { inletC: Math.round(inletValue * 100) / 100 }
        : {}),
      connected,
    });
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={row.name}
      description="Aniq gradus va aloqa"
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Bekor qilish
          </Button>
          <Button variant="primary" loading={loading} onClick={submit}>
            Saqlash
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Chiqish harorati, °C" required>
            {(id) => (
              <Input
                id={id}
                inputMode="decimal"
                value={outlet}
                onChange={(event) => setOutlet(event.target.value)}
              />
            )}
          </Field>
          <Field
            label="Kirish harorati, °C"
            hint="Bo‘sh qolsa — chiqishga mos qiymat olinadi"
          >
            {(id) => (
              <Input
                id={id}
                inputMode="decimal"
                value={inlet}
                onChange={(event) => setInlet(event.target.value)}
              />
            )}
          </Field>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-lg bg-[var(--surface-sunken)] px-3 py-2.5">
          <span className="text-ui font-medium text-ink">Aloqa bor</span>
          <Switch
            checked={connected}
            label="Aloqa bor"
            onChange={setConnected}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 text-meta text-muted">
          Natija:
          {preview ? <StatusBadge status={preview} /> : '—'}
        </div>
        <p className="text-micro text-faint">
          Chegaralar: faol ≥ {thresholds.activeMinC} °C, o‘rta ≥{' '}
          {thresholds.mediumMinC} °C, ishlamayapti ≥ {thresholds.criticalMinC}{' '}
          °C. Harorat yangi qiymatga bir necha daqiqada asta-sekin yetadi.
        </p>
        {error ? (
          <p className="text-meta font-medium text-danger-600">{error}</p>
        ) : null}
      </div>
    </Modal>
  );
}

// ───────────────────────── Andijon obyektlari ─────────────────────────

const STATE_LABEL: Record<AndijonRowState, { label: string; chip: string }> = {
  new: {
    label: 'Yangi',
    chip: 'bg-ok-50 text-ok-700 ring-1 ring-ok-200 dark:bg-ok-500/12 dark:text-ok-300 dark:ring-ok-400/25',
  },
  new_boiler: {
    label: 'Muassasa bor, qozonxona yaratiladi',
    chip: 'bg-ok-50 text-ok-700 ring-1 ring-ok-200 dark:bg-ok-500/12 dark:text-ok-300 dark:ring-ok-400/25',
  },
  attach: {
    label: 'Qozonxona bor — ulanadi',
    chip: 'bg-brand-50 text-brand-700 ring-1 ring-brand-200 dark:bg-brand-400/12 dark:text-brand-200 dark:ring-brand-400/25',
  },
  simulated: {
    label: 'Allaqachon qo‘shilgan',
    chip: 'bg-idle-100 text-idle-700 ring-1 ring-idle-200 dark:bg-white/[0.06] dark:text-idle-300 dark:ring-white/10',
  },
  real_device: {
    label: 'Haqiqiy plata — tegilmaydi',
    chip: 'bg-warn-50 text-warn-700 ring-1 ring-warn-200 dark:bg-warn-400/12 dark:text-warn-300 dark:ring-warn-400/25',
  },
};

function SeedModal({
  onClose,
  onDone,
}: {
  onClose: () => void;
  onDone: () => void;
}) {
  const preview = useQuery({
    queryKey: qk.simulationAndijon,
    queryFn: () => get<AndijonPreview>(API.simulation.andijonPreview),
  });

  const mutation = useMutation({
    /* ⚠️ 48 soatlik grafik tarixi yoziladi — oddiy 30 s chegarasi yetmasligi mumkin. */
    mutationFn: () =>
      post<AndijonReport>(API.simulation.andijon, undefined, {
        timeout: 180_000,
      }),
    onSuccess: (report) => {
      toast.success(
        `${report.simulated.length} ta kotyol boshqarishga qo‘shildi`,
      );
      onDone();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const willAdd = preview.data
    ? preview.data.totals.new +
      preview.data.totals.new_boiler +
      preview.data.totals.attach
    : 0;

  return (
    <Modal
      open
      onClose={mutation.isPending ? () => undefined : onClose}
      title="Andijon obyektlarini qo‘shish"
      description={
        preview.data
          ? `${preview.data.district}: ${preview.data.rows.length} ta muassasa`
          : 'Reja tayyorlanmoqda…'
      }
      size="md"
      footer={
        <>
          <Button
            variant="ghost"
            onClick={onClose}
            disabled={mutation.isPending}
          >
            Bekor qilish
          </Button>
          <Button
            variant="primary"
            loading={mutation.isPending}
            disabled={!preview.data || willAdd === 0}
            onClick={() => mutation.mutate()}
          >
            {willAdd > 0
              ? `${willAdd} ta kotyolni qo‘shish`
              : 'Qo‘shiladigani yo‘q'}
          </Button>
        </>
      }
    >
      {preview.isLoading ? (
        <Skeleton className="h-64" />
      ) : preview.isError ? (
        <ErrorState
          message={errorMessage(preview.error)}
          onRetry={() => void preview.refetch()}
        />
      ) : preview.data ? (
        <div className="flex flex-col gap-3">
          <p className="text-meta text-muted">
            Muassasa va qozonxona Excel import kabi yoziladi. Har kotyolga
            sun’iy plata ulanadi, 48 soatlik grafik tarixi yoziladi va holatlar
            tasodifiy, tabiiy ulushda taqsimlanadi. Mavjud muassasa qayta
            yaratilmaydi, haqiqiy platasi bor kotyolga tegilmaydi.
          </p>
          {mutation.isPending ? (
            <p className="text-meta font-medium text-brand-600 dark:text-brand-300">
              Yozilmoqda — bu bir necha soniya davom etadi…
            </p>
          ) : null}
          <ul className="flex max-h-[46vh] flex-col overflow-y-auto rounded-lg ring-1 ring-[var(--border-subtle)]">
            {preview.data.rows.map((item, index) => (
              <li
                key={item.name}
                className={cn(
                  'flex items-center justify-between gap-3 px-3 py-2',
                  index > 0 && 'border-t border-[var(--border-cell)]',
                )}
              >
                <span className="min-w-0 truncate text-ui text-strong">
                  {item.name}
                  <span className="ml-1.5 text-micro text-faint">
                    {item.kind === 'school' ? 'maktab' : 'bog‘cha'}
                  </span>
                </span>
                <Badge className={STATE_LABEL[item.state].chip}>
                  {STATE_LABEL[item.state].label}
                </Badge>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </Modal>
  );
}

// ─────────────────── Andijon demo ma'lumotlarini olib tashlash ───────────────────

const KEPT_LABEL: Record<AndijonKeptReason, string> = {
  existing: 'Oldindan bor — faqat demo plata uziladi',
  real_data: 'Haqiqiy plata yoki o‘lchov bor — qoladi',
};

function RemovalTile({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg bg-[var(--surface-sunken)] px-3 py-2.5">
      <div className="text-micro text-faint">{label}</div>
      <div className="text-ui font-semibold tabular-nums text-strong">
        {formatNumber(value)}
      </div>
    </div>
  );
}

function RemovalCounts({ plan }: { plan: AndijonRemovalPlan }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      <RemovalTile label="Demo qozonxona" value={plan.boilersRemoved.length} />
      <RemovalTile label="Muassasa" value={plan.organizationsRemoved} />
      <RemovalTile label="Sun’iy plata" value={plan.devices} />
      <RemovalTile label="Soxta o‘lchov" value={plan.readings} />
      <RemovalTile label="XAVF hodisasi" value={plan.incidents} />
      <RemovalTile label="Ogohlantirish" value={plan.alerts} />
    </div>
  );
}

function KeptList({ plan }: { plan: AndijonRemovalPlan }) {
  if (plan.boilersKept.length === 0) return null;
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-meta font-medium text-ink">
        Qoladigan haqiqiy qozonxonalar: {plan.boilersKept.length}
      </p>
      <ul className="flex flex-col rounded-lg ring-1 ring-[var(--border-subtle)]">
        {plan.boilersKept.map((boiler, index) => (
          <li
            key={boiler.id}
            className={cn(
              'flex items-center justify-between gap-3 px-3 py-2',
              index > 0 && 'border-t border-[var(--border-cell)]',
            )}
          >
            <span className="min-w-0 truncate text-ui text-strong">
              {boiler.name}
            </span>
            <Badge className={STATE_LABEL.real_device.chip}>
              {KEPT_LABEL[boiler.reason]}
            </Badge>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * OLIB TASHLASH OYNASI: avval aniq nima o'chishi va nima qolishi, keyin
 * tasdiq. Ish serverda FONDA yuradi — oyna holatni so'rab turadi.
 *
 * ⚠️ Faqat shu oynada boshlangan (yoki hozir yurayotgan) ish natijasi
 * ko'rsatiladi: avvalgi kungi «tayyor» natija yangi rejani yashirmasin.
 */
function RemovalModal({
  onClose,
  onDone,
}: {
  onClose: () => void;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const [startedAt, setStartedAt] = useState<string | null>(null);
  const [totalReadings, setTotalReadings] = useState(0);
  const reported = useRef<string | null>(null);

  const state = useQuery({
    queryKey: qk.simulationAndijonRemoval,
    queryFn: () => get<AndijonRemovalState>(API.simulation.andijonRemoval),
    /* ⚠️ O'z taymeri — fon yangilanishidan (5 s) tezroq va faqat ish
       bajarilayotganda: bu jarayon kuzatuvi, oynadagi forma emas. */
    refetchInterval: (query) =>
      query.state.data?.job?.state === 'running' ? 2000 : false,
  });

  const plan = state.data?.plan ?? null;
  const job = state.data?.job ?? null;
  const ownJob =
    job && (job.state === 'running' || job.startedAt === startedAt)
      ? job
      : null;
  const running = ownJob?.state === 'running';

  const start = useMutation({
    mutationFn: () => post<AndijonRemovalJob>(API.simulation.andijonRemoval),
    onSuccess: (started) => {
      setStartedAt(started.startedAt);
      queryClient.setQueryData<AndijonRemovalState>(
        qk.simulationAndijonRemoval,
        (old) => (old ? { ...old, job: started } : old),
      );
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  useEffect(() => {
    if (ownJob?.state !== 'done' || reported.current === ownJob.startedAt) {
      return;
    }
    reported.current = ownJob.startedAt;
    toast.success(
      `Demo ma’lumotlar olib tashlandi: ${ownJob.report?.boilersRemoved.length ?? 0} ta qozonxona`,
    );
    onDone();
  }, [ownJob, onDone]);

  const nothing =
    !plan ||
    plan.boilersRemoved.length +
      plan.organizationsRemoved +
      plan.devices +
      plan.readings +
      plan.incidents +
      plan.alerts ===
      0;

  const confirm = () => {
    setTotalReadings(plan?.readings ?? 0);
    start.mutate();
  };

  const report = ownJob?.state === 'done' ? ownJob.report : null;

  return (
    <Modal
      open
      onClose={running || start.isPending ? () => undefined : onClose}
      title="Andijon demo ma’lumotlarini olib tashlash"
      description={
        plan
          ? `${plan.district}: faqat demo kod qo‘shgan ma’lumotlar`
          : 'Ro‘yxat tayyorlanmoqda…'
      }
      size="md"
      footer={
        report ? (
          <Button variant="primary" onClick={onClose}>
            Yopish
          </Button>
        ) : (
          <>
            <Button
              variant="ghost"
              onClick={onClose}
              disabled={running || start.isPending}
            >
              Bekor qilish
            </Button>
            <Button
              variant="danger"
              icon={<Trash2 className="size-4" />}
              loading={running || start.isPending}
              disabled={nothing && !running}
              onClick={confirm}
            >
              {running
                ? 'O‘chirilmoqda…'
                : ownJob?.state === 'failed'
                  ? 'Qayta urinish'
                  : nothing
                    ? 'O‘chiriladigani yo‘q'
                    : 'Ha, demo ma’lumotlarni o‘chirish'}
            </Button>
          </>
        )
      }
    >
      {state.isLoading ? (
        <Skeleton className="h-64" />
      ) : state.isError ? (
        <ErrorState
          message={errorMessage(state.error)}
          onRetry={() => void state.refetch()}
        />
      ) : report ? (
        <div className="flex flex-col gap-3">
          <p className="text-meta font-medium text-ok-700 dark:text-ok-300">
            Tayyor. Quyidagilar o‘chirildi:
          </p>
          <RemovalCounts plan={report} />
          <KeptList plan={report} />
        </div>
      ) : running && ownJob ? (
        <div className="flex flex-col gap-3">
          <p className="text-meta font-medium text-brand-600 dark:text-brand-300">
            O‘chirilmoqda — oynani yopmang. Soxta o‘lchovlar:{' '}
            <span className="tabular-nums">
              {formatNumber(ownJob.readingsDeleted)}
              {totalReadings ? ` / ${formatNumber(totalReadings)}` : ''}
            </span>
          </p>
          <Skeleton className="h-2" />
        </div>
      ) : plan ? (
        <div className="flex flex-col gap-3">
          <p className="text-meta text-muted">
            Faqat demo kod qo‘shgan narsalar o‘chadi va faqat {plan.district}
            da. Haqiqiy qozonxonalar, ularning platalari va graduslari qoladi;
            boshqa tumanlarga tegilmaydi.{' '}
            <span className="font-medium text-danger-600 dark:text-danger-400">
              Bu amalni ortga qaytarib bo‘lmaydi.
            </span>
          </p>
          {ownJob?.state === 'failed' ? (
            <p className="text-meta font-medium text-danger-600">
              {ownJob.error}
            </p>
          ) : null}
          {nothing ? (
            <p className="rounded-lg bg-[var(--surface-sunken)] px-3 py-2.5 text-ui text-ink">
              Demo ma’lumot qolmagan.
            </p>
          ) : (
            <RemovalCounts plan={plan} />
          )}
          {plan.outsideDistrict > 0 ? (
            <p className="text-meta font-medium text-warn-700 dark:text-warn-300">
              {plan.district}dan tashqarida {plan.outsideDistrict} ta mos yozuv
              bor — ularga tegilmaydi.
            </p>
          ) : null}
          <KeptList plan={plan} />
          {plan.boilersRemoved.length > 0 ? (
            <div className="flex flex-col gap-1.5">
              <p className="text-meta font-medium text-ink">
                O‘chiriladigan demo qozonxonalar
              </p>
              <ul className="flex max-h-[30vh] flex-col overflow-y-auto rounded-lg ring-1 ring-[var(--border-subtle)]">
                {plan.boilersRemoved.map((boiler, index) => (
                  <li
                    key={boiler.id}
                    className={cn(
                      // ⚠️ shrink-0: `truncate` bilan flex qator qisqarib, matn qirqilardi.
                      'shrink-0 truncate px-3 py-2 text-ui text-strong',
                      index > 0 && 'border-t border-[var(--border-cell)]',
                    )}
                  >
                    {boiler.name}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
    </Modal>
  );
}
