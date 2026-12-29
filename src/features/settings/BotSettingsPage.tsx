import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
} from '@tanstack/react-query';
import {
  ArrowLeft,
  Bot,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Save,
  ShieldAlert,
  Trash2,
  UserPlus,
  Users,
  WandSparkles,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { del, errorMessage, get, post, put } from '@/shared/api/client';
import { API, qk } from '@/shared/api/endpoints';
import type { RegistryBotOverview, RegistryBotUser } from '@/shared/api/types';
import { useLiveRefreshHold } from '@/shared/hooks/useLiveRefresh';
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  ConfirmModal,
  EmptyState,
  ErrorState,
  Field,
  IconButton,
  Input,
  PageHeader,
  Skeleton,
} from '@/shared/ui';
import { formatDateTimeUz } from '@/shared/utils/date';
import { useAuthStore } from '@/store/auth.store';

const CODE_MIN = 6;

const STATUS: Record<
  RegistryBotOverview['status']['state'],
  { label: string; chip: string }
> = {
  running: {
    label: 'Ishlayapti',
    chip: 'bg-ok-50 text-ok-700 ring-1 ring-ok-200 dark:bg-ok-500/12 dark:text-ok-300',
  },
  connecting: {
    label: 'Ulanmoqda',
    chip: 'bg-warn-50 text-warn-700 ring-1 ring-warn-200 dark:bg-warn-400/10 dark:text-warn-300',
  },
  error: {
    label: 'Xato',
    chip: 'bg-danger-50 text-danger-700 ring-1 ring-danger-200 dark:bg-danger-500/12 dark:text-danger-300',
  },
  off: {
    label: 'O‘chiq',
    chip: 'bg-idle-100 text-idle-600 ring-1 ring-idle-200 dark:bg-white/[0.06] dark:text-idle-300',
  },
};

/**
 * BOT SOZLAMALARI — sozlar botining kirish kodi va ruxsat etilganlar.
 *
 * ⚠️⚠️ FAQAT BOSH ADMINISTRATOR (`registry_bot.manage`): server ham boshqa
 * rollarga 403 beradi, bu yerdagi tekshiruv — faqat tushunarli xabar uchun.
 * ⚠️ Kod sukutda YASHIRIN: ekran yelka osha ko'rinib qolishi mumkin.
 * ⚠️ O'zgarish darhol kuchga kiradi, serverni qayta ishga tushirish shart emas.
 */
export function BotSettingsPage() {
  const allowed = useAuthStore((state) => state.can)('registry_bot.manage');
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: qk.registryBot,
    queryFn: () => get<RegistryBotOverview>(API.registryBot.root),
    enabled: allowed,
  });

  /** Har amal yangi holatni to'liq qaytaradi — qayta so'rash shart emas. */
  const onSaved = (data: RegistryBotOverview, message: string): void => {
    queryClient.setQueryData(qk.registryBot, data);
    toast.success(message);
  };

  const codeMutation = useMutation({
    mutationFn: (code: string) =>
      put<RegistryBotOverview>(API.registryBot.accessCode, { code }),
    onSuccess: (data) => onSaved(data, 'Kirish kodi saqlandi'),
    onError: (error) => toast.error(errorMessage(error)),
  });
  const addMutation = useMutation({
    mutationFn: (body: { userId: string; label?: string }) =>
      post<RegistryBotOverview>(API.registryBot.users, body),
    onSuccess: (data) => onSaved(data, 'Ruxsat berildi'),
    onError: (error) => toast.error(errorMessage(error)),
  });

  if (!allowed) {
    return (
      <Card>
        <EmptyState
          icon={ShieldAlert}
          title="Bu bo‘lim faqat bosh administrator uchun"
          description="Botning kirish kodi va ruxsatlarini faqat bosh administrator boshqaradi."
        />
      </Card>
    );
  }

  const data = query.data;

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
        eyebrow="Telegram"
        title="Bot sozlamalari"
        subtitle="Qurilma pasportini tahrirlaydigan botga kim kira olishi — o‘zgarish darhol kuchga kiradi"
      />

      {query.isError && !data ? (
        <Card>
          <ErrorState
            message={errorMessage(query.error)}
            onRetry={() => void query.refetch()}
          />
        </Card>
      ) : !data ? (
        <Skeleton className="h-96 rounded-card" />
      ) : (
        <>
          <StatusCard status={data.status} />
          <CodeCard data={data} mutation={codeMutation} />
          <UsersCard data={data} addMutation={addMutation} onSaved={onSaved} />
        </>
      )}
    </div>
  );
}

