import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { errorMessage, get } from '@/shared/api/client';
import { API, qk } from '@/shared/api/endpoints';
import type {
  DevicePassport,
  DevicePassportField,
  DeviceRow,
} from '@/shared/api/types';
import { DEVICE_TYPE_META } from '@/shared/constants/device-type';
import { FUEL_LABELS } from '@/shared/constants/status';
import { Button, ErrorState, Modal, Skeleton } from '@/shared/ui';
import { formatDateTimeUz } from '@/shared/utils/date';
import { deviceNumber } from '@/shared/utils/device';
import { formatNumber } from '@/shared/utils/format';

/**
 * QURILMA PASPORTI — sozlar boti (Telegram) orqali kiritilgan ma'lumot.
 *
 * ⚠️ Faqat KO'RISH. Yuqorida — amaldagi qiymatlar (qo'lda kiritilgani
 * birinchi), pastda — plata yuborgan XOM qiymatlar: telemetriya qo'lda
 * kiritilganini hech qachon bosmaydi, farqni shu yerda ko'rish mumkin.
 * ⚠️ Qiymatlar oddiy matn sifatida chiqadi (React o'zi ekranlaydi) —
 * `dangerouslySetInnerHTML` ishlatilmasin: nomlar platadan keladi.
 */
export function DevicePassportModal({
  device,
  onClose,
}: {
  device: DeviceRow | null;
  onClose: () => void;
}) {
  const query = useQuery({
    queryKey: qk.devicePassport(device?.id ?? ''),
    queryFn: () => get<DevicePassport>(API.devices.passport(device?.id ?? '')),
    enabled: device !== null,
  });

  return (
    <Modal
      open={device !== null}
      onClose={onClose}
      liveRefresh
      title={device ? `${device.deviceId} — pasport` : 'Pasport'}
      description={device ? deviceNumber(device.seqNo) : undefined}
      footer={
        <Button variant="ghost" onClick={onClose}>
          Yopish
        </Button>
      }
    >
      {query.isError ? (
        <ErrorState
          message={errorMessage(query.error)}
          onRetry={() => void query.refetch()}
        />
      ) : query.data ? (
        <PassportBody passport={query.data} />
      ) : (
        <Skeleton className="h-[320px]" />
      )}
    </Modal>
  );
}

function PassportBody({ passport }: { passport: DevicePassport }) {
  const { values, manual, reported } = passport;
  const isRoom = values.device_kind === 'xona';
  const edited = Object.keys(manual).length > 0;

  const row = (field: DevicePassportField, label: string, value: ReactNode) => {
    const mark = manual[field];
    return (
      <PassportRow
        label={label}
        value={value}
        hint={mark ? `${mark.by}, ${formatDateTimeUz(mark.at)}` : undefined}
      />
    );
  };

  return (
    <div className="flex flex-col gap-5">
      {/* ⚠️ «Keyin panelda…» — kotyol yozuvi panelda ham tahrirlanadi, izoh
          esa faqat bot/API tahririni biladi. */}
      <p className="text-meta text-muted">
        {edited
          ? 'Qiymat ostida — uni bot yoki admin API orqali kim va qachon kiritgani. Keyin panelda tuzatilgan bo‘lishi mumkin.'
          : 'Bu qurilmaga bot orqali hali hech narsa kiritilmagan.'}
      </p>

      <dl>
        <PassportRow label="Hudud" value={passport.district?.name} />
        <PassportRow label="Muassasa turi" value={passport.objectType?.name} />
        {row('org_name', 'Muassasa', values.org_name)}
        {row(
          'device_kind',
          'Qurilma turi',
          values.device_kind
            ? DEVICE_TYPE_META[values.device_kind].label
            : null,
        )}
        {row('address', 'Manzil', values.address)}
        {row(
          'lat',
          'Geolokatsiya',
          values.lat !== null && values.lng !== null
            ? `${values.lat}, ${values.lng}`
            : null,
        )}
        {isRoom ? null : (
          <>
            {row('boiler_brand', 'Kotyol markasi', values.boiler_brand)}
            {row(
              'fuel_type',
              'Yoqilg‘i',
              values.fuel_type ? FUEL_LABELS[values.fuel_type] : null,
            )}
            {row(
              'power_kw',
              'Quvvati',
              values.power_kw !== null
                ? `${formatNumber(values.power_kw)} kVt`
                : null,
            )}
            {row('install_year', 'O‘rnatilgan yili', values.install_year)}
          </>
        )}
        {row('responsible_name', 'Mas‘ul shaxs', values.responsible_name)}
        {row('responsible_phone', 'Mas‘ul telefoni', values.responsible_phone)}
      </dl>

      <section>
        <h3 className="text-ui font-semibold text-strong">
          Qurilma yuborgan qiymatlar
        </h3>
        <p className="mt-0.5 text-meta text-muted">
          Solishtirish uchun — yuqoridagi ma’lumotni o‘zgartirmaydi.
        </p>
        <dl className="mt-1">
          <PassportRow label="Hudud" value={reported.district} />
          <PassportRow label="Muassasa turi" value={reported.objectType} />
          <PassportRow label="Muassasa" value={reported.institution} />
          <PassportRow
            label="Qurilma turi"
            value={DEVICE_TYPE_META[passport.hardwareKind].label}
          />
        </dl>
      </section>
    </div>
  );
}

function PassportRow({
  label,
  value,
  hint,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
}) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-[var(--border-cell)] py-2 last:border-0">
      <dt className="shrink-0 text-meta text-muted">{label}</dt>
      <dd className="min-w-0 text-right">
        <span className="block text-ui font-medium break-words text-strong">
          {value ?? '—'}
        </span>
        {hint ? (
          <span className="block text-micro break-words text-faint">
            {hint}
          </span>
        ) : null}
      </dd>
    </div>
  );
}
