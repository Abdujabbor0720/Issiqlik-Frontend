import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Building2,
  Contact,
  Mail,
  Phone,
  ShieldCheck,
  Star,
  UserCog,
  Wrench,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { errorMessage, get } from '@/shared/api/client';
import { API, qk } from '@/shared/api/endpoints';
import type { Boiler, BoilerAccountability } from '@/shared/api/types';
import { Card, CardHeader, ErrorState, Skeleton } from '@/shared/ui';
import { cn } from '@/shared/utils/cn';
import { formatDateTimeUz, formatRelativeUz } from '@/shared/utils/date';
import { useAuthStore } from '@/store/auth.store';

/**
 * KOTYOLGA KIM JAVOB BERADI — kotyol kartasining yuqori qismida.
 *
 * ⚠️⚠️ To'rt ustun, to'rt xil savol — ARALASHTIRILMAYDI:
 *   1. Tuman mas'uli — panel hisobi: XAVF bildirishnomasi shunga boradi;
 *   2. Obyekt javobgari — direktor / xo'jalik / texnik: qo'ng'iroq shunga;
 *   3. Xizmat ko'rsatuvchi firma (DXSH) — kotyolni boshqaradigan tashkilot;
 *   4. Muassasa va boshqarma — kotyol kimniki, kimga bo'ysunadi.
 * Pastdagi «Mas'ul shaxs» (pasportdagi erkin matn) bilan birlashtirilsa,
 * operator tizim hisobi bilan direktorning raqamini farqlay olmasdi.
 *
 * ⚠️ BO'SHLIQ JIM QOLMAYDI: mas'ul yoki javobgar yo'q bo'lsa, ustun
 * «yo'q» deb aniq aytadi va biriktirish sahifasiga yo'l beradi — bo'sh
 * katak «hammasi joyida» deb o'qilardi.
 */
export function AccountabilityPanel({ boiler }: { boiler: Boiler }) {
  const can = useAuthStore((state) => state.can);

  const query = useQuery({
    queryKey: qk.boilerAccountability(boiler.id),
    queryFn: () =>
      get<BoilerAccountability>(API.boilers.accountability(boiler.id)),
  });

  return (
    <Card className="overflow-hidden">
      <CardHeader
        icon={<ShieldCheck className="size-4" />}
        eyebrow="Mas‘uliyat"
        title="Kim javob beradi"
        subtitle="XAVF bildirishnomasi tuman mas‘uliga va obyekt javobgariga boradi"
      />

      {query.isLoading ? (
        <div className="grid grid-cols-1 gap-3 p-5 md:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((index) => (
            <Skeleton key={index} className="h-28" />
          ))}
        </div>
      ) : query.isError || !query.data ? (
        <ErrorState
          message={errorMessage(query.error)}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <div className="grid grid-cols-1 border-t border-[var(--border-subtle)] md:grid-cols-2 xl:grid-cols-4 [&>*]:border-[var(--border-subtle)] max-md:[&>*+*]:border-t md:max-xl:[&>*:nth-child(2n)]:border-l md:max-xl:[&>*:nth-child(n+3)]:border-t xl:[&>*+*]:border-l">
          <DistrictColumn data={query.data} canAssign={can('users.create')} />
          <ObjectColumn
            data={query.data}
            boiler={boiler}
            canAssign={can('responsibles.manage')}
          />
          <FirmColumn data={query.data} />
          <OrganizationColumn data={query.data} />
        </div>
      )}
    </Card>
  );
}

// ───────────────── Ustunlar ─────────────────

function DistrictColumn({
  data,
  canAssign,
}: {
  data: BoilerAccountability;
  canAssign: boolean;
}) {
  const people = data.districtResponsibles;
  return (
    <Column
      icon={UserCog}
      label="Tuman mas‘uli"
      tone={people.length === 0 ? 'danger' : 'default'}
    >
      {people.length === 0 ? (
        <Gap
          tone="danger"
          text={`${data.district?.name ?? 'Tuman'}: mas‘ul biriktirilmagan — XAVF xabari tumanda hech kimga bormaydi`}
          action={
            canAssign
              ? { to: '/responsibles', label: 'Mas‘ul biriktirish' }
              : null
          }
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {people.map((person) => (
            <li key={person.id} className="min-w-0">
              <Name text={person.fullName} />
              <Secondary>{person.position}</Secondary>
              <Contacts
                phone={person.phone}
                email={person.email}
                masked={data.contactsMasked}
              />
              <p
                className="mt-1.5 truncate font-mono text-[10.5px] text-faint"
                title={
                  person.lastLoginAt
                    ? `Oxirgi kirish: ${formatDateTimeUz(person.lastLoginAt)}`
                    : undefined
                }
              >
                {person.login} ·{' '}
                {person.lastLoginAt
                  ? `kirgan ${formatRelativeUz(person.lastLoginAt)}`
                  : 'hali kirmagan'}
              </p>
            </li>
          ))}
        </ul>
      )}
    </Column>
  );
}

