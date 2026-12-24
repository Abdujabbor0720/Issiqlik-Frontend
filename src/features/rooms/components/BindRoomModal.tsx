import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { errorMessage, getPaged, post } from '@/shared/api/client';
import { API, qk, ROOM_QUERY_KEYS } from '@/shared/api/endpoints';
import type { Boiler, RoomListRow } from '@/shared/api/types';
import { useDistricts } from '@/shared/hooks/useCatalogOptions';
import { useDebounce } from '@/shared/hooks/useDebounce';
import { Button, Field, Input, Modal, Select, Skeleton } from '@/shared/ui';
import { boilerName } from '@/shared/utils/boiler';
import { cn } from '@/shared/utils/cn';
import { deviceNumber } from '@/shared/utils/device';
import { formatNumber } from '@/shared/utils/format';

/** Tanlangan bino — ro'yxat qidiruvi o'zgarsa ham yo'qolmaydi. */
interface PickedBuilding {
  id: string;
  name: string;
  districtId: string | null;
}

/**
 * MODULNI XONAGA BIRIKTIRISH OYNASI — «Xona harorati» bo'limi.
 *
 * Uch savol: qaysi MODUL, qaysi BINO, qaysi XONA. Qatordan ochilganda
 * ma'lum bo'lganlari to'ldirilgan keladi:
 *   • biriktirilmagan modul → modul tayyor, bino va xona tanlanadi;
 *   • biriktirilgan modul → hammasi to'lgan: nomlash yoki ko'chirish;
 *   • modulsiz xona → bino va xona tayyor, yangi modul tanlanadi.
 *
 * ⚠️ Modul ro'yxati — server aytgan «biriktirilmagan»lar: band modul bu
 * yerda chiqmaydi, u o'z qatoridan ko'chiriladi. Aks holda ishlab turgan
 * xonaning moduli bexosdan boshqa binoga o'tib ketardi.
 */
