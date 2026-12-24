import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  EyeOff,
  LineChart,
  Link2,
  Pencil,
  Search,
  Snowflake,
  Thermometer,
  ThermometerSnowflake,
  ThermometerSun,
  Trash2,
  Unlink,
  WifiOff,
  type LucideIcon,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { del, errorMessage, getPaged, post } from '@/shared/api/client';
import { API, qk, ROOM_QUERY_KEYS } from '@/shared/api/endpoints';
import type {
  RoomListPage,
  RoomListRow,
  RoomListState,
} from '@/shared/api/types';
import { ROOM_CONDITION, ROOM_STALE } from '@/shared/constants/status';
import { useDistricts } from '@/shared/hooks/useCatalogOptions';
import { useDebounce } from '@/shared/hooks/useDebounce';
import {
  Badge,
  Button,
  Card,
  CardBody,
  ConfirmModal,
  EmptyState,
  ErrorState,
  IconButton,
  Input,
  PageHeader,
  Pagination,
  Select,
  Skeleton,
  StatCard,
  Table,
  Td,
  Th,
  Tr,
  type StatTone,
} from '@/shared/ui';
import { boilerName } from '@/shared/utils/boiler';
import { cn } from '@/shared/utils/cn';
import { formatDateTimeUz, formatRelativeUz } from '@/shared/utils/date';
import { deviceNumber } from '@/shared/utils/device';
import {
  formatNumber,
  formatPercent,
  formatTemperature,
} from '@/shared/utils/format';
import { useAuthStore } from '@/store/auth.store';
import { ApiKeyModal, type IssuedKey } from '../devices/components/ApiKeyModal';
import { DeviceChartModal } from '../devices/components/DeviceChartModal';
import { PendingDevicesCard } from '../devices/components/PendingDevicesCard';
import { BindRoomModal } from './components/BindRoomModal';
import { ROOMS_REFRESH_MS } from './RoomsPanel';

/*
 * ⚠️ Sovuq / me'yordan past / me'yorda nomi va rangi — `ROOM_CONDITION` dan:
 * xona kotyol sahifasi va xaritada ham AYNI so'z bilan ko'rinadi.
 */
const STATE_META: Record<
  RoomListState,
  { label: string; icon: LucideIcon; tone: StatTone; chip: string }
> = {
  cold: {
    label: ROOM_CONDITION.cold.label,
    icon: Snowflake,
    tone: 'brand',
    chip: ROOM_CONDITION.cold.chip,
  },
  cool: {
    label: ROOM_CONDITION.cool.label,
    icon: ThermometerSnowflake,
    tone: 'warn',
    chip: ROOM_CONDITION.cool.chip,
  },
  normal: {
    label: ROOM_CONDITION.normal.label,
    icon: ThermometerSun,
    tone: 'ok',
    chip: ROOM_CONDITION.normal.chip,
  },
  stale: {
    label: 'O‘lchov yo‘q',
    icon: WifiOff,
    tone: 'idle',
    chip: ROOM_STALE.chip,
  },
  off: {
    label: 'Nazoratda emas',
    icon: EyeOff,
    tone: 'idle',
    chip: ROOM_STALE.chip,
  },
  unbound: {
    label: 'Biriktirilmagan',
    icon: Unlink,
    tone: 'neutral',
    chip: 'bg-brand-50 text-brand-700 ring-1 ring-brand-200 dark:bg-brand-400/12 dark:text-brand-200 dark:ring-brand-400/25',
  },
};

/** Kartalar tartibi — avval e'tibor talab qiladiganlar. */
const STATES: RoomListState[] = [
  'unbound',
  'cold',
  'cool',
  'normal',
  'stale',
  'off',
];

/**
 * XONA HARORATI — hamma binolarning xonalari va ulardagi ESP32 modullari.
 *
 * ⚠️ Modulning o'zi (token, proshivka, API kalit) «ESP32 modullari» da.
 * Bu bo'lim bitta savolga javob beradi: qaysi modul qaysi XONADA turibdi va
 * u yerda necha daraja. Biriktirish ham shu yerdan.
 */
