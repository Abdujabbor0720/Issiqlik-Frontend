import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Send, Unlink } from 'lucide-react';
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { del, errorMessage, get } from '@/shared/api/client';
import { API, qk } from '@/shared/api/endpoints';
import type { TelegramBotStatus, TelegramLink } from '@/shared/api/types';
import { Badge, Button, Field, Input } from '@/shared/ui';
import { cn } from '@/shared/utils/cn';
import { formatRelativeUz } from '@/shared/utils/date';

const METHOD_LABELS: Record<TelegramLink['method'], string> = {
  login: 'login va parol bilan',
  phone: 'telefon raqami bilan',
  username: 'Telegram username bilan',
};

/** Bot holati — formada «botni oching» ko'rsatmasi uchun. */
export function useTelegramBot(enabled = true) {
  return useQuery({
    queryKey: qk.telegramStatus,
    queryFn: () => get<TelegramBotStatus>(API.telegram.status),
    staleTime: 5 * 60 * 1000,
    /*
     * ⚠️ Server endigina ishga tushgan bo'lsa bot hali Telegram'ga ulanmagan
     * (`botUsername: null`). Bu holat 5 daqiqa keshda qolmasin — bot
     * yoqilgan-u nomi yo'q ekan, qisqa oraliqda qayta so'raladi.
     * ⚠️ O'z taymeri: uzun `staleTime` tufayli fon yangilanishi bu
     * so'rovni ma'lumotnoma deb biladi va so'ramaydi.
     */
    refetchInterval: (query) =>
      query.state.data?.enabled && !query.state.data.botUsername
        ? 15_000
        : false,
    enabled,
  });
}

/**
 * `998901234567` → `+998 90 123 45 67`.
 * ⚠️ Niqoblangan («+998 90 *** ** 67») yoki boshqa shakl — o'zgarmaydi.
 */
export function formatTelegramPhone(value: string | null | undefined): string {
  if (!value) return '';
  if (/^998\d{9}$/.test(value)) {
    return `+${value.slice(0, 3)} ${value.slice(3, 5)} ${value.slice(5, 8)} ${value.slice(8, 10)} ${value.slice(10, 12)}`;
  }
  return /^\d{10,15}$/.test(value) ? `+${value}` : value;
}

/** Saqlanadigan qiymat: bo'sh → `null` (tozalash). */
export function telegramPayload(form: {
  telegramPhone: string;
  telegramUsername: string;
}): { telegramPhone: string | null; telegramUsername: string | null } {
  return {
    telegramPhone: form.telegramPhone.trim() || null,
    telegramUsername: form.telegramUsername.trim() || null,
  };
}

/**
 * TELEGRAM BILDIRISHNOMALARI — formadagi bo'lim (IXTIYORIY).
 *
 * ⚠️⚠️ Bot birinchi bo'lib YOZA OLMAYDI (Telegram qoidasi): admin raqam
 * yoki username kiritgach, xodim botni bir marta ochib /start bosishi
 * shart. Shuning uchun bo'limda bot havolasi va aniq ko'rsatma turadi —
 * aks holda admin «kiritdim, nega xabar kelmayapti» deb qolardi.
 *
 * ⚠️ Ulanish holati va «Uzish» faqat SAQLANGAN yozuvda (`subject`).
 */