function StatusCard({ status }: { status: RegistryBotOverview['status'] }) {
  const meta = STATUS[status.state];
  return (
    <Card>
      <CardBody className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-3.5">
        <Bot className="size-4.5 text-muted" aria-hidden />
        {status.username ? (
          <a
            href={`https://t.me/${status.username}`}
            target="_blank"
            rel="noreferrer"
            className="font-mono text-ui font-semibold text-strong hover:underline"
          >
            @{status.username}
          </a>
        ) : (
          <span className="text-ui font-semibold text-strong">Sozlar bot</span>
        )}
        <Badge className={meta.chip}>{meta.label}</Badge>
        <span className="text-meta text-muted">
          {status.state === 'off'
            ? 'Server sozlamasida bot tokeni (SOZLAR_BOT_TOKEN) hali yozilmagan.'
            : status.message}
        </span>
      </CardBody>
    </Card>
  );
}

function CodeCard({
  data,
  mutation,
}: {
  data: RegistryBotOverview;
  mutation: UseMutationResult<RegistryBotOverview, Error, string>;
}) {
  const [visible, setVisible] = useState(false);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  useLiveRefreshHold(draft !== '');

  const save = (): void =>
    mutation.mutate(draft.trim(), {
      onSuccess: () => setDraft(''),
      onSettled: () => setConfirming(false),
    });

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    const code = draft.trim();
    const problem = codeProblem(code);
    setError(problem);
    if (problem) return;
    // ⚠️ Kod almashsa hamma botdan chiqadi — birinchi marta esa hech kim yo'q.
    if (data.code && data.code !== code) setConfirming(true);
    else save();
  };

  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(data.code ?? '');
      toast.success('Kod nusxalandi');
    } catch {
      toast.error('Nusxalab bo‘lmadi — kodni qo‘lda belgilang');
    }
  };

  return (
    <Card>
      <CardHeader
        icon={<KeyRound className="size-4" />}
        title="Kirish kodi"
        subtitle="Uni faqat bosh administrator ko‘radi. Bot kodni hech kimga ko‘rsatmaydi."
      />
      <CardBody className="grid gap-5 lg:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <p className="text-meta font-medium text-ink">Amaldagi kod</p>
          {data.code ? (
            <>
              <div className="flex min-h-9.5 items-center gap-1 rounded-lg bg-[var(--surface-sunken)] py-1 pr-1.5 pl-3 ring-1 ring-[var(--border-subtle)] ring-inset">
                <code className="min-w-0 flex-1 overflow-x-auto font-mono text-ui font-semibold whitespace-nowrap text-strong">
                  {visible ? data.code : '••••••••••'}
                </code>
                <IconButton
                  label={visible ? 'Yashirish' : 'Ko‘rsatish'}
                  onClick={() => setVisible((value) => !value)}
                >
                  {visible ? (
                    <EyeOff className="size-3.5" />
                  ) : (
                    <Eye className="size-3.5" />
                  )}
                </IconButton>
                <IconButton label="Nusxalash" onClick={() => void copy()}>
                  <Copy className="size-3.5" />
                </IconButton>
              </div>
              <p className="text-micro text-muted">
                {data.codeUpdatedBy ?? '—'},{' '}
                {formatDateTimeUz(data.codeUpdatedAt)}
              </p>
            </>
          ) : (
            <p className="rounded-lg bg-warn-50 px-3 py-2.5 text-meta text-warn-700 ring-1 ring-warn-200 ring-inset dark:bg-warn-400/10 dark:text-warn-300 dark:ring-warn-400/25">
              Kod hali o‘rnatilmagan — botga hech kim kira olmaydi.
            </p>
          )}
        </div>

        <form onSubmit={submit} className="flex flex-col gap-1.5">
          <Field
            label={data.code ? 'Yangi kod' : 'Kod o‘rnatish'}
            hint="Kamida 6 belgi, bo‘shliqsiz, panel parolidan boshqa"
            error={error}
          >
            {(id) => (
              <div className="flex gap-2">
                <Input
                  id={id}
                  value={draft}
                  invalid={Boolean(error)}
                  onChange={(event) => {
                    setDraft(event.target.value);
                    setError(null);
                  }}
                  maxLength={64}
                  autoComplete="off"
                  spellCheck={false}
                  className="min-w-0 font-mono"
                />
                <Button
                  type="button"
                  variant="secondary"
                  icon={<WandSparkles className="size-4" />}
                  onClick={() => {
                    setDraft(randomCode());
                    setError(null);
                  }}
                >
                  Tasodifiy
                </Button>
              </div>
            )}
          </Field>
          <Button
            type="submit"
            variant="primary"
            className="w-fit"
            icon={<Save className="size-4" />}
            disabled={draft.trim() === ''}
            loading={mutation.isPending}
          >
            Kodni saqlash
          </Button>
        </form>
      </CardBody>

      <ConfirmModal
        open={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={save}
        loading={mutation.isPending}
        tone="primary"
        title="Kirish kodini almashtirish"
        confirmLabel="Almashtirish"
        message="Hozir botga kirganlarning hammasi chiqariladi va yangi kod bilan qayta kiradi. Eski kod ishlamay qoladi."
      />
    </Card>
  );
}

