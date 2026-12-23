import { Unlink } from 'lucide-react';
import { memo, type CSSProperties } from 'react';
import type { UnassignedInstitution } from '@/shared/api/types';
import { cn } from '@/shared/utils/cn';
import { formatRelativeUz } from '@/shared/utils/date';
import { typeIcon } from '../institution-meta';

/** Modul onlayn — oxirgi signal 5 daqiqadan yangi (server bilan AYNI oyna). */
const MODULE_ONLINE_WINDOW_MS = 5 * 60_000;

/**
 * QOZONXONASI YO'Q MUASSASA KARTASI.
 *
 * ⚠️ Shkala kartasidan ATAYLAB farq qiladi: chiziq-chiziq chegara, kulrang
 * ikonka, shkalasiz va «Qozonxona biriktirilmagan» belgisi — ko'z uni jonli
 * kartalar bilan adashtirmasin. Harorat yo'q: u qozonxonaga yoziladi,
 * qozonxona qo'shilgach muassasa shkala kartasiga o'tadi.
 */
export const UnassignedCard = memo(function UnassignedCard({
  item,
  revealIndex = 0,
}: {
  item: UnassignedInstitution;
  /** Ketma-ket paydo bo'lish tartibi (chaqiruvchi cheklaydi). */
  revealIndex?: number;
}) {
  const Icon = typeIcon(item.objectTypeCode);
  const moduleOnline =
    item.hasDevice &&
    item.deviceLastSeenAt !== null &&
    Date.now() - new Date(item.deviceLastSeenAt).getTime() <
      MODULE_ONLINE_WINDOW_MS;
  const moduleLine = !item.hasDevice
    ? 'Modul ulanmagan'
    : item.deviceLastSeenAt
      ? `Modul bor · signal ${formatRelativeUz(item.deviceLastSeenAt)}`
      : 'Modul bor · signal kelmagan';

  return (
    <div className="reveal" style={{ '--i': revealIndex } as CSSProperties}>
      <article
        aria-label={`${item.organizationName} — qozonxona biriktirilmagan`}
        className="flex h-full flex-col gap-3 rounded-card border border-dashed border-[var(--border-strong)] bg-[var(--surface)]/70 px-4 pt-4 pb-3"
      >
        <header className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-tile bg-[var(--surface-sunken)] text-faint ring-1 ring-[var(--border-subtle)] ring-inset">
            <Icon className="size-[18px]" strokeWidth={1.9} aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <h3
              className="line-clamp-2 text-ui leading-snug font-semibold text-strong"
              title={item.organizationName}
            >
              {item.organizationName}
            </h3>
            <p className="mt-0.5 truncate text-micro text-muted">
              {item.objectTypeName ?? 'Turi belgilanmagan'}
              <span className="text-faint"> · </span>
              {item.districtShortName}
            </p>
          </div>
        </header>

        <span className="inline-flex w-fit items-center gap-1.5 rounded-md bg-warn-50 px-2 py-1 text-micro font-semibold text-warn-700 ring-1 ring-warn-200 ring-inset dark:bg-warn-500/10 dark:text-warn-300 dark:ring-warn-500/25">
          <Unlink className="size-3.5" strokeWidth={2} aria-hidden />
          Qozonxona biriktirilmagan
        </span>

        <footer className="mt-auto flex items-center gap-1.5 border-t border-dashed border-[var(--border-subtle)] pt-2.5 text-micro text-muted">
          <span
            aria-hidden
            className={cn(
              'size-2 shrink-0 rounded-full',
              moduleOnline ? 'bg-ok-500' : 'bg-idle-400',
            )}
          />
          <span className="truncate">{moduleLine}</span>
        </footer>
      </article>
    </div>
  );
});