function ObjectColumn({
  data,
  boiler,
  canAssign,
}: {
  data: BoilerAccountability;
  boiler: Boiler;
  canAssign: boolean;
}) {
  const people = data.objectResponsibles;
  const passport = boiler.responsibleName?.trim();

  return (
    <Column
      icon={Contact}
      label="Obyekt javobgari"
      tone={people.length === 0 ? 'warn' : 'default'}
    >
      {people.length === 0 ? (
        <>
          {/* ⚠️ Pasportdagi erkin matn reyestr O'RNINI BOSMAYDI: XAVF
              faqat reyestrdagi javobgarga muhrlanadi. Shuning uchun u
              alohida belgilangan va «biriktirilmagan» ogohlantirishi
              baribir turadi. */}
          {passport ? (
            <div className="mb-2.5 min-w-0">
              <Name text={passport} />
              <Secondary>Kotyol pasportida ko‘rsatilgan</Secondary>
              <Contacts
                phone={boiler.responsiblePhone}
                email={null}
                masked={false}
              />
            </div>
          ) : null}
          <Gap
            tone="warn"
            text="Reyestrda javobgar biriktirilmagan — XAVF kartasida «kimga qo‘ng‘iroq qilish» bo‘sh qoladi"
            action={
              canAssign
                ? { to: '/responsible-persons', label: 'Javobgar biriktirish' }
                : null
            }
          />
        </>
      ) : (
        <ul className="flex flex-col gap-3">
          {people.map((person) => (
            <li key={person.responsibleId} className="min-w-0">
              <Name
                text={person.fullName}
                leading={
                  person.isPrimary ? (
                    <Star
                      className="size-3.5 shrink-0 fill-warn-400 text-warn-400"
                      aria-label="Asosiy javobgar"
                    />
                  ) : null
                }
              />
              <Secondary>
                {person.position}
                {person.employer ? ` · ${person.employer}` : ''}
              </Secondary>
              <p className="mt-0.5 text-micro text-faint">
                {person.responsibilityLabel}
                {person.via === 'organization' ? ' · muassasa bo‘yicha' : ''}
              </p>
              <Contacts
                phone={person.phone}
                email={person.email}
                masked={person.contactsMasked}
              />
            </li>
          ))}
        </ul>
      )}
    </Column>
  );
}

function FirmColumn({ data }: { data: BoilerAccountability }) {
  const firm = data.firm;
  return (
    <Column icon={Wrench} label="Xizmat ko‘rsatuvchi firma">
      {firm ? (
        <div className="min-w-0">
          <Name text={firm.name} />
          <Secondary>
            {firm.directorName
              ? `Rahbar: ${firm.directorName}`
              : 'Rahbari ko‘rsatilmagan'}
          </Secondary>
          {firm.tin ? (
            <p className="mt-0.5 font-mono text-micro text-faint">
              STIR {firm.tin}
            </p>
          ) : null}
          <Contacts phone={firm.phone} email={null} masked={false} />
        </div>
      ) : (
        <Gap tone="muted" text="DXSH firma ko‘rsatilmagan" action={null} />
      )}
    </Column>
  );
}

function OrganizationColumn({ data }: { data: BoilerAccountability }) {
  const { organization, agency } = data;
  return (
    <Column icon={Building2} label="Muassasa va boshqarma">
      {organization ? (
        <div className="min-w-0">
          <Name text={organization.name} />
          <Secondary>
            {[organization.objectType, organization.mahalla]
              .filter(Boolean)
              .join(' · ') || 'Turi ko‘rsatilmagan'}
          </Secondary>
          <Contacts phone={organization.phone} email={null} masked={false} />
          <div className="mt-2.5 border-t border-dashed border-[var(--border-subtle)] pt-2">
            <p className="label-eyebrow">Qarashli boshqarma</p>
            {agency ? (
              <>
                <p className="mt-1 text-meta font-medium text-strong">
                  {agency.name}
                </p>
                <Contacts phone={agency.phone} email={null} masked={false} />
              </>
            ) : (
              <p className="mt-1 text-meta text-muted">
                Biriktirilmagan — XAVF boshqarmaga bormaydi
              </p>
            )}
          </div>
        </div>
      ) : (
        <Gap tone="muted" text="Muassasa ko‘rsatilmagan" action={null} />
      )}
    </Column>
  );
}