function UsersCard({
  data,
  addMutation,
  onSaved,
}: {
  data: RegistryBotOverview;
  addMutation: UseMutationResult<
    RegistryBotOverview,
    Error,
    { userId: string; label?: string }
  >;
  onSaved: (data: RegistryBotOverview, message: string) => void;
}) {
  const [userId, setUserId] = useState('');
  const [label, setLabel] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<RegistryBotUser | null>(null);

  const removeMutation = useMutation({
    mutationFn: (id: string) =>
      del<RegistryBotOverview>(API.registryBot.user(id)),
    onSuccess: (next) => {
      onSaved(next, 'Ruxsat olib tashlandi');
      setRemoving(null);
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    const id = userId.trim();
    if (!/^[1-9]\d{0,17}$/.test(id)) {
      setError('ID faqat raqamlardan iborat (@username emas)');
      return;
    }
    addMutation.mutate(
      { userId: id, label: label.trim() || undefined },
      {
        onSuccess: () => {
          setUserId('');
          setLabel('');
        },
      },
    );
  };

  return (
    <Card>
      <CardHeader
        icon={<Users className="size-4" />}
        title="Ruxsat etilganlar"
        subtitle="Kodni bilgan odam ham shu ro‘yxatda bo‘lmasa kira olmaydi"
      />
      <CardBody className="flex flex-col gap-5">
        {data.requests.length > 0 ? (
          <section className="rounded-tile bg-warn-50 px-3.5 py-3 ring-1 ring-warn-200 ring-inset dark:bg-warn-400/10 dark:ring-warn-400/25">
            <h3 className="text-meta font-semibold text-strong">
              Ruxsat so‘raganlar
            </h3>
            <ul>
              {data.requests.map((row) => (
                <li
                  key={row.userId}
                  className="flex flex-wrap items-center justify-between gap-2 pt-2.5"
                >
                  <Person
                    name={row.telegramName}
                    username={row.username}
                    userId={row.userId}
                    note={`To‘g‘ri kod kiritdi: ${formatDateTimeUz(row.requestedAt)}`}
                  />
                  <Button
                    size="sm"
                    variant="primary"
                    icon={<Check className="size-3.5" />}
                    loading={
                      addMutation.isPending &&
                      addMutation.variables.userId === row.userId
                    }
                    onClick={() => addMutation.mutate({ userId: row.userId })}
                  >
                    Ruxsat berish
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {data.users.length > 0 ? (
          <ul>
            {data.users.map((row) => (
              <li
                key={row.userId}
                className="flex items-center justify-between gap-3 border-b border-[var(--border-cell)] py-2.5 first:pt-0 last:border-0"
              >
                <Person
                  name={row.label ?? row.telegramName}
                  username={row.username}
                  userId={row.userId}
                  note={`Qo‘shdi: ${row.addedBy ?? '—'}, ${formatDateTimeUz(row.createdAt)}`}
                />
                <span className="flex shrink-0 items-center gap-2">
                  {row.active ? (
                    <Badge className={STATUS.running.chip}>Botda</Badge>
                  ) : null}
                  <IconButton
                    label="Ruxsatni olib tashlash"
                    danger
                    onClick={() => setRemoving(row)}
                  >
                    <Trash2 className="size-3.5" />
                  </IconButton>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-meta text-muted">
            Hozircha hech kim yo‘q. Odam botga /start yozib, kodni kiritsa, shu
            yerda «Ruxsat so‘raganlar» da ko‘rinadi.
          </p>
        )}

        <form
          onSubmit={submit}
          className="grid items-start gap-3 sm:grid-cols-[1fr_1fr_auto]"
        >
          <Field label="Telegram ID" error={error}>
            {(id) => (
              <Input
                id={id}
                value={userId}
                invalid={Boolean(error)}
                inputMode="numeric"
                autoComplete="off"
                placeholder="123456789"
                className="font-mono"
                onChange={(event) => {
                  setUserId(event.target.value);
                  setError(null);
                }}
              />
            )}
          </Field>
          <Field label="Ismi (ixtiyoriy)">
            {(id) => (
              <Input
                id={id}
                value={label}
                maxLength={128}
                autoComplete="off"
                onChange={(event) => setLabel(event.target.value)}
              />
            )}
          </Field>
          <Button
            type="submit"
            variant="secondary"
            className="w-fit sm:mt-6"
            icon={<UserPlus className="size-4" />}
            disabled={userId.trim() === '' || addMutation.isPending}
          >
            Qo‘shish
          </Button>
        </form>
      </CardBody>

      <ConfirmModal
        open={removing !== null}
        onClose={() => setRemoving(null)}
        onConfirm={() => removing && removeMutation.mutate(removing.userId)}
        loading={removeMutation.isPending}
        title="Ruxsatni olib tashlash"
        confirmLabel="Olib tashlash"
        message={
          <>
            <strong>
              {removing?.label ?? removing?.telegramName ?? removing?.userId}
            </strong>{' '}
            botdan darhol chiqariladi va qayta kira olmaydi. U kiritgan
            ma’lumotlar o‘zgarmaydi.
          </>
        }
      />
    </Card>
  );
}

/** ⚠️ Ism Telegram'dan keladi (istalgan matn) — faqat oddiy matn sifatida. */
function Person({
  name,
  username,
  userId,
  note,
}: {
  name: string | null;
  username: string | null;
  userId: string;
  note: string;
}) {
  return (
    <div className="min-w-0">
      <p className="text-ui font-medium break-words text-strong">
        {name ?? 'Ismi noma’lum'}
        {username ? (
          <span className="ml-1.5 font-normal text-muted">@{username}</span>
        ) : null}
      </p>
      <p className="text-micro break-words text-muted">
        <span className="font-mono">ID {userId}</span> · {note}
      </p>
    </div>
  );
}

/** ⚠️ Serverda ham tekshiriladi — bu yerda faqat tezroq xabar. */
function codeProblem(code: string): string | null {
  if (code.length < CODE_MIN) return `Kod kamida ${CODE_MIN} belgi bo‘lsin`;
  if (/\s/.test(code)) return 'Kodda bo‘shliq bo‘lmasin';
  if (code.startsWith('/')) return 'Kod «/» bilan boshlanmasin';
  return null;
}

/** O'xshash belgilarsiz (0/o, 1/l/i) — og'zaki aytish va terish oson. */
function randomCode(): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  // ⚠️ 248 = 31 × 8: undan katta baytlar tashlanadi, taqsimot teng qoladi.
  let code = '';
  while (code.length < 10) {
    const [byte = 255] = crypto.getRandomValues(new Uint8Array(1));
    if (byte < 248) code += alphabet[byte % alphabet.length];
  }
  return code;
}