export function TelegramFields({
  phone,
  username,
  onPhone,
  onUsername,
  link,
  subject,
  canUnlink,
  masked,
  servicePhone,
}: {
  phone: string;
  username: string;
  onPhone: (value: string) => void;
  onUsername: (value: string) => void;
  /** Saqlangan yozuvning ulanish holati (`null` — ulanmagan). */
  link?: TelegramLink | null;
  /** Uzish uchun: kimning ulanishi. Yangi yozuvda — berilmaydi. */
  subject?: { kind: 'user' | 'responsible'; id: string; name: string };
  canUnlink?: boolean;
  /** Kontaktlarni ko'rish huquqi yo'q — maydonlar faqat o'qish uchun. */
  masked?: boolean;
  /**
   * Formadagi xizmat telefoni — bir bosishda Telegram raqamiga qo'yish
   * uchun. ⚠️ AVTOMATIK solishtirilmaydi: server faqat aniq kiritilgan
   * Telegram raqamini taniydi (umumiy idora raqami boshqalarni ulamasin).
   */
  servicePhone?: string;
}) {
  const bot = useTelegramBot();
  const botName = bot.data?.botUsername;
  // Modal ichida uzilgan yozuv (prop — ochilgandagi nusxa, yangilanmaydi).
  const [unlinkedId, setUnlinkedId] = useState<string | null>(null);
  // ⚠️ Yangi holat kelsa (qayta ochildi, qayta ulandi) — yashirish bekor.
  useEffect(() => setUnlinkedId(null), [link]);
  const canCopyService =
    !masked && !phone.trim() && Boolean(servicePhone?.trim());

  return (
    <div className="flex flex-col gap-3 sm:col-span-2">
      <p className="label-eyebrow mt-1 flex items-center gap-2">
        <Send className="size-3.5" aria-hidden />
        Telegram bildirishnomalari
        <span className="font-normal tracking-normal normal-case opacity-80">
          — ixtiyoriy
        </span>
        <span aria-hidden className="h-px flex-1 bg-line" />
      </p>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field
          label="Telegram raqami"
          hint={
            canCopyService ? (
              <button
                type="button"
                onClick={() => onPhone(servicePhone?.trim() ?? '')}
                className="font-medium text-brand-600 underline-offset-2 hover:underline dark:text-brand-300"
              >
                Xizmat telefonini qo‘yish ({servicePhone?.trim()})
              </button>
            ) : (
              'Xodim Telegram’da ro‘yxatdan o‘tgan raqam'
            )
          }
        >
          {(id) => (
            <Input
              id={id}
              value={phone}
              onChange={(event) => onPhone(event.target.value)}
              placeholder="+998 90 123 45 67"
              inputMode="tel"
              autoComplete="off"
              disabled={masked}
            />
          )}
        </Field>
        <Field label="Telegram username" hint="Masalan: @ali_valiyev">
          {(id) => (
            <Input
              id={id}
              value={username}
              onChange={(event) => onUsername(event.target.value)}
              placeholder="@username"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              disabled={masked}
            />
          )}
        </Field>
      </div>

      {link && unlinkedId !== subject?.id ? (
        <TelegramLinkCard
          link={link}
          subject={subject}
          canUnlink={canUnlink}
          onUnlinked={() => {
            /*
             * ⚠️ Server raqam/username'ni ham tozaladi — formadagi eski
             * qiymat ham tozalanadi. Aks holda «Saqlash» ularni qayta
             * yozib, odam keyingi /start da yana ulanib qolardi.
             */
            setUnlinkedId(subject?.id ?? null);
            onPhone('');
            onUsername('');
          }}
        />
      ) : (
        <BotHint botName={botName} enabled={bot.data?.enabled} />
      )}
    </div>
  );
}

function BotHint({
  botName,
  enabled,
}: {
  botName: string | null | undefined;
  enabled: boolean | undefined;
}) {
  if (enabled === false) {
    return (
      <p className="rounded-lg bg-[var(--surface-muted)] px-3 py-2 text-micro text-muted ring-1 ring-[var(--border-subtle)] ring-inset">
        Telegram bot hozircha o‘chiq (serverda TELEGRAM_BOT_TOKEN sozlanmagan).
        Ma’lumot saqlanadi — bot yoqilgach ishlaydi.
      </p>
    );
  }
  return (
    <div className="rounded-lg bg-brand-50/60 px-3 py-2.5 text-micro text-ink ring-1 ring-brand-200/70 ring-inset dark:bg-brand-500/10 dark:ring-brand-400/25">
      <p className="font-semibold text-strong">Qanday ulanadi</p>
      <ol className="mt-1 list-decimal space-y-0.5 pl-4 text-muted">
        <li>
          Xodim Telegram’da{' '}
          {botName ? (
            <a
              href={`https://t.me/${botName}`}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-brand-600 underline-offset-2 hover:underline dark:text-brand-300"
            >
              @{botName}
            </a>
          ) : (
            'botni'
          )}{' '}
          ochib <b>/start</b> bosadi (bot birinchi bo‘lib yoza olmaydi).
        </li>
        <li>
          Yuqorida kiritilgan username mos bo‘lsa — darhol ulanadi; aks holda
          «Telefon raqamni yuborish» tugmasini bosadi (raqam shu yerdagi
          Telegram raqami bilan bir xil bo‘lishi kerak).
        </li>
        <li>
          Panel hisobi bo‘lsa, botda <b>/login</b> orqali login va parol bilan
          ham ulanishi mumkin.
        </li>
      </ol>
    </div>
  );
}

