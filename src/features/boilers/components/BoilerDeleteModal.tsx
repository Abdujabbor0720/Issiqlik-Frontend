import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import toast from 'react-hot-toast';
import { del, errorMessage, get } from '@/shared/api/client';
import { API, qk } from '@/shared/api/endpoints';
import type {
  Boiler,
  BoilerDeletePreview,
  BoilerDeleteResult,
} from '@/shared/api/types';
import { Button, ErrorState, Modal, Skeleton, Switch } from '@/shared/ui';
import { boilerName } from '@/shared/utils/boiler';
import { formatNumber } from '@/shared/utils/format';

/** O'chirishdan keyin yangilanadigan ekranlar — eski raqam qolmasin. */
const AFFECTED = [
  'boilers',
  'boiler',
  'summary',
  'districtRows',
  'gauges',
  'attention',
  'map',
  'points',
  'alerts',
  'incidents',
  'devices',
];

function Tile({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg bg-[var(--surface-sunken)] px-3 py-2.5">
      <div className="text-micro text-faint">{label}</div>
      <div className="text-ui font-semibold tabular-nums text-strong">
        {formatNumber(value)}
      </div>
    </div>
  );
}

/**
 * KOTYOLNI BUTUNLAY O'CHIRISH — faqat ARXIVDAGI kotyol (`boilers.purge`).
 *
 * ⚠️ Avval aniq nima o'chishi ko'rsatiladi, tugma esa «tushundim»
 * belgisisiz yoqilmaydi: amal ortga qaytmaydi va telemetriya, XAVF
 * tarixini birga olib ketadi. Platalar o'chmaydi — bo'shatiladi.
 */
export function BoilerDeleteModal({
  boiler,
  onClose,
}: {
  boiler: Boiler | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [understood, setUnderstood] = useState(false);

  const preview = useQuery({
    queryKey: qk.boilerDeletePreview(boiler?.id ?? ''),
    queryFn: () =>
      get<BoilerDeletePreview>(API.boilers.deletePreview(boiler?.id ?? '')),
    enabled: Boolean(boiler),
    staleTime: 0,
  });

  const close = () => {
    setUnderstood(false);
    onClose();
  };

  const mutation = useMutation({
    /* ⚠️ Yillik telemetriya bir tranzaksiyada o'chadi — 30 s chegarasi yetmasligi mumkin. */
    mutationFn: (id: string) =>
      del<BoilerDeleteResult>(API.boilers.one(id), { timeout: 180_000 }),
    onSuccess: (result) => {
      toast.success(
        `Kotyol butunlay o‘chirildi: ${formatNumber(result?.readings ?? 0)} ta o‘lchov bilan`,
      );
      for (const key of AFFECTED) {
        void queryClient.invalidateQueries({ queryKey: [key] });
      }
      close();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const name = boiler
    ? boilerName(boiler.organization?.name, boiler.lotNumber)
    : '';
  const data = preview.data;

  return (
    <Modal
      open={Boolean(boiler)}
      onClose={mutation.isPending ? () => undefined : close}
      title="Kotyolni butunlay o‘chirish"
      description={name}
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={close} disabled={mutation.isPending}>
            Bekor qilish
          </Button>
          <Button
            variant="danger"
            icon={<Trash2 className="size-4" />}
            loading={mutation.isPending}
            disabled={!data?.isArchived || !understood}
            onClick={() => boiler && mutation.mutate(boiler.id)}
          >
            Butunlay o‘chirish
          </Button>
        </>
      }
    >
      {preview.isLoading ? (
        <Skeleton className="h-48" />
      ) : preview.isError ? (
        <ErrorState
          message={errorMessage(preview.error)}
          onRetry={() => void preview.refetch()}
        />
      ) : data ? (
        <div className="flex flex-col gap-3">
          <p className="text-meta text-muted">
            <strong className="text-strong">{name}</strong> va uning butun
            tarixi bazadan o‘chiriladi.{' '}
            <span className="font-medium text-danger-600 dark:text-danger-400">
              Bu amalni ortga qaytarib bo‘lmaydi.
            </span>
          </p>
          {!data.isArchived ? (
            <p className="text-meta font-medium text-warn-700 dark:text-warn-300">
              Kotyol arxivda emas — avval uni arxivlang.
            </p>
          ) : null}
          <div className="grid grid-cols-2 gap-2">
            <Tile label="O‘lchovlar" value={data.readings} />
            <Tile label="XAVF hodisalari" value={data.incidents} />
            <Tile label="Ogohlantirishlar" value={data.alerts} />
            <Tile label="Xonalar" value={data.rooms} />
          </div>
          {data.devices > 0 ? (
            <p className="text-meta text-muted">
              {data.devices} ta plata o‘chmaydi — kotyoldan bo‘shatiladi va uni
              boshqa kotyolga ulash mumkin.
            </p>
          ) : null}
          <div className="flex items-center justify-between gap-3 rounded-lg bg-[var(--surface-sunken)] px-3 py-2.5">
            <span className="text-ui font-medium text-ink">
              Tushundim — tarix abadiy o‘chadi
            </span>
            <Switch
              checked={understood}
              label="Tushundim — tarix abadiy o‘chadi"
              onChange={setUnderstood}
              disabled={!data.isArchived || mutation.isPending}
            />
          </div>
        </div>
      ) : null}
    </Modal>
  );
}