export function BindRoomModal({
  open,
  row,
  onClose,
}: {
  open: boolean;
  row: RoomListRow | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [moduleId, setModuleId] = useState('');
  const [building, setBuilding] = useState<PickedBuilding | null>(null);
  const [districtId, setDistrictId] = useState('');
  const [search, setSearch] = useState('');
  const [roomName, setRoomName] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const debouncedSearch = useDebounce(search);

  useEffect(() => {
    if (!open) return;
    setModuleId(row?.module?.id ?? '');
    setBuilding(
      row?.boiler
        ? {
            id: row.boiler.id,
            name: boilerName(row.institution, row.boiler.lotNumber),
            districtId: row.district?.id ?? null,
          }
        : null,
    );
    setDistrictId(row?.district?.id ?? '');
    setSearch('');
    setRoomName(row?.name ?? '');
    setNote(row?.note ?? '');
    setError(null);
  }, [open, row]);

  const fixedModule = row?.module ?? null;
  const districts = useDistricts(open);

  const moduleParams = { state: 'unbound', limit: 200 } as const;
  const modules = useQuery({
    queryKey: qk.roomList(moduleParams),
    queryFn: () =>
      getPaged<RoomListRow>(API.rooms.list, { params: moduleParams }),
    enabled: open && !fixedModule,
  });

  const buildingParams = {
    limit: 20,
    ...(debouncedSearch ? { search: debouncedSearch } : {}),
    ...(districtId ? { districtIds: districtId } : {}),
  };
  const buildings = useQuery({
    queryKey: qk.boilers(buildingParams),
    queryFn: () =>
      getPaged<Boiler>(API.boilers.list, { params: buildingParams }),
    enabled: open && !building,
    placeholderData: (previous) => previous,
  });

  const mutation = useMutation({
    mutationFn: (target: PickedBuilding) =>
      post<RoomListRow>(API.rooms.bindModule(moduleId), {
        boilerId: target.id,
        roomName: roomName.trim(),
        note: note.trim(),
      }),
    onSuccess: (result) => {
      toast.success(
        row?.module && row.boiler?.id === result.boiler?.id
          ? `«${result.name}» saqlandi`
          : `«${result.name}» — ${deviceNumber(result.module?.seqNo)} biriktirildi`,
      );
      for (const key of ROOM_QUERY_KEYS) {
        void queryClient.invalidateQueries({ queryKey: [key] });
      }
      onClose();
    },
    onError: (err) => setError(errorMessage(err)),
  });

  const submit = (): void => {
    if (!moduleId) return setError('ESP32 modulini tanlang');
    if (!building) return setError('Modul o‘rnatilgan binoni tanlang');
    if (!roomName.trim()) return setError('Xona nomini yozing');
    setError(null);
    mutation.mutate(building);
  };

  /** Ro'yxatdan modul tanlanganda uning tumani binolarni toraytiradi. */
  const pickModule = (id: string): void => {
    setModuleId(id);
    setError(null);
    const picked = modules.data?.items.find((item) => item.module?.id === id);
    if (!building && picked?.district) setDistrictId(picked.district.id);
  };

  const picked =
    row?.module || !modules.data
      ? row
      : (modules.data.items.find((item) => item.module?.id === moduleId) ??
        null);
  const reported = picked?.institution ?? picked?.reported.institution ?? null;
  const moving = Boolean(
    fixedModule && row?.boiler && building && building.id !== row.boiler.id,
  );
  /* ⚠️ ID raqam har tumanda alohida — ko'chganda o'zgaradi, bu oldindan
     aytiladi: raqam modul ustiga yozib qo'yilgan bo'lishi mumkin. */
  const districtChanges = Boolean(
    picked?.district &&
    building?.districtId &&
    picked.module &&
    building.districtId !== picked.district.id,
  );
  const items = buildings.data?.items ?? [];
  const hidden = (buildings.data?.meta.total ?? 0) - items.length;

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      title={row?.boiler && fixedModule ? 'Xona moduli' : 'Modulni biriktirish'}
      description="Modul harorati tanlangan binoning shu xonasiga yoziladi"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Bekor qilish
          </Button>
          <Button
            variant="primary"
            loading={mutation.isPending}
            onClick={submit}
          >
            {row?.boiler && fixedModule ? 'Saqlash' : 'Biriktirish'}
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <Field
          label="ESP32 moduli"
          required
          hint={
            reported && !building
              ? `Plata aytgan joy: «${reported}»`
              : undefined
          }
        >
          {(id) =>
            fixedModule ? (
              <p
                id={id}
                className="flex flex-wrap items-baseline gap-x-2 rounded-lg bg-[var(--surface-sunken)] px-3 py-2 ring-1 ring-[var(--border-subtle)] ring-inset"
              >
                <span className="font-mono text-ui font-semibold text-strong tabular-nums">
                  {deviceNumber(fixedModule.seqNo)}
                </span>
                <span className="font-mono text-meta break-all text-muted">
                  {fixedModule.deviceId}
                </span>
              </p>
            ) : (
              <Select
                id={id}
                value={moduleId}
                onChange={(event) => pickModule(event.target.value)}
              >
                <option value="">
                  {modules.isLoading
                    ? 'Yuklanmoqda…'
                    : (modules.data?.items.length ?? 0) === 0
                      ? 'Biriktirilmagan xona moduli yo‘q'
                      : 'Tanlang…'}
                </option>
                {(modules.data?.items ?? []).map((item) =>
                  item.module ? (
                    <option key={item.key} value={item.module.id}>
                      {[
                        deviceNumber(item.module.seqNo),
                        item.module.deviceId,
                        item.district?.shortName ?? item.reported.district,
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </option>
                  ) : null,
                )}
              </Select>
            )
          }
        </Field>

        {building ? (
          <Field label="Bino" required>
            {(id) => (
              <div
                id={id}
                className="flex items-center gap-3 rounded-lg bg-brand-50 px-3 py-2 ring-1 ring-brand-200 ring-inset dark:bg-brand-400/12 dark:ring-brand-400/30"
              >
                <Building2
                  className="size-4 shrink-0 text-brand-600 dark:text-brand-300"
                  aria-hidden
                />
                <span className="min-w-0 flex-1 text-ui font-semibold text-strong">
                  {building.name}
                </span>
                {/* ⚠️ Modulsiz xona o'z binosida: bu oynada u ko'chmaydi. */}
                {row?.roomId && !fixedModule ? null : (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setBuilding(null)}
                  >
                    Boshqa bino
                  </Button>
                )}
              </div>
            )}
          </Field>
        ) : (
          <Field label="Bino" required>
            {(id) => (
              <div className="flex flex-col gap-2">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <Input
                    id={id}
                    type="search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    /* ⚠️ Enter qidiruvda formani yubormasin. */
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') event.preventDefault();
                    }}
                    placeholder="Muassasa, manzil yoki lot…"
                    leading={<Search className="size-4" />}
                  />
                  {(districts.data?.length ?? 0) > 1 ? (
                    <Select
                      aria-label="Bino tumani"
                      value={districtId}
                      onChange={(event) => setDistrictId(event.target.value)}
                    >
                      <option value="">Barcha tumanlar</option>
                      {(districts.data ?? []).map((district) => (
                        <option key={district.id} value={district.id}>
                          {district.name}
                        </option>
                      ))}
                    </Select>
                  ) : null}
                </div>

                {buildings.isLoading ? (
                  <Skeleton className="h-40" />
                ) : buildings.isError ? (
                  <p className="text-meta text-danger-600 dark:text-danger-300">
                    {errorMessage(buildings.error)}
                  </p>
                ) : items.length === 0 ? (
                  <p className="rounded-lg bg-[var(--surface-sunken)] px-3 py-3 text-meta text-muted">
                    Bino topilmadi. Qidiruvni o‘zgartiring yoki binoni avval
                    «Kotyollar» bo‘limida qo‘shing.
                  </p>
                ) : (
                  <ul
                    aria-label="Binolar"
                    className={cn(
                      'max-h-56 divide-y divide-[var(--border-subtle)] overflow-y-auto rounded-lg ring-1 ring-[var(--border-subtle)] ring-inset',
                      buildings.isPlaceholderData && 'opacity-60',
                    )}
                  >
                    {items.map((item) => {
                      const name = boilerName(
                        item.organization?.name,
                        item.lotNumber,
                      );
                      const place = [item.district?.shortName, item.address]
                        .filter(Boolean)
                        .join(', ');
                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            onClick={() => {
                              setBuilding({
                                id: item.id,
                                name,
                                districtId: item.districtId,
                              });
                              setError(null);
                            }}
                            className="flex min-h-11 w-full flex-col justify-center px-3 py-1.5 text-left transition-colors outline-none hover:bg-[var(--surface-sunken)] focus-visible:bg-[var(--surface-sunken)] focus-visible:ring-2 focus-visible:ring-brand-400 focus-visible:ring-inset"
                          >
                            <span className="text-ui font-medium text-strong">
                              {name}
                            </span>
                            {place ? (
                              <span className="text-micro text-muted">
                                {place}
                              </span>
                            ) : null}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
                {hidden > 0 ? (
                  <p className="text-micro text-muted">
                    Yana {formatNumber(hidden)} ta bino bor — nomini yozib
                    toping.
                  </p>
                ) : null}
              </div>
            )}
          </Field>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Xona nomi" required>
            {(id) => (
              <Input
                id={id}
                value={roomName}
                maxLength={120}
                onChange={(event) => setRoomName(event.target.value)}
                placeholder="Masalan, 5-sinf"
                autoComplete="off"
              />
            )}
          </Field>
          <Field label="Izoh">
            {(id) => (
              <Input
                id={id}
                value={note}
                maxLength={400}
                onChange={(event) => setNote(event.target.value)}
                placeholder="2-qavat, chap tomon"
                autoComplete="off"
              />
            )}
          </Field>
        </div>

        {moving || districtChanges ? (
          <ul className="flex flex-col gap-1 rounded-lg bg-warn-50 px-3 py-2 text-meta text-warn-800 ring-1 ring-warn-200 ring-inset dark:bg-warn-400/12 dark:text-warn-200 dark:ring-warn-400/25">
            {moving ? (
              <li>
                Modul boshqa binoga ko‘chadi. «{row?.name ?? 'Eski xona'}» va
                uning tarixi avvalgi binoda qoladi.
              </li>
            ) : null}
            {districtChanges ? (
              <li>
                Bino boshqa tumanda: modul o‘sha tumanning navbatdagi ID
                raqamini oladi.
              </li>
            ) : null}
          </ul>
        ) : null}

        {error ? (
          <p
            role="alert"
            className="rounded-lg bg-danger-50 px-3 py-2 text-meta font-medium text-danger-700 ring-1 ring-danger-200 ring-inset dark:bg-danger-500/14 dark:text-danger-300 dark:ring-danger-400/30"
          >
            {error}
          </p>
        ) : null}
        {/* Enter bilan yuborish uchun — ko'rinadigan tugma oyna pastida. */}
        <button type="submit" hidden aria-hidden tabIndex={-1} />
      </form>
    </Modal>
  );
}