// ───────────────── Bo'laklar ─────────────────

type Tone = 'default' | 'danger' | 'warn';

function Column({
  icon: Icon,
  label,
  tone = 'default',
  children,
}: {
  icon: typeof UserCog;
  label: string;
  tone?: Tone;
  children: ReactNode;
}) {
  return (
    <section className="min-w-0 px-5 py-4">
      <h3 className="mb-3 flex items-center gap-2">
        <span
          className={cn(
            'grid size-7 shrink-0 place-items-center rounded-tile ring-1 ring-inset',
            tone === 'danger'
              ? 'bg-danger-50 text-danger-600 ring-danger-200 dark:bg-danger-500/12 dark:text-danger-300 dark:ring-danger-400/30'
              : tone === 'warn'
                ? 'bg-warn-50 text-warn-700 ring-warn-200 dark:bg-warn-500/12 dark:text-warn-300 dark:ring-warn-400/30'
                : 'bg-[var(--surface-sunken)] text-muted ring-[var(--border-subtle)]',
          )}
        >
          <Icon className="size-3.5" strokeWidth={2.1} />
        </span>
        <span className="label-eyebrow">{label}</span>
      </h3>
      {children}
    </section>
  );
}

/**
 * ⚠️ Nom KESILMAYDI, 2 qatorgacha o'raladi: muassasa nomlari uzun
 * («Xonobod sh. hokimligi binosi (Xonobod sh.) №2») va oxiri — raqam —
 * aynan ajratib turadigan qism. To'liq nom `title` da.
 */
function Name({ text, leading }: { text: string; leading?: ReactNode }) {
  return (
    <p className="flex min-w-0 items-start gap-1.5 font-display text-[14.5px] leading-snug font-[700] tracking-[-0.005em] text-strong [font-stretch:104%]">
      {leading ? <span className="mt-[3px] shrink-0">{leading}</span> : null}
      <span className="line-clamp-2 break-words" title={text}>
        {text}
      </span>
    </p>
  );
}

function Secondary({ children }: { children: ReactNode }) {
  return <p className="mt-0.5 text-meta text-muted">{children || '—'}</p>;
}

/**
 * ⚠️ Niqoblangan raqam HAVOLA EMAS: `tel:+99890*****67` bosilsa, telefon
 * noto'g'ri raqamni tera boshlardi.
 */
function Contacts({
  phone,
  email,
  masked,
}: {
  phone: string | null;
  email: string | null;
  masked: boolean;
}) {
  if (!phone && !email) return null;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
      {phone ? (
        masked ? (
          <span className="inline-flex items-center gap-1 font-mono text-[12px] text-muted tabular-nums">
            <Phone className="size-3.5" />
            {phone}
          </span>
        ) : (
          <a
            href={`tel:${phone.replace(/[^\d+]/g, '')}`}
            className="inline-flex items-center gap-1.5 rounded-md bg-brand-50 px-2 py-1 font-mono text-[12px] font-semibold text-brand-700 ring-1 ring-brand-200 transition-colors ring-inset tabular-nums hover:bg-brand-100 dark:bg-brand-400/12 dark:text-brand-200 dark:ring-brand-400/25 dark:hover:bg-brand-400/20"
          >
            <Phone className="size-3.5" />
            {phone}
          </a>
        )
      ) : null}
      {email ? (
        <span className="inline-flex min-w-0 items-center gap-1 text-micro text-faint">
          <Mail className="size-3 shrink-0" />
          <span className="truncate">{email}</span>
        </span>
      ) : null}
    </div>
  );
}

function Gap({
  tone,
  text,
  action,
}: {
  tone: 'danger' | 'warn' | 'muted';
  text: string;
  action: { to: string; label: string } | null;
}) {
  return (
    <div>
      <p
        className={cn(
          'text-meta',
          tone === 'danger'
            ? 'font-medium text-danger-600 dark:text-danger-300'
            : tone === 'warn'
              ? 'text-warn-700 dark:text-warn-300'
              : 'text-faint',
        )}
      >
        {text}
      </p>
      {action ? (
        <Link
          to={action.to}
          className="group mt-2 inline-flex items-center gap-1 text-meta font-semibold text-brand-600 hover:text-brand-700 dark:text-brand-300 dark:hover:text-brand-200"
        >
          {action.label}
          <ArrowRight className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
        </Link>
      ) : null}
    </div>
  );
}