function TelegramLinkCard({
  link,
  subject,
  canUnlink,
  onUnlinked,
}: {
  link: TelegramLink;
  subject?: { kind: 'user' | 'responsible'; id: string; name: string };
  canUnlink?: boolean;
  onUnlinked: () => void;
}) {
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);

  const unlink = useMutation({
    mutationFn: () =>
      del(
        subject?.kind === 'user'
          ? API.users.telegram(subject.id)
          : API.responsiblePersons.telegram(subject?.id ?? ''),
      ),
    onSuccess: () => {
      toast.success('Telegram uzildi');
      setConfirming(false);
      onUnlinked();
      void queryClient.invalidateQueries({ queryKey: ['users'] });
      void queryClient.invalidateQueries({ queryKey: ['responsibles'] });
      void queryClient.invalidateQueries({ queryKey: ['responsiblePersons'] });
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const who = link.username
    ? `@${link.username}`
    : (link.firstName ?? 'Telegram akkaunti');

  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-3 rounded-lg px-3 py-2.5 ring-1 ring-inset',
        link.blocked
          ? 'bg-warn-50 ring-warn-200 dark:bg-warn-500/10 dark:ring-warn-400/30'
          : 'bg-ok-50 ring-ok-200 dark:bg-ok-500/10 dark:ring-ok-400/25',
      )}
    >
      <span
        className={cn(
          'grid size-8 shrink-0 place-items-center rounded-md text-white',
          link.blocked ? 'bg-warn-500' : 'bg-ok-500',
        )}
      >
        <Send className="size-4" aria-hidden />
      </span>
      <div className="min-w-[160px] flex-1 text-micro">
        <p className="text-meta font-semibold text-strong">
          {link.blocked ? 'Ulangan, lekin botni bloklagan' : 'Ulangan'} — {who}
        </p>
        <p className="text-muted">
          {METHOD_LABELS[link.method]}, {formatRelativeUz(link.linkedAt)}
          {link.blocked
            ? ' · xabar bormayapti: xodim botni qayta ochib /start bosishi kerak'
            : ''}
        </p>
      </div>
      {canUnlink && subject ? (
        confirming ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-micro text-muted">
              Raqam va username ham tozalanadi
            </span>
            <Button
              size="sm"
              variant="danger"
              loading={unlink.isPending}
              onClick={() => unlink.mutate()}
            >
              Ha, uzish
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setConfirming(false)}
            >
              Yo‘q
            </Button>
          </div>
        ) : (
          <Button
            size="sm"
            variant="ghost"
            icon={<Unlink className="size-3.5" />}
            onClick={() => setConfirming(true)}
            title={`${subject.name} — Telegram bildirishnomalarini uzish`}
          >
            Uzish
          </Button>
        )
      ) : null}
    </div>
  );
}

/**
 * RO'YXATDAGI BELGI.
 * ⚠️ Rang yolg'iz ishlatilmaydi — har doim matn bilan (`Badge` qoidasi).
 */
export function TelegramBadge({
  link,
  showMissing = false,
}: {
  link: TelegramLink | null | undefined;
  /** Ulanmaganini ham ko'rsatish (mas'ullar sahifasi — kim ulanmagani muhim). */
  showMissing?: boolean;
}) {
  if (!link) {
    return showMissing ? (
      <Badge className="bg-[var(--surface-muted)] text-muted ring-1 ring-[var(--border-subtle)] ring-inset">
        <Send className="size-3 opacity-60" aria-hidden />
        Telegram ulanmagan
      </Badge>
    ) : null;
  }
  return link.blocked ? (
    <Badge
      className="bg-warn-50 text-warn-700 ring-1 ring-warn-200 ring-inset dark:bg-warn-500/12 dark:text-warn-300 dark:ring-warn-400/30"
      dot="bg-warn-500"
    >
      Telegram: bloklagan
    </Badge>
  ) : (
    <Badge
      className="bg-ok-50 text-ok-700 ring-1 ring-ok-200 ring-inset dark:bg-ok-500/12 dark:text-ok-300 dark:ring-ok-400/25"
      dot="bg-ok-500"
    >
      Telegram{link.username ? ` @${link.username}` : ''}
    </Badge>
  );
}