export function RoomsPage() {
  const queryClient = useQueryClient();
  const can = useAuthStore((state) => state.can);

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [districtId, setDistrictId] = useState('');
  const [state, setState] = useState<RoomListState | null>(null);
  /** `null` — yopiq; `{ row: null }` — modul oynaning o'zida tanlanadi. */
  const [binding, setBinding] = useState<{ row: RoomListRow | null } | null>(
    null,
  );
  const [charting, setCharting] = useState<RoomListRow | null>(null);
  const [detaching, setDetaching] = useState<RoomListRow | null>(null);
  const [removing, setRemoving] = useState<RoomListRow | null>(null);
  const [issuedKey, setIssuedKey] = useState<IssuedKey | null>(null);

  const debouncedSearch = useDebounce(search);
  const params = useMemo(
    () => ({
      page,
      limit: 25,
      ...(debouncedSearch ? { search: debouncedSearch } : {}),
      ...(districtId ? { districtId } : {}),
      ...(state ? { state } : {}),
    }),
    [page, debouncedSearch, districtId, state],
  );

  const query = useQuery({
    queryKey: qk.roomList(params),
    queryFn: async () =>
      (await getPaged<RoomListRow>(API.rooms.list, {
        params,
      })) as RoomListPage,
    placeholderData: (previous) => previous,
    meta: { liveRefresh: ROOMS_REFRESH_MS },
  });
  const districts = useDistricts();

  const invalidate = (): void => {
    for (const key of ROOM_QUERY_KEYS) {
      void queryClient.invalidateQueries({ queryKey: [key] });
    }
  };

  const detachMutation = useMutation({
    mutationFn: (row: RoomListRow) =>
      post<RoomListRow>(API.rooms.detachModule(row.module?.id ?? '')),
    onSuccess: (row) => {
      toast.success(`${deviceNumber(row.module?.seqNo)} xonadan ajratildi`);
      setDetaching(null);
      invalidate();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const removeMutation = useMutation({
    mutationFn: (row: RoomListRow) => del(API.rooms.one(row.roomId ?? '')),
    onSuccess: () => {
      toast.success('Xona o‘chirildi');
      setRemoving(null);
      invalidate();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const items = query.data?.items ?? [];
  const meta = query.data?.meta;
  /* ⚠️ Server ikkala huquqni so'raydi: biriktirish modulni ham, binoning
     xonasini ham o'zgartiradi. */
  const canBind = can('devices.update') && can('boilers.update');
  const canRemove = can('boilers.update');
  const filtered = Boolean(debouncedSearch || districtId || state);

  return (
    <div className="flex flex-col gap-3">
      <PageHeader
        title="Xona harorati"
        subtitle={
          meta
            ? `Me‘yor ${meta.thresholds.normC} °C, eng past ruxsat ${meta.thresholds.minC} °C`
            : 'Yuklanmoqda…'
        }
        actions={
          canBind ? (
            <Button
              size="sm"
              variant="primary"
              icon={<Link2 className="size-3.5" />}
              onClick={() => setBinding({ row: null })}
            >
              Modul biriktirish
            </Button>
          ) : null
        }
      />

      <PendingDevicesCard onIssued={setIssuedKey} onlyType="xona" />

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
        {STATES.map((key, index) => (
          <StatCard
            key={key}
            index={index}
            /* ⚠️ Yumshoq defis: 360px ekranda karta tor — so'z kesilmasdan
               ikkinchi qatorga bo'linadi. */
            label={
              key === 'unbound'
                ? 'Biriktiril\u00ADmagan'
                : STATE_META[key].label
            }
            value={meta ? formatNumber(meta.counts[key]) : '—'}
            icon={STATE_META[key].icon}
            tone={STATE_META[key].tone}
            active={state === key}
            onClick={() => {
              setState((current) => (current === key ? null : key));
              setPage(1);
            }}
          />
        ))}
      </div>

      <Card>
        <CardBody className="flex flex-wrap items-center gap-2 py-3">
          <div className="min-w-[220px] flex-1">
            <Input
              type="search"
              aria-label="Xona va modullar bo‘yicha qidiruv"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="ID raqam, xona, muassasa yoki identifikator…"
              leading={<Search className="size-4" />}
            />
          </div>
          {(districts.data?.length ?? 0) > 1 ? (
            <Select
              aria-label="Tuman bo‘yicha"
              value={districtId}
              onChange={(event) => {
                setDistrictId(event.target.value);
                setPage(1);
              }}
              className="w-auto min-w-[170px]"
            >
              <option value="">Barcha tumanlar</option>
              {(districts.data ?? []).map((district) => (
                <option key={district.id} value={district.id}>
                  {district.name}
                </option>
              ))}
            </Select>
          ) : null}
        </CardBody>
      </Card>

      <Card className="overflow-hidden">
        {query.isLoading ? (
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
            icon={Thermometer}
            title={filtered ? 'Hech narsa topilmadi' : 'Xona moduli hali yo‘q'}
            description={
              filtered
                ? 'Qidiruv yoki filtrni o‘zgartirib ko‘ring.'
                : 'Xonaga o‘rnatilgan ESP32 moduli birinchi signalini yuborganda shu yerda ko‘rinadi — uni bino va xonaga biriktirasiz.'
            }
          />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>ID raqam</Th>
                  <Th>Xona</Th>
                  <Th>Harorat</Th>
                  <Th>Holat</Th>
                  <Th>Muassasa</Th>
                  <Th>Tuman</Th>
                  <Th>Oxirgi o‘lchov</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {items.map((row) => (
                  <RoomRow
                    key={row.key}
                    row={row}
                    canBind={canBind}
                    canRemove={canRemove}
                    onBind={() => setBinding({ row })}
                    onChart={() => setCharting(row)}
                    onDetach={() => setDetaching(row)}
                    onRemove={() => setRemoving(row)}
                  />
                ))}
              </tbody>
            </Table>
            {meta ? <Pagination meta={meta} onPage={setPage} /> : null}
          </>
        )}
      </Card>

      <BindRoomModal
        open={binding !== null}
        row={binding?.row ?? null}
        onClose={() => setBinding(null)}
      />

      <DeviceChartModal
        device={
          charting?.module
            ? {
                ...charting.module,
                location: {
                  institution: charting.institution
                    ? { name: charting.institution }
                    : null,
                },
              }
            : null
        }
        onClose={() => setCharting(null)}
      />

      <ApiKeyModal value={issuedKey} onClose={() => setIssuedKey(null)} />

      <ConfirmModal
        open={detaching !== null}
        onClose={() => setDetaching(null)}
        onConfirm={() => detaching && detachMutation.mutate(detaching)}
        loading={detachMutation.isPending}
        title="Modulni ajratish"
        confirmLabel="Ajratish"
        message={
          <>
            <strong>{deviceNumber(detaching?.module?.seqNo)}</strong> moduli
            endi «{detaching?.name ?? 'bu xona'}» xonasiga harorat yozmaydi va
            «Biriktirilmagan» ga qaytadi.
            <br />
            <span className="text-muted">
              Xona va uning tarixi binoda qoladi.
            </span>
          </>
        }
      />

      <ConfirmModal
        open={removing !== null}
        onClose={() => setRemoving(null)}
        onConfirm={() => removing && removeMutation.mutate(removing)}
        loading={removeMutation.isPending}
        title="Xonani o‘chirish"
        confirmLabel="O‘chirish"
        message={
          <>
            <strong>«{removing?.name}»</strong> xonasi va uning butun harorat
            tarixi o‘chiriladi. Buni qaytarib bo‘lmaydi.
          </>
        }
      />
    </div>
  );
}

function RoomRow({
  row,
  canBind,
  canRemove,
  onBind,
  onChart,
  onDetach,
  onRemove,
}: {
  row: RoomListRow;
  canBind: boolean;
  canRemove: boolean;
  onBind: () => void;
  onChart: () => void;
  onDetach: () => void;
  onRemove: () => void;
}) {
  const { module } = row;
  const meta = STATE_META[row.state];
  const isRoomModule = module?.deviceType === 'xona';
  /*
   * ⚠️ Kotyol modulining datchigi (`deviceType: kotyol`) bu yerdan
   * ko'chirilmaydi: u kotyolga biriktirilgan, xona uning yon mahsuloti.
   */
  const needsModule = row.state === 'unbound' || row.canTakeModule;

  return (
    <Tr className={cn(row.state === 'off' && 'opacity-60')}>
      <Td className="whitespace-nowrap">
        {module ? (
          <>
            <span className="block font-mono font-semibold text-strong tabular-nums">
              {deviceNumber(module.seqNo)}
            </span>
            <span className="flex items-center gap-1.5 font-mono text-micro text-muted">
              <span
                aria-hidden
                className={cn(
                  'size-1.5 shrink-0 rounded-full',
                  module.online ? 'bg-ok-500' : 'bg-idle-300 dark:bg-idle-500',
                )}
              />
              {module.deviceId}
              <span className="sr-only">
                {module.online ? 'onlayn' : 'oflayn'}
              </span>
            </span>
          </>
        ) : (
          <span className="text-muted">
            {row.canTakeModule ? 'Modulsiz' : 'Kotyol datchigi'}
          </span>
        )}
      </Td>

      <Td>
        <div className="max-w-[16rem]">
          {row.name ? (
            <p className="font-medium text-strong">{row.name}</p>
          ) : (
            <p className="text-muted">
              {row.boiler ? 'Birinchi signal kutilmoqda' : 'Xona tanlanmagan'}
            </p>
          )}
          {row.note ? (
            <p className="truncate text-micro text-muted" title={row.note}>
              {row.note}
            </p>
          ) : null}
          {row.isAutoCreated && canBind && isRoomModule ? (
            <button
              type="button"
              onClick={onBind}
              className="rounded-sm text-micro font-semibold text-brand-700 underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-brand-400 dark:text-brand-200"
            >
              Xonani nomlash
            </button>
          ) : null}
        </div>
      </Td>

      <Td className="whitespace-nowrap tabular-nums">
        <span
          className={cn(
            'block text-[17px] font-semibold',
            row.condition ? ROOM_CONDITION[row.condition].text : 'text-muted',
          )}
        >
          {formatTemperature(row.temperature)}
        </span>
        {row.humidity !== null ? (
          <span className="text-micro text-muted">
            Namlik {formatPercent(row.humidity)}
          </span>
        ) : null}
      </Td>

      <Td>
        <Badge className={meta.chip}>{meta.label}</Badge>
      </Td>

      <Td>
        <div className="max-w-[18rem]">
          {row.boiler ? (
            <Link
              to={`/boilers/${row.boiler.id}`}
              className="rounded-sm text-ink underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-brand-400"
            >
              {boilerName(row.institution, row.boiler.lotNumber)}
            </Link>
          ) : row.institution ? (
            <span className="text-ink">{row.institution}</span>
          ) : row.reported.institution ? (
            <Reported value={row.reported.institution} />
          ) : (
            <span className="text-faint">—</span>
          )}
        </div>
      </Td>

      <Td className="whitespace-nowrap">
        {row.district ? (
          row.district.shortName
        ) : row.reported.district ? (
          <Reported value={row.reported.district} />
        ) : (
          <span className="text-faint">—</span>
        )}
      </Td>

      <Td className="whitespace-nowrap text-muted">
        <span
          title={
            row.lastReadingAt ? formatDateTimeUz(row.lastReadingAt) : undefined
          }
        >
          {row.lastReadingAt
            ? formatRelativeUz(row.lastReadingAt)
            : 'hali kelmagan'}
        </span>
      </Td>

      <Td align="right">
        <span className="flex items-center justify-end gap-1">
          {canBind && needsModule ? (
            <Button
              size="sm"
              variant="secondary"
              icon={<Link2 className="size-3.5" />}
              onClick={onBind}
            >
              Biriktirish
            </Button>
          ) : null}
          {module ? (
            <IconButton label="Grafik" onClick={onChart}>
              <LineChart className="size-3.5" />
            </IconButton>
          ) : null}
          {canBind && isRoomModule && row.boiler ? (
            <>
              <IconButton label="Nomlash yoki ko‘chirish" onClick={onBind}>
                <Pencil className="size-3.5" />
              </IconButton>
              <IconButton label="Modulni ajratish" danger onClick={onDetach}>
                <Unlink className="size-3.5" />
              </IconButton>
            </>
          ) : null}
          {/* ⚠️ Faqat MODULSIZ xona: modul ulangan bo'lsa, xona keyingi
              signalda nomsiz bo'lib qayta paydo bo'lardi. */}
          {canRemove && row.roomId && !module ? (
            <IconButton label="Xonani o‘chirish" danger onClick={onRemove}>
              <Trash2 className="size-3.5" />
            </IconButton>
          ) : null}
        </span>
      </Td>
    </Tr>
  );
}

/** Plata aytgan, hali tasdiqlanmagan joy. */
function Reported({ value }: { value: string }) {
  return (
    <span
      className="text-warn-700 italic dark:text-warn-300"
      title="Plata aytgan — hali tasdiqlanmagan"
    >
      {value}
    </span>
  );
}
