import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { del, errorMessage, get } from '@/shared/api/client';
import { API, qk } from '@/shared/api/endpoints';
import type {
  Boiler,
  BoilerDeletePreview,
  BoilerDeleteResult,
} from '@/shared/api/types';
import { Button, Modal } from '@/shared/ui';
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

/** «4 654 ta o'lchov, 12 ta XAVF hodisasi» — nol bo'lganlari tushiriladi. */
function describe(data: BoilerDeletePreview): string | null {
  const parts = [
    [data.readings, 'o‘lchov'],
    [data.incidents, 'XAVF hodisasi'],
    [data.alerts, 'ogohlantirish'],
    [data.rooms, 'xona'],
  ] as const;
  const text = parts
    .filter(([count]) => count > 0)
    .map(([count, label]) => `${formatNumber(count)} ta ${label}`)
    .join(', ');
  return text || null;
}

/**
 * KOTYOLNI O'CHIRISH — BITTA tasdiq (`boilers.purge`, arxivlash shart emas).
 *
 * ⚠️ Biznes qarori: «arxivlash yonida o'chirish tugmasi, bir marta
 * tasdiq». Tasdiq oynasida kotyol bilan birga nima o'chishi ham aytiladi;
 * u yuklanmaguncha ham tugma ishlaydi — sonlar faqat ma'lumot uchun.
 * Platalar o'chmaydi — kotyoldan bo'shatiladi.
 */
export function BoilerDeleteModal({
  boiler,
  onClose,
}: {
  boiler: Boiler | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();

  const preview = useQuery({
    queryKey: qk.boilerDeletePreview(boiler?.id ?? ''),
    queryFn: () =>
      get<BoilerDeletePreview>(API.boilers.deletePreview(boiler?.id ?? '')),
    enabled: Boolean(boiler),
    staleTime: 0,
  });

  const mutation = useMutation({
    /* ⚠️ Yillik telemetriya bir tranzaksiyada o'chadi — 30 s chegarasi yetmasligi mumkin. */
    mutationFn: (id: string) =>
      del<BoilerDeleteResult>(API.boilers.one(id), { timeout: 180_000 }),
    onSuccess: () => {
      toast.success('Kotyol o‘chirildi');
      for (const key of AFFECTED) {
        void queryClient.invalidateQueries({ queryKey: [key] });
      }
      onClose();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const name = boiler
    ? boilerName(boiler.organization?.name, boiler.lotNumber)
    : '';
  const data = preview.data;
  const extra = data ? describe(data) : null;

  return (
    <Modal
      open={Boolean(boiler)}
      onClose={mutation.isPending ? () => undefined : onClose}
      title="Kotyolni o‘chirish"
      size="sm"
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
            variant="danger"
            icon={<Trash2 className="size-4" />}
            loading={mutation.isPending}
            onClick={() => boiler && mutation.mutate(boiler.id)}
          >
            Ha, o‘chirish
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-2">
        <p className="text-ui text-ink">
          <strong className="text-strong">{name}</strong> rostdan ham
          o‘chirilsinmi?
        </p>
        {extra ? (
          <p className="text-meta text-muted">Birga o‘chadi: {extra}.</p>
        ) : null}
        {data && data.devices > 0 ? (
          <p className="text-meta text-muted">
            Plata o‘chmaydi — kotyoldan bo‘shatiladi.
          </p>
        ) : null}
        <p className="text-meta font-medium text-danger-600 dark:text-danger-400">
          Bu amalni ortga qaytarib bo‘lmaydi.
        </p>
      </div>
    </Modal>
  );
}
