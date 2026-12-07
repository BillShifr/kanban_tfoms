import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, FormEvent, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { createRoot } from 'react-dom/client';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCorners,
  pointerWithin,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import type { CollisionDetection, DragEndEvent } from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  ActionIcon,
  Avatar,
  Badge,
  Button,
  Checkbox,
  ColorInput,
  Combobox,
  Drawer as MantineDrawer,
  FileInput,
  Group,
  Modal,
  MantineProvider,
  Menu,
  MultiSelect,
  NumberInput,
  PasswordInput,
  Popover,
  Radio,
  Select,
  Stack,
  Skeleton,
  Tabs,
  Text,
  TextInput,
  Textarea,
  Tooltip,
  createTheme,
  useCombobox,
  useMantineColorScheme,
} from '@mantine/core';
import { DateInput, DatesProvider } from '@mantine/dates';
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  Archive,
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  Clock3,
  Columns3,
  Copy,
  Dices,
  Download,
  Eye,
  FileUp,
  Filter,
  GripVertical,
  History as HistoryIcon,
  KeyRound,
  Lock,
  Menu as MenuIcon,
  MessageCircle,
  LogOut,
  Moon,
  MoreHorizontal,
  Paperclip,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Settings as SettingsIcon,
  Sun,
  SunMoon,
  Timer,
  TimerReset,
  Trash2,
  UserRound,
  UsersRound,
  X,
} from 'lucide-react';
import '@mantine/core/styles.css';
import '@mantine/dates/styles.css';
import 'dayjs/locale/ru';
import './styles.css';
import { TeamProgress } from './TeamProgress';
import { RewardAvatar } from './RewardAvatar';
import { AwarenessCenter } from './awareness/AwarenessCenter';
import { NotificationCenter } from './notifications/NotificationCenter';
import {
  parseNotificationAction,
  type ParsedNotificationAction,
} from './notifications/action-url';
type AccountRole = 'superadmin' | 'admin' | 'manager' | 'user';
type User = {
  id: string;
  email: string;
  role: AccountRole;
  firstName?: string | null;
  lastName?: string | null;
};
type AdminUser = User & {
  createdAt: string;
  archivedAt?: string | null;
  departmentIds?: string[];
  boardIds?: string[];
  departmentCount?: number;
  boardCount?: number;
};
type ResponsibilityGroup = {
  id: string;
  name: string;
  departmentId: string;
  departmentName: string;
  responsible: User;
  members: AdminUser[];
};
type Board = {
  id: string;
  name: string;
  departmentId?: string | null;
  archivedAt?: string | null;
  newTaskCount?: number;
  ownerId?: string;
};
type Department = { id: string; name: string; canManage?: boolean };
type Person = {
  id: string;
  email: string;
  firstName?: string | null;
  lastName?: string | null;
  name?: string;
  role?: 'admin' | 'member';
  accountRole?: AccountRole;
  accessSource?: 'board' | 'department' | 'both' | 'global';
  archivedAt?: string | null;
};
type Tag = { id: string; name: string; color?: string };
type Attachment = {
  id: string;
  fileName: string;
  mimeType?: string;
  sizeBytes?: number;
};
function isImageAttachment(attachment: Attachment) {
  return attachment.mimeType?.startsWith('image/') ?? false;
}
type Task = {
  id: string;
  unreadComments?: number;
  columnId: string;
  title: string;
  description: string;
  authorId?: string;
  author?: Person;
  assigneeId?: string | null;
  assigneeName?: string | null;
  topicId?: string | null;
  labelIds?: string[];
  labels?: Tag[];
  dueAt?: string | null;
  estimatedMinutes?: number | null;
  archivedAt?: string | null;
  activeTimer?: { id: string; startedAt: string } | null;
  timeSeconds?: number;
  attachments?: Attachment[];
  acknowledgements?: TaskAcknowledgementSummary;
};
type TaskAcknowledgement = {
  userId: string;
  email: string;
  firstName?: string | null;
  lastName?: string | null;
  acknowledgedAt: string;
  hasAvatar: boolean;
};
type TaskAcknowledgementSummary = {
  count: number;
  acknowledgedByMe: boolean;
  preview: TaskAcknowledgement[];
};
type Column = {
  id: string;
  name: string;
  position: string;
  isCompletion: boolean;
  isBacklog?: boolean;
  tasks: Task[];
};
type ArchivedColumn = { id: string; name: string; archivedAt: string };
type Payload = {
  board: Board;
  columns: Column[];
  members?: Person[];
  topics?: Tag[];
  labels?: Tag[];
};
type Fail = { code?: string; message?: string };
type TaskEvent = {
  id: string;
  type: 'created' | 'column_changed' | 'assignee_changed';
  createdAt: string;
  actor: Person | null;
  fromColumn: Tag | null;
  toColumn: Tag | null;
  fromAssignee:
    | Pick<Person, 'id' | 'email' | 'firstName' | 'lastName' | 'name'>
    | { name: string }
    | null;
  toAssignee:
    | Pick<Person, 'id' | 'email' | 'firstName' | 'lastName' | 'name'>
    | { name: string }
    | null;
};
type TaskComment = {
  id: string;
  body: string;
  createdAt: string;
  author: Person;
};
const taskCollisionDetection: CollisionDetection = (args) => {
  const droppableContainers = args.droppableContainers.filter(
      (container) => container.id !== args.active.id,
    ),
    pointerCollisions = pointerWithin({ ...args, droppableContainers });

  if (pointerCollisions.length > 0) {
    const taskCollision = pointerCollisions.find(
        ({ id }) =>
          droppableContainers.find((container) => container.id === id)?.data
            .current?.type === 'task',
      ),
      columnCollision = pointerCollisions.find(
        ({ id }) =>
          droppableContainers.find((container) => container.id === id)?.data
            .current?.type === 'column',
      );
    return [taskCollision ?? columnCollision ?? pointerCollisions[0]];
  }

  return closestCorners({ ...args, droppableContainers });
};
const theme = createTheme({
  primaryColor: 'blue',
  defaultRadius: 'md',
  fontFamily:
    'ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI Variable", "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
  components: {
    Button: { defaultProps: { size: 'sm' } },
    TextInput: { defaultProps: { size: 'sm' } },
    PasswordInput: { defaultProps: { size: 'sm' } },
    Textarea: { defaultProps: { size: 'sm' } },
    Select: {
      defaultProps: {
        size: 'sm',
        checkIconPosition: 'right',
        openOnFocus: false,
      },
    },
    MultiSelect: { defaultProps: { size: 'sm', checkIconPosition: 'right' } },
    NumberInput: { defaultProps: { size: 'sm', hideControls: true } },
  },
});
const ru: Record<string, string> = {
  INVALID_CREDENTIALS: 'Неверный email или пароль',
  UNAUTHENTICATED: 'Войдите в систему',
  VALIDATION_ERROR: 'Проверьте введённые данные',
  FORBIDDEN: 'Недостаточно прав',
  ACTIVE_TIMER_EXISTS: 'Сначала остановите текущий таймер',
  TIMER_ALREADY_RUNNING: 'Сначала остановите текущий таймер',
  TASK_NOT_FOUND: 'Задача не найдена',
  COLUMN_HAS_TASKS: 'Сначала переместите из колонки все задачи',
  COMPLETION_COLUMN:
    'Сначала назначьте другую колонку этапом завершения задачи',
  BACKLOG_COLUMN: 'Беклог — обязательная колонка, её нельзя убрать с доски',
  COLUMN_ORDER_STALE: 'Состав колонок изменился. Обновите порядок ещё раз',
  LAST_COLUMN: 'На доске должна остаться хотя бы одна колонка',
  DEPARTMENT_NAME_TAKEN: 'Отдел с таким названием уже существует',
  DEPARTMENT_NOT_FOUND: 'Отдел не найден',
  EMAIL_TAKEN: 'Пользователь с таким email уже существует',
  ALREADY_MEMBER: 'Пользователь уже добавлен на эту доску',
  USER_NOT_FOUND: 'Пользователь не найден',
  ASSIGNMENT_TARGET_NOT_FOUND: 'Выбранный отдел или доска не найдены',
  LAST_SUPERADMIN: 'В системе должен остаться хотя бы один суперадминистратор',
  SELF_ROLE_CHANGE: 'Нельзя изменить собственную роль',
  SELF_DELETE: 'Нельзя отключить свою учётную запись',
  SELF_ARCHIVE: 'Нельзя отключить свою учётную запись',
  DEPARTMENT_HAS_BOARDS:
    'Сначала перенесите или удалите все доски отдела, включая архивные',
  DEPARTMENT_HAS_RESPONSIBILITY_GROUPS:
    'Сначала удалите группы ответственности этого отдела',
  BOARD_NOT_ARCHIVED: 'Сначала архивируйте доску',
  BOARD_NOT_EMPTY:
    'Доску с задачами нельзя удалить навсегда — оставьте её в архиве',
  MANAGER_ROLE_REQUIRES_GROUP:
    'Роль ответственного назначается при создании группы',
  RESPONSIBLE_HAS_GROUPS:
    'Сначала назначьте другого ответственного или удалите его группы',
  RESPONSIBILITY_MEMBER_ROLE_CONFLICT:
    'Сотрудника группы нельзя сделать суперадминистратором',
  RESPONSIBILITY_MEMBER_INVALID:
    'Выберите активных сотрудников без роли суперадминистратора',
  RESPONSIBILITY_NAME_TAKEN: 'В этом отделе уже есть группа с таким названием',
  OUTSIDE_RESPONSIBILITY_SCOPE:
    'Можно назначать доступ только в пределах ответственной группы',
};
const roleLabel: Record<AccountRole, string> = {
  user: 'Пользователь',
  admin: 'Администратор',
  manager: 'Ответственный',
  superadmin: 'Суперадминистратор',
};
const assignableRoleOptions = (['user', 'admin', 'superadmin'] as const).map(
  (value) => ({ value, label: roleLabel[value] }),
);
const displayedRoleOptions = [
  ...assignableRoleOptions,
  { value: 'manager', label: roleLabel.manager, disabled: true },
];
const isGlobalAdmin = (role: AccountRole) =>
  role === 'superadmin' || role === 'admin';
const accessSourceLabel: Record<NonNullable<Person['accessSource']>, string> = {
  board: 'Доступ выдан к доске',
  department: 'Доступ через отдел',
  both: 'Доступ к доске и через отдел',
  global: 'Глобальный доступ',
};
async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const form = init.body instanceof FormData,
    hasBody = init.body !== undefined,
    r = await fetch('/api' + path, {
      credentials: 'include',
      ...init,
      headers: {
        ...(form || !hasBody ? {} : { 'content-type': 'application/json' }),
        ...(init.headers ?? {}),
      },
    }),
    body = await r.text();
  if (!r.ok) {
    let x: Fail = {};
    if (body) {
      try {
        x = JSON.parse(body) as Fail;
      } catch {
        x.message = r.statusText;
      }
    } else {
      x.message = r.statusText;
    }
    throw x;
  }
  if (!body) return undefined as T;
  try {
    return JSON.parse(body) as T;
  } catch {
    throw new Error('Сервер вернул некорректный ответ');
  }
}
function err(e: unknown) {
  return typeof e === 'object' && e !== null
    ? (ru[String((e as Fail).code)] ??
        (e as Fail).message ??
        'Не удалось выполнить действие')
    : 'Не удалось выполнить действие';
}
const passwordCharacterSets = {
  upper: 'ABCDEFGHJKLMNPQRSTUVWXYZ',
  lower: 'abcdefghijkmnopqrstuvwxyz',
  digits: '23456789',
  symbols: '!@#$%&*-_=+',
};
function randomCharacter(characters: string) {
  const limit = Math.floor(256 / characters.length) * characters.length;
  let value = 256;
  while (value >= limit) {
    const random = new Uint8Array(1);
    window.crypto.getRandomValues(random);
    value = random[0];
  }
  return characters[value % characters.length];
}
function generatePassword(length = 18) {
  const sets = Object.values(passwordCharacterSets),
    all = sets.join(''),
    characters = sets.map(randomCharacter);
  while (characters.length < length) characters.push(randomCharacter(all));
  for (let index = characters.length - 1; index > 0; index -= 1) {
    const swapWith = Number(
      window.crypto.getRandomValues(new Uint32Array(1))[0] % (index + 1),
    );
    [characters[index], characters[swapWith]] = [
      characters[swapWith],
      characters[index],
    ];
  }
  return characters.join('');
}
async function copyText(value: string) {
  if (window.isSecureContext && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(value);
      return;
    } catch {
      // The fallback below also works on an internal HTTP deployment.
    }
  }
  const temporary = document.createElement('textarea');
  temporary.value = value;
  temporary.setAttribute('readonly', '');
  temporary.style.position = 'fixed';
  temporary.style.opacity = '0';
  document.body.append(temporary);
  temporary.select();
  const copied = document.execCommand('copy');
  temporary.remove();
  if (!copied) throw new Error('COPY_FAILED');
}
function PasswordComposer({
  label,
  value,
  onChange,
  autoFocus = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoFocus?: boolean;
}) {
  const [visible, setVisible] = useState(false),
    [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'error'>('idle');
  const copy = async (password: string) => {
    try {
      await copyText(password);
      setCopyStatus('copied');
    } catch {
      setCopyStatus('error');
    }
  };
  const generate = () => {
    const generated = generatePassword();
    onChange(generated);
    setVisible(true);
    void copy(generated);
  };
  return (
    <div className="password-composer">
      <PasswordInput
        label={label}
        description="Не менее 10 символов"
        minLength={10}
        value={value}
        onChange={(event) => {
          onChange(event.currentTarget.value);
          setCopyStatus('idle');
        }}
        visible={visible}
        onVisibilityChange={setVisible}
        autoFocus={autoFocus}
        required
      />
      <div className="password-tools">
        <Button
          type="button"
          variant="light"
          leftSection={<Dices size={16} />}
          onClick={generate}
        >
          Сгенерировать и скопировать
        </Button>
        <Button
          type="button"
          variant="subtle"
          color="gray"
          leftSection={
            copyStatus === 'copied' ? <Check size={16} /> : <Copy size={16} />
          }
          disabled={!value}
          onClick={() => void copy(value)}
        >
          {copyStatus === 'copied' ? 'Скопирован' : 'Копировать'}
        </Button>
      </div>
      <span className="password-copy-status" aria-live="polite">
        {copyStatus === 'copied'
          ? 'Пароль скопирован в буфер обмена'
          : copyStatus === 'error'
            ? 'Не удалось скопировать автоматически — выделите пароль вручную'
            : ''}
      </span>
    </div>
  );
}
function CredentialReceipt({
  email,
  password,
  dismiss,
}: {
  email: string;
  password: string;
  dismiss: () => void;
}) {
  const [copied, setCopied] = useState(false),
    [copyFailed, setCopyFailed] = useState(false);
  const copy = async () => {
    try {
      await copyText(password);
      setCopied(true);
      setCopyFailed(false);
    } catch {
      setCopied(false);
      setCopyFailed(true);
    }
  };
  return (
    <section className="credential-receipt" aria-label="Пароль пользователя">
      <div className="credential-receipt-heading">
        <div>
          <strong>Пароль готов</strong>
          <span>Показывается только в текущем окне</span>
        </div>
        <ActionIcon
          type="button"
          variant="subtle"
          color="gray"
          aria-label="Закрыть пароль пользователя"
          onClick={dismiss}
        >
          <X size={17} />
        </ActionIcon>
      </div>
      <span className="credential-email">{email}</span>
      <div className="credential-secret">
        <code>{password}</code>
        <Button
          type="button"
          variant="light"
          leftSection={copied ? <Check size={16} /> : <Copy size={16} />}
          onClick={() => void copy()}
        >
          {copied ? 'Скопирован' : 'Копировать пароль'}
        </Button>
      </div>
      <span className="password-copy-status" aria-live="polite">
        {copied
          ? 'Пароль скопирован в буфер обмена'
          : copyFailed
            ? 'Не удалось скопировать — выделите пароль вручную'
            : 'Передайте пароль пользователю безопасным способом'}
      </span>
    </section>
  );
}
function date(s?: string | null) {
  return s?.slice(0, 10) ?? '';
}
function parseRussianDateInput(value: string) {
  const match = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(value.trim());
  if (!match) return null;
  const [, dayText, monthText, yearText] = match;
  const day = Number(dayText),
    month = Number(monthText),
    year = Number(yearText),
    parsed = new Date(year, month - 1, day);
  return parsed.getFullYear() === year &&
    parsed.getMonth() === month - 1 &&
    parsed.getDate() === day
    ? parsed
    : null;
}
function duration(sec = 0) {
  const m = Math.floor(sec / 60);
  return m > 59 ? `${Math.floor(m / 60)} ч ${m % 60} мин` : `${m} мин`;
}
function personLabel(
  person:
    | Partial<Pick<Person, 'email' | 'firstName' | 'lastName' | 'name'>>
    | null
    | undefined,
) {
  const fullName = [person?.lastName, person?.firstName]
    .filter((value): value is string => Boolean(value))
    .join(' ');
  return fullName || person?.name || person?.email || 'Пользователь';
}
function personOptionLabel(
  person: Pick<Person, 'email' | 'firstName' | 'lastName'>,
) {
  const label = personLabel(person);
  return label === person.email ? label : `${label} · ${person.email}`;
}
const userAssigneeKey = (id: string) => `user:${id}`,
  textAssigneeKey = (name: string) => `text:${name}`;
function taskAssigneeKey(task: Task) {
  if (task.assigneeId) return userAssigneeKey(task.assigneeId);
  return task.assigneeName ? textAssigneeKey(task.assigneeName) : '';
}
function AssigneeCombobox({
  members,
  value,
  onChange,
  disabled = false,
}: {
  members: Person[];
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  const combobox = useCombobox({
      onDropdownClose: () => combobox.resetSelectedOption(),
      onDropdownOpen: () => combobox.selectFirstOption(),
    }),
    selectedMember = value.startsWith('user:')
      ? members.find((member) => member.id === value.slice(5))
      : undefined,
    selectedLabel = value.startsWith('text:')
      ? value.slice(5)
      : selectedMember
        ? personLabel(selectedMember)
        : '',
    [search, setSearch] = useState(selectedLabel),
    normalizedSearch = search.trim().toLocaleLowerCase('ru-RU'),
    visibleMembers = members.filter((member) =>
      `${personOptionLabel(member)} ${member.name ?? ''}`
        .toLocaleLowerCase('ru-RU')
        .includes(normalizedSearch),
    ),
    exactMember = members.some(
      (member) =>
        personLabel(member).toLocaleLowerCase('ru-RU') === normalizedSearch ||
        personOptionLabel(member).toLocaleLowerCase('ru-RU') ===
          normalizedSearch,
    ),
    canUseText = search.trim().length > 0 && !exactMember;
  useEffect(() => setSearch(selectedLabel), [selectedLabel]);
  const choose = (next: string) => {
    const resolved = next === 'none:' ? '' : next;
    onChange(resolved);
    if (resolved.startsWith('user:')) {
      const member = members.find((item) => item.id === resolved.slice(5));
      setSearch(member ? personLabel(member) : '');
    } else setSearch(resolved.startsWith('text:') ? resolved.slice(5) : '');
    combobox.closeDropdown();
  };
  return (
    <Combobox store={combobox} onOptionSubmit={choose} withinPortal={false}>
      <Combobox.Target>
        <TextInput
          label="Исполнитель"
          placeholder="Не назначен"
          value={search}
          onFocus={(event) => {
            event.currentTarget.select();
            combobox.openDropdown();
          }}
          onClick={() => combobox.openDropdown()}
          onBlur={() => {
            combobox.closeDropdown();
            setSearch(selectedLabel);
          }}
          onChange={(event) => {
            setSearch(event.currentTarget.value);
            combobox.openDropdown();
            combobox.selectFirstOption();
          }}
          maxLength={120}
          disabled={disabled}
          rightSection={<Combobox.Chevron />}
        />
      </Combobox.Target>
      <Combobox.Dropdown style={{ maxHeight: 240, overflowY: 'auto' }}>
        <Combobox.Options>
          <Combobox.Option value="none:" active={!value}>
            Не назначен
          </Combobox.Option>
          {visibleMembers.length > 0 && (
            <Combobox.Group label="Участники доски">
              {visibleMembers.map((member) => (
                <Combobox.Option
                  value={userAssigneeKey(member.id)}
                  key={member.id}
                  active={value === userAssigneeKey(member.id)}
                >
                  {personOptionLabel(member)}
                </Combobox.Option>
              ))}
            </Combobox.Group>
          )}
          {canUseText && (
            <Combobox.Group label="Произвольное имя">
              <Combobox.Option value={textAssigneeKey(search.trim())}>
                Использовать «{search.trim()}»
              </Combobox.Option>
            </Combobox.Group>
          )}
          {visibleMembers.length === 0 && !canUseText && (
            <Combobox.Empty>Ничего не найдено</Combobox.Empty>
          )}
        </Combobox.Options>
      </Combobox.Dropdown>
    </Combobox>
  );
}
const LOGIN_EMAIL_KEY = 'kanban.login.email';

function readStoredLoginEmail() {
  try {
    return sessionStorage.getItem(LOGIN_EMAIL_KEY) ?? '';
  } catch {
    return '';
  }
}

function storeLoginEmail(value: string) {
  try {
    if (value) sessionStorage.setItem(LOGIN_EMAIL_KEY, value);
    else sessionStorage.removeItem(LOGIN_EMAIL_KEY);
  } catch {
    /* private mode / quota */
  }
}

function Login({
  done,
  email,
  password,
  onEmailChange,
  onPasswordChange,
}: {
  done: (u: User) => void;
  email: string;
  password: string;
  onEmailChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
}) {
  const [error, setError] = useState('');
  return (
    <main className="auth">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            done(
              (
                await api<{ user: User }>('/auth/sign-in', {
                  method: 'POST',
                  body: JSON.stringify({ email, password }),
                })
              ).user,
            );
          } catch (x) {
            setError(err(x));
          }
        }}
      >
        <div className="auth-brand">
          <img
            src="/tfoms-yugra-logo.png"
            alt="Логотип ТФОМС Югры"
            width="64"
            height="56"
          />
          <div>
            <span>ТФОМС Югры</span>
            <h1>Канбан</h1>
          </div>
        </div>
        <p>Вход в командную доску</p>
        <TextInput
          label="Email"
          value={email}
          onChange={(e) => onEmailChange(e.target.value)}
          type="email"
          required
        />
        <PasswordInput
          label="Пароль"
          value={password}
          onChange={(e) => onPasswordChange(e.target.value)}
          required
        />
        {error && <p role="alert">{error}</p>}
        <Button type="submit">Войти</Button>
      </form>
    </main>
  );
}
function UserMenu({
  user,
  logout,
  openArchivedBoards,
  openUsers,
  openProfile,
}: {
  user: User;
  logout: () => void;
  openArchivedBoards: () => void;
  openUsers: () => void;
  openProfile: () => void;
}) {
  const { colorScheme, setColorScheme } = useMantineColorScheme();
  const profile = useQuery<{ hasAvatar: boolean; frame: string }>({
    queryKey: ['profile', user.id],
    queryFn: () => api('/profile'),
  });
  const themes = [
    { value: 'auto', label: 'Системное', icon: SunMoon },
    { value: 'light', label: 'Светлое', icon: Sun },
    { value: 'dark', label: 'Тёмное', icon: Moon },
  ] as const;
  return (
    <Menu position="bottom-end" shadow="md" width={220}>
      <Menu.Target>
        <Button
          variant="subtle"
          color="gray"
          className="user-menu-trigger"
          aria-label={personLabel(user)}
          leftSection={
            <RewardAvatar
              name={personLabel(user)}
              frame={profile.data?.frame}
              size={32}
              src={
                profile.data?.hasAvatar
                  ? `/api/profile/avatar/${user.id}?v=${profile.dataUpdatedAt}`
                  : undefined
              }
            />
          }
          rightSection={<ChevronDown size={15} />}
        >
          {personLabel(user)}
        </Button>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Item onClick={openProfile}>Мой профиль</Menu.Item>
        <Menu.Divider />
        <Menu.Label>Оформление</Menu.Label>
        {themes.map((item) => {
          const Icon = item.icon;
          return (
            <Menu.Item
              key={item.value}
              leftSection={<Icon size={16} />}
              rightSection={
                colorScheme === item.value ? <Check size={15} /> : null
              }
              onClick={() => setColorScheme(item.value)}
            >
              {item.label}
            </Menu.Item>
          );
        })}
        <Menu.Divider />
        <Menu.Item
          leftSection={<Archive size={16} />}
          onClick={openArchivedBoards}
        >
          Архив досок
        </Menu.Item>
        {user.role !== 'user' && (
          <>
            <Menu.Divider />
            <Menu.Label>Администрирование</Menu.Label>
            <Menu.Item
              leftSection={<UsersRound size={16} />}
              onClick={openUsers}
            >
              Пользователи и права
            </Menu.Item>
          </>
        )}
        <Menu.Divider />
        <Menu.Item
          color="red"
          leftSection={<LogOut size={16} />}
          onClick={logout}
        >
          Выйти
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );
}
function ResponsibilityGroupsPanel({
  departments,
  users,
  refreshUsers,
}: {
  departments: Department[];
  users: AdminUser[];
  refreshUsers: () => Promise<unknown>;
}) {
  const groups = useQuery<{ groups: ResponsibilityGroup[] }>({
      queryKey: ['responsibility-groups'],
      queryFn: () => api('/admin/groups'),
    }),
    [editing, setEditing] = useState<ResponsibilityGroup | 'new' | null>(null),
    [deleting, setDeleting] = useState<ResponsibilityGroup | null>(null),
    [name, setName] = useState(''),
    [departmentId, setDepartmentId] = useState(''),
    [responsibleId, setResponsibleId] = useState(''),
    [memberIds, setMemberIds] = useState<string[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const openEditor = (group: ResponsibilityGroup | 'new') => {
    setEditing(group);
    setName(group === 'new' ? '' : group.name);
    setDepartmentId(group === 'new' ? '' : group.departmentId);
    setResponsibleId(group === 'new' ? '' : group.responsible.id);
    setMemberIds(group === 'new' ? [] : group.members.map((item) => item.id));
    setError('');
  };
  const eligible = users.filter(
    (item) => !item.archivedAt && item.role !== 'superadmin',
  );
  const personOption = (item: AdminUser) => ({
    value: item.id,
    label: `${personLabel(item)} · ${roleLabel[item.role]}`,
  });
  return (
    <section className="responsibility-groups">
      <div className="responsibility-intro">
        <div>
          <span className="eyebrow">Контур ответственности</span>
          <h2>Группы отделов</h2>
          <p>
            Ответственный видит только сотрудников своих групп и управляет их
            профилями, паролями и доступом внутри закреплённых отделов.
          </p>
        </div>
        <Button
          leftSection={<Plus size={16} />}
          onClick={() => openEditor('new')}
        >
          Создать группу
        </Button>
      </div>
      {groups.isLoading && <Text c="dimmed">Загружаем группы…</Text>}
      {groups.isError && (
        <Text c="red" role="alert">
          Не удалось загрузить группы
        </Text>
      )}
      {groups.data?.groups.length === 0 && (
        <div className="responsibility-empty">
          <UsersRound size={24} />
          <div>
            <strong>Группы ещё не созданы</strong>
            <span>Начните с отдела, ответственного и состава сотрудников.</span>
          </div>
        </div>
      )}
      <div className="responsibility-grid">
        {groups.data?.groups.map((group) => (
          <article className="responsibility-card" key={group.id}>
            <div className="responsibility-card-heading">
              <div>
                <Badge variant="light">{group.departmentName}</Badge>
                <h3>{group.name}</h3>
              </div>
              <Menu position="bottom-end" shadow="md">
                <Menu.Target>
                  <ActionIcon
                    variant="subtle"
                    color="gray"
                    aria-label={`Действия группы ${group.name}`}
                  >
                    <MoreHorizontal size={18} />
                  </ActionIcon>
                </Menu.Target>
                <Menu.Dropdown>
                  <Menu.Item
                    leftSection={<Pencil size={15} />}
                    onClick={() => openEditor(group)}
                  >
                    Изменить
                  </Menu.Item>
                  <Menu.Item
                    color="red"
                    leftSection={<Trash2 size={15} />}
                    onClick={() => setDeleting(group)}
                  >
                    Удалить
                  </Menu.Item>
                </Menu.Dropdown>
              </Menu>
            </div>
            <div className="responsibility-owner">
              <RewardAvatar name={personLabel(group.responsible)} size={38} />
              <div>
                <span>Ответственный</span>
                <strong>{personLabel(group.responsible)}</strong>
                <small>{group.responsible.email}</small>
              </div>
            </div>
            <div className="responsibility-members">
              <span>{group.members.length} сотрудников</span>
              <div className="responsibility-member-list">
                {group.members.slice(0, 4).map((member) => (
                  <Badge key={member.id} variant="outline" color="gray">
                    {personLabel(member)}
                  </Badge>
                ))}
                {group.members.length > 4 && (
                  <Badge variant="light" color="gray">
                    +{group.members.length - 4}
                  </Badge>
                )}
              </div>
            </div>
          </article>
        ))}
      </div>
      <Modal
        opened={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'Новая группа' : 'Настроить группу'}
        centered
        size={600}
      >
        <form
          className="responsibility-editor"
          onSubmit={async (event) => {
            event.preventDefault();
            setBusy(true);
            setError('');
            try {
              await api(
                editing === 'new'
                  ? '/admin/groups'
                  : `/admin/groups/${editing?.id}`,
                {
                  method: editing === 'new' ? 'POST' : 'PUT',
                  body: JSON.stringify({
                    name,
                    departmentId,
                    responsibleId,
                    memberIds,
                  }),
                },
              );
              await Promise.all([groups.refetch(), refreshUsers()]);
              setEditing(null);
            } catch (reason) {
              setError(err(reason));
            } finally {
              setBusy(false);
            }
          }}
        >
          <div className="responsibility-editor-note">
            <UsersRound size={20} />
            <span>
              Роль «Ответственный» назначится автоматически. Она даёт управление
              составом группы, но не глобальные права администратора.
            </span>
          </div>
          <TextInput
            label="Название группы"
            value={name}
            onChange={(event) => setName(event.currentTarget.value)}
            required
            maxLength={120}
          />
          <Select
            label="Отдел"
            value={departmentId}
            onChange={(value) => setDepartmentId(value ?? '')}
            data={departments.map((item) => ({
              value: item.id,
              label: item.name,
            }))}
            comboboxProps={{ withinPortal: false }}
            searchable
            required
          />
          <Select
            label="Ответственный"
            description="Один сотрудник, не суперадминистратор"
            value={responsibleId}
            onChange={(value) => {
              setResponsibleId(value ?? '');
              setMemberIds((current) => current.filter((id) => id !== value));
            }}
            data={eligible.map(personOption)}
            comboboxProps={{ withinPortal: false }}
            searchable
            required
          />
          <MultiSelect
            label="Сотрудники группы"
            description="Можно включать пользователей и администраторов"
            value={memberIds}
            onChange={setMemberIds}
            data={eligible
              .filter((item) => item.id !== responsibleId)
              .map(personOption)}
            comboboxProps={{ withinPortal: false }}
            searchable
            clearable
          />
          {error && (
            <Text c="red" role="alert">
              {error}
            </Text>
          )}
          <Group justify="flex-end">
            <Button
              type="button"
              variant="subtle"
              color="gray"
              onClick={() => setEditing(null)}
            >
              Отмена
            </Button>
            <Button type="submit" loading={busy}>
              Сохранить группу
            </Button>
          </Group>
        </form>
      </Modal>
      <Modal
        opened={deleting !== null}
        onClose={() => setDeleting(null)}
        title="Удалить группу?"
        centered
        size={440}
      >
        <Stack>
          <Text>
            Группа «{deleting?.name}» исчезнет. Учётные записи и выданные ранее
            доступы сотрудников сохранятся.
          </Text>
          {error && (
            <Text c="red" role="alert">
              {error}
            </Text>
          )}
          <Group justify="flex-end">
            <Button
              variant="subtle"
              color="gray"
              onClick={() => setDeleting(null)}
            >
              Отмена
            </Button>
            <Button
              color="red"
              loading={busy}
              onClick={async () => {
                if (!deleting) return;
                setBusy(true);
                setError('');
                try {
                  await api(`/admin/groups/${deleting.id}`, {
                    method: 'DELETE',
                  });
                  await Promise.all([groups.refetch(), refreshUsers()]);
                  setDeleting(null);
                } catch (reason) {
                  setError(err(reason));
                } finally {
                  setBusy(false);
                }
              }}
            >
              Удалить группу
            </Button>
          </Group>
        </Stack>
      </Modal>
    </section>
  );
}

function AdminUsersDrawer({
  currentUser,
  departments,
  boards,
  updateCurrentUser,
  close,
}: {
  currentUser: User;
  departments: Department[];
  boards: Board[];
  updateCurrentUser: (user: User) => void;
  close: () => void;
}) {
  const [status, setStatus] = useState<'active' | 'archived'>('active'),
    [email, setEmail] = useState(''),
    [lastName, setLastName] = useState(''),
    [firstName, setFirstName] = useState(''),
    [password, setPassword] = useState(''),
    [role, setRole] = useState<AccountRole>('user'),
    [passwordTarget, setPasswordTarget] = useState<AdminUser | null>(null),
    [newPassword, setNewPassword] = useState(''),
    [profileTarget, setProfileTarget] = useState<AdminUser | null>(null),
    [profileLastName, setProfileLastName] = useState(''),
    [profileFirstName, setProfileFirstName] = useState(''),
    [archiveTarget, setArchiveTarget] = useState<AdminUser | null>(null),
    [accessTarget, setAccessTarget] = useState<AdminUser | null>(null),
    [departmentIds, setDepartmentIds] = useState<string[]>([]),
    [boardIds, setBoardIds] = useState<string[]>([]),
    [credentialReceipt, setCredentialReceipt] = useState<{
      email: string;
      password: string;
    } | null>(null),
    [busy, setBusy] = useState(''),
    [error, setError] = useState('');
  const isSuperadmin = currentUser.role === 'superadmin';
  const isManager = currentUser.role === 'manager';
  const directory = useQuery<{ users: AdminUser[] }>({
    queryKey: ['admin-users', status],
    queryFn: () => api(`/admin/users?status=${status}`),
  });
  const groupCandidates = useQuery<{ users: AdminUser[] }>({
    queryKey: ['admin-users', 'active', 'group-candidates'],
    queryFn: () => api('/admin/users?status=active'),
    enabled: isSuperadmin,
  });
  const run = async (key: string, action: () => Promise<unknown>) => {
    setBusy(key);
    setError('');
    try {
      await action();
      await directory.refetch();
      return true;
    } catch (reason) {
      setError(err(reason));
      return false;
    } finally {
      setBusy('');
    }
  };
  const openAccess = (item: AdminUser) => {
    setAccessTarget(item);
    setDepartmentIds(item.departmentIds ?? []);
    setBoardIds(item.boardIds ?? []);
    setPasswordTarget(null);
    setProfileTarget(null);
    setArchiveTarget(null);
  };
  const closeAccess = () => {
    setAccessTarget(null);
    setDepartmentIds([]);
    setBoardIds([]);
  };
  const summary = (item: AdminUser) => {
    const departmentCount =
      item.departmentCount ?? item.departmentIds?.length ?? 0;
    const boardCount = item.boardCount ?? item.boardIds?.length ?? 0;
    return `${departmentCount} отд. · ${boardCount} доск.`;
  };
  return (
    <MantineDrawer
      opened
      onClose={close}
      position="right"
      size={720}
      title={
        <div>
          <span className="eyebrow">Администрирование</span>
          <strong>Пользователи и права</strong>
        </div>
      }
      classNames={{ content: 'task-drawer', body: 'task-drawer-body' }}
    >
      <Stack gap="lg">
        {isSuperadmin && (
          <ResponsibilityGroupsPanel
            departments={departments}
            users={groupCandidates.data?.users ?? []}
            refreshUsers={async () => {
              await Promise.all([
                directory.refetch(),
                groupCandidates.refetch(),
              ]);
            }}
          />
        )}
        {isManager && (
          <div className="manager-scope-note">
            <UsersRound size={22} />
            <div>
              <strong>Ваша зона ответственности</strong>
              <span>
                Здесь только сотрудники закреплённых за вами групп. Доступ можно
                выдавать в пределах соответствующих отделов.
              </span>
            </div>
          </div>
        )}
        {!isManager && (
          <form
            className="admin-user-create"
            onSubmit={async (event) => {
              event.preventDefault();
              const succeeded = await run('create', () =>
                api('/admin/users', {
                  method: 'POST',
                  body: JSON.stringify({
                    email,
                    password,
                    role: isSuperadmin ? role : 'user',
                    firstName: firstName.trim() || null,
                    lastName: lastName.trim() || null,
                  }),
                }),
              );
              if (succeeded) {
                setCredentialReceipt({ email: email.trim(), password });
                setEmail('');
                setFirstName('');
                setLastName('');
                setPassword('');
                setRole('user');
              }
            }}
          >
            <div className="section-heading">
              <div>
                <h2>Новый пользователь</h2>
                <p>Доступ к отделам и доскам выдаётся отдельно</p>
              </div>
            </div>
            <section className="admin-user-create-section">
              <div className="admin-user-create-section-heading">
                <strong>Данные пользователя</strong>
                <span>Имя будет отображаться в задачах и комментариях</span>
              </div>
              <div className="admin-user-identity-grid">
                <TextInput
                  className="admin-user-email"
                  label="Email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.currentTarget.value)}
                  required
                />
                <TextInput
                  label="Фамилия"
                  value={lastName}
                  onChange={(event) => setLastName(event.currentTarget.value)}
                  maxLength={80}
                />
                <TextInput
                  label="Имя"
                  value={firstName}
                  onChange={(event) => setFirstName(event.currentTarget.value)}
                  maxLength={80}
                />
              </div>
            </section>
            <section className="admin-user-create-section">
              <div className="admin-user-create-section-heading">
                <strong>Вход и роль</strong>
                <span>Пароль можно показать и скопировать до сохранения</span>
              </div>
              <div
                className={`admin-user-security-grid${isSuperadmin ? '' : ' is-single'}`}
              >
                <PasswordComposer
                  label="Пароль для входа"
                  value={password}
                  onChange={setPassword}
                />
                {isSuperadmin && (
                  <Select
                    label="Роль"
                    value={role}
                    onChange={(value) => setRole(value as AccountRole)}
                    data={assignableRoleOptions}
                    allowDeselect={false}
                  />
                )}
              </div>
            </section>
            <div className="admin-user-create-actions">
              <span>Права на отделы и доски настраиваются после создания</span>
              <Button
                type="submit"
                leftSection={<Plus size={16} />}
                loading={busy === 'create'}
              >
                Создать пользователя
              </Button>
            </div>
          </form>
        )}

        {credentialReceipt && (
          <CredentialReceipt
            email={credentialReceipt.email}
            password={credentialReceipt.password}
            dismiss={() => setCredentialReceipt(null)}
          />
        )}

        {!isManager && (
          <Tabs
            value={status}
            onChange={(value) =>
              setStatus((value as 'active' | 'archived') ?? 'active')
            }
          >
            <Tabs.List>
              <Tabs.Tab value="active">Активные</Tabs.Tab>
              <Tabs.Tab value="archived">Отключённые</Tabs.Tab>
            </Tabs.List>
          </Tabs>
        )}

        {directory.isLoading && <Text c="dimmed">Загружаем…</Text>}
        {directory.isError && (
          <Text c="red" role="alert">
            Не удалось загрузить пользователей
          </Text>
        )}
        {directory.data?.users.length === 0 && (
          <div className="empty-state">
            {status === 'active'
              ? 'Активных пользователей нет'
              : 'Отключённых пользователей нет'}
          </div>
        )}
        <div className="admin-user-list">
          {directory.data?.users.map((item) => {
            const ownAccount = item.id === currentUser.id,
              ordinaryUser = item.role === 'user',
              canManageAccount =
                isSuperadmin ||
                isManager ||
                (currentUser.role === 'admin' && ordinaryUser),
              canResetPassword =
                canManageAccount && (!isManager || ordinaryUser),
              canArchive =
                isSuperadmin || (currentUser.role === 'admin' && ordinaryUser);
            return (
              <section className="admin-user-row" key={item.id}>
                <div className="admin-user-summary">
                  <div>
                    <strong>{personLabel(item)}</strong>
                    {personLabel(item) !== item.email && (
                      <span>{item.email}</span>
                    )}
                    <span>
                      {item.archivedAt
                        ? `Отключён ${date(item.archivedAt)}`
                        : roleLabel[item.role]}
                      {ordinaryUser ? ` · ${summary(item)}` : ''}
                    </span>
                  </div>
                  {item.archivedAt ? (
                    canManageAccount ? (
                      <Button
                        variant="light"
                        loading={busy === `restore:${item.id}`}
                        onClick={() =>
                          void run(`restore:${item.id}`, () =>
                            api(`/admin/users/${item.id}/restore`, {
                              method: 'POST',
                            }),
                          )
                        }
                      >
                        Восстановить
                      </Button>
                    ) : (
                      <Badge variant="light" color="gray">
                        Только для суперадминистратора
                      </Badge>
                    )
                  ) : (
                    <Group gap="xs" wrap="wrap" justify="flex-end">
                      {ordinaryUser && (
                        <Button
                          variant="light"
                          leftSection={<UsersRound size={16} />}
                          onClick={() => openAccess(item)}
                        >
                          Доступ
                        </Button>
                      )}
                      {isSuperadmin && (
                        <Select
                          className="admin-role-select"
                          aria-label={`Роль ${item.email}`}
                          value={item.role}
                          data={displayedRoleOptions}
                          allowDeselect={false}
                          disabled={ownAccount || Boolean(busy)}
                          onChange={(value) =>
                            value &&
                            void run(`role:${item.id}`, () =>
                              api(`/admin/users/${item.id}`, {
                                method: 'PATCH',
                                body: JSON.stringify({ role: value }),
                              }),
                            )
                          }
                        />
                      )}
                      {canManageAccount && (
                        <>
                          {canArchive && (
                            <ActionIcon
                              variant="subtle"
                              color="gray"
                              size="lg"
                              aria-label={`Изменить ФИО ${item.email}`}
                              onClick={() => {
                                setProfileTarget(item);
                                setProfileLastName(item.lastName ?? '');
                                setProfileFirstName(item.firstName ?? '');
                                setPasswordTarget(null);
                                setArchiveTarget(null);
                                closeAccess();
                              }}
                            >
                              <Pencil size={17} />
                            </ActionIcon>
                          )}
                          {canResetPassword && (
                            <ActionIcon
                              variant="subtle"
                              color="gray"
                              size="lg"
                              aria-label={`Сменить пароль ${item.email}`}
                              disabled={ownAccount}
                              onClick={() => {
                                setPasswordTarget(item);
                                setProfileTarget(null);
                                setNewPassword('');
                                setArchiveTarget(null);
                                closeAccess();
                              }}
                            >
                              <KeyRound size={17} />
                            </ActionIcon>
                          )}
                          <ActionIcon
                            variant="subtle"
                            color="red"
                            size="lg"
                            aria-label={`Отключить ${item.email}`}
                            disabled={ownAccount}
                            onClick={() => {
                              setArchiveTarget(item);
                              setPasswordTarget(null);
                              setProfileTarget(null);
                              closeAccess();
                            }}
                          >
                            <Trash2 size={17} />
                          </ActionIcon>
                        </>
                      )}
                    </Group>
                  )}
                </div>
                {!ordinaryUser &&
                  !isSuperadmin &&
                  !isManager &&
                  !item.archivedAt && (
                    <Text size="xs" c="dimmed">
                      Управлять учётной записью может только суперадминистратор.
                    </Text>
                  )}
                {accessTarget?.id === item.id && (
                  <form
                    className="access-editor"
                    onSubmit={async (event) => {
                      event.preventDefault();
                      const succeeded = await run(`access:${item.id}`, () =>
                        api(`/admin/users/${item.id}/access`, {
                          method: 'PUT',
                          body: JSON.stringify({ departmentIds, boardIds }),
                        }),
                      );
                      if (succeeded) closeAccess();
                    }}
                  >
                    <div className="access-editor-heading">
                      <div>
                        <strong>Доступ для {item.email}</strong>
                        <Text size="xs" c="dimmed">
                          Выберите весь отдел или отдельные доски.
                        </Text>
                      </div>
                      <Badge variant="light">
                        {departmentIds.length} отд. · {boardIds.length} доск.
                      </Badge>
                    </div>
                    <div className="access-groups">
                      {departments.map((department) => {
                        const departmentBoards = boards.filter(
                            (board) => board.departmentId === department.id,
                          ),
                          wholeDepartment = departmentIds.includes(
                            department.id,
                          ),
                          selectedBoards = departmentBoards.filter((board) =>
                            boardIds.includes(board.id),
                          ).length;
                        return (
                          <fieldset
                            className="access-group"
                            key={department.id}
                          >
                            <legend>{department.name}</legend>
                            <Checkbox
                              label="Все доски отдела"
                              description="Включая новые доски"
                              checked={wholeDepartment}
                              indeterminate={
                                !wholeDepartment && selectedBoards > 0
                              }
                              onChange={(event) => {
                                const checked = event.currentTarget.checked;
                                setDepartmentIds((current) =>
                                  checked
                                    ? [...new Set([...current, department.id])]
                                    : current.filter(
                                        (id) => id !== department.id,
                                      ),
                                );
                                if (checked)
                                  setBoardIds((current) =>
                                    current.filter(
                                      (id) =>
                                        !departmentBoards.some(
                                          (board) => board.id === id,
                                        ),
                                    ),
                                  );
                              }}
                            />
                            {departmentBoards.length === 0 ? (
                              <Text size="xs" c="dimmed">
                                В отделе пока нет досок
                              </Text>
                            ) : (
                              <div className="access-board-list">
                                {departmentBoards.map((board) => (
                                  <Checkbox
                                    key={board.id}
                                    label={`${board.name}${
                                      board.archivedAt ? ' (архив)' : ''
                                    }`}
                                    checked={
                                      wholeDepartment ||
                                      boardIds.includes(board.id)
                                    }
                                    disabled={wholeDepartment}
                                    onChange={(event) =>
                                      setBoardIds((current) =>
                                        event.currentTarget.checked
                                          ? [...new Set([...current, board.id])]
                                          : current.filter(
                                              (id) => id !== board.id,
                                            ),
                                      )
                                    }
                                  />
                                ))}
                              </div>
                            )}
                          </fieldset>
                        );
                      })}
                      {boards.some((board) => !board.departmentId) && (
                        <fieldset className="access-group">
                          <legend>Без отдела</legend>
                          <div className="access-board-list">
                            {boards
                              .filter((board) => !board.departmentId)
                              .map((board) => (
                                <Checkbox
                                  key={board.id}
                                  label={`${board.name}${
                                    board.archivedAt ? ' (архив)' : ''
                                  }`}
                                  checked={boardIds.includes(board.id)}
                                  onChange={(event) =>
                                    setBoardIds((current) =>
                                      event.currentTarget.checked
                                        ? [...new Set([...current, board.id])]
                                        : current.filter(
                                            (id) => id !== board.id,
                                          ),
                                    )
                                  }
                                />
                              ))}
                          </div>
                        </fieldset>
                      )}
                    </div>
                    <Group justify="flex-end">
                      <Button
                        type="button"
                        variant="subtle"
                        color="gray"
                        onClick={closeAccess}
                      >
                        Отмена
                      </Button>
                      <Button
                        type="submit"
                        loading={busy === `access:${item.id}`}
                      >
                        Сохранить доступ
                      </Button>
                    </Group>
                  </form>
                )}
                {passwordTarget?.id === item.id && (
                  <form
                    className="user-action-panel"
                    onSubmit={async (event) => {
                      event.preventDefault();
                      const succeeded = await run(`password:${item.id}`, () =>
                        api(`/admin/users/${item.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({ password: newPassword }),
                        }),
                      );
                      if (succeeded) {
                        setCredentialReceipt({
                          email: item.email,
                          password: newPassword,
                        });
                        setPasswordTarget(null);
                        setNewPassword('');
                      }
                    }}
                  >
                    <PasswordComposer
                      label={`Новый пароль для ${item.email}`}
                      value={newPassword}
                      onChange={setNewPassword}
                      autoFocus
                    />
                    <Group justify="flex-end">
                      <Button
                        type="button"
                        variant="subtle"
                        color="gray"
                        onClick={() => setPasswordTarget(null)}
                      >
                        Отмена
                      </Button>
                      <Button
                        type="submit"
                        loading={busy === `password:${item.id}`}
                      >
                        Сменить пароль
                      </Button>
                    </Group>
                  </form>
                )}
                {profileTarget?.id === item.id && (
                  <form
                    className="user-action-panel"
                    onSubmit={async (event) => {
                      event.preventDefault();
                      const succeeded = await run(`profile:${item.id}`, () =>
                        api(`/admin/users/${item.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({
                            firstName: profileFirstName.trim() || null,
                            lastName: profileLastName.trim() || null,
                          }),
                        }),
                      );
                      if (succeeded) {
                        if (item.id === currentUser.id)
                          updateCurrentUser({
                            ...currentUser,
                            firstName: profileFirstName.trim() || null,
                            lastName: profileLastName.trim() || null,
                          });
                        setProfileTarget(null);
                      }
                    }}
                  >
                    <TextInput
                      label={`Фамилия ${item.email}`}
                      value={profileLastName}
                      onChange={(event) =>
                        setProfileLastName(event.currentTarget.value)
                      }
                      maxLength={80}
                      autoFocus
                    />
                    <TextInput
                      label={`Имя ${item.email}`}
                      value={profileFirstName}
                      onChange={(event) =>
                        setProfileFirstName(event.currentTarget.value)
                      }
                      maxLength={80}
                    />
                    <Group justify="flex-end">
                      <Button
                        type="button"
                        variant="subtle"
                        color="gray"
                        onClick={() => setProfileTarget(null)}
                      >
                        Отмена
                      </Button>
                      <Button
                        type="submit"
                        loading={busy === `profile:${item.id}`}
                      >
                        Сохранить ФИО
                      </Button>
                    </Group>
                  </form>
                )}
                {archiveTarget?.id === item.id && (
                  <div
                    className="user-action-panel"
                    role="alertdialog"
                    aria-labelledby={`archive-user-${item.id}`}
                  >
                    <strong id={`archive-user-${item.id}`}>
                      Отключить {item.email}?
                    </strong>
                    <Text size="sm" c="dimmed">
                      Вход и активные сессии будут закрыты. История работы
                      сохранится.
                    </Text>
                    <Group justify="flex-end">
                      <Button
                        variant="subtle"
                        color="gray"
                        autoFocus
                        onClick={() => setArchiveTarget(null)}
                      >
                        Отмена
                      </Button>
                      <Button
                        color="red"
                        loading={busy === `archive:${item.id}`}
                        onClick={async () => {
                          const succeeded = await run(
                            `archive:${item.id}`,
                            () =>
                              api(`/admin/users/${item.id}`, {
                                method: 'DELETE',
                              }),
                          );
                          if (succeeded) setArchiveTarget(null);
                        }}
                      >
                        Отключить
                      </Button>
                    </Group>
                  </div>
                )}
              </section>
            );
          })}
        </div>
        {error && <p role="alert">{error}</p>}
      </Stack>
    </MantineDrawer>
  );
}
function ArchivedBoardsDrawer({
  boards,
  close,
  restore,
  destroy,
}: {
  boards: Board[];
  close: () => void;
  restore: (board: Board) => Promise<void>;
  destroy: (board: Board) => Promise<void>;
}) {
  const [error, setError] = useState(''),
    [deleteTarget, setDeleteTarget] = useState<Board | null>(null),
    [confirmation, setConfirmation] = useState(''),
    [busy, setBusy] = useState(false);
  return (
    <MantineDrawer
      opened
      onClose={close}
      position="right"
      size={420}
      title={
        <div>
          <span className="eyebrow">Доски</span>
          <strong>Архив досок</strong>
        </div>
      }
      classNames={{ content: 'task-drawer', body: 'task-drawer-body' }}
    >
      <Stack gap="sm">
        <Text c="dimmed" size="sm">
          Восстановленная доска вернётся в рабочий список со всеми задачами.
        </Text>
        {boards.length === 0 && (
          <div className="empty-state">Архивных досок нет</div>
        )}
        {boards.map((board) => (
          <div className="archived-column-row" key={board.id}>
            <div>
              <strong>{board.name}</strong>
              <span>Архивирована {date(board.archivedAt)}</span>
            </div>
            <Group gap="xs">
              <Button
                variant="light"
                onClick={() => {
                  setError('');
                  void restore(board).catch((reason) => setError(err(reason)));
                }}
              >
                Восстановить
              </Button>
              <ActionIcon
                variant="subtle"
                color="red"
                size="lg"
                aria-label={`Удалить доску ${board.name} навсегда`}
                onClick={() => {
                  setDeleteTarget(board);
                  setConfirmation('');
                }}
              >
                <Trash2 size={17} />
              </ActionIcon>
            </Group>
          </div>
        ))}
        {deleteTarget && (
          <div
            className="permanent-delete-panel"
            role="alertdialog"
            aria-labelledby="delete-board-title"
          >
            <strong id="delete-board-title">
              Удалить «{deleteTarget.name}» навсегда?
            </strong>
            <Text size="sm" c="dimmed">
              Это действие нельзя отменить. Удалить можно только доску без
              задач.
            </Text>
            <TextInput
              label={`Введите «${deleteTarget.name}»`}
              value={confirmation}
              onChange={(event) => setConfirmation(event.currentTarget.value)}
              autoFocus
            />
            <Group justify="flex-end">
              <Button
                variant="subtle"
                color="gray"
                onClick={() => setDeleteTarget(null)}
              >
                Отмена
              </Button>
              <Button
                color="red"
                disabled={confirmation !== deleteTarget.name}
                loading={busy}
                onClick={() => {
                  setBusy(true);
                  setError('');
                  void destroy(deleteTarget)
                    .then(() => {
                      setDeleteTarget(null);
                      setConfirmation('');
                    })
                    .catch((reason) => setError(err(reason)))
                    .finally(() => setBusy(false));
                }}
              >
                Удалить навсегда
              </Button>
            </Group>
          </div>
        )}
        {error && <p role="alert">{error}</p>}
      </Stack>
    </MantineDrawer>
  );
}
function QuickAdd({
  board,
  column,
  refresh,
}: {
  board: string;
  column: string;
  refresh: () => Promise<unknown>;
}) {
  const [t, setT] = useState(''),
    [e, setE] = useState(''),
    [expanded, setExpanded] = useState(false);
  if (!expanded)
    return (
      <Button
        className="quick-trigger"
        variant="subtle"
        color="gray"
        leftSection={<Plus size={16} />}
        onClick={() => setExpanded(true)}
      >
        Добавить задачу
      </Button>
    );
  return (
    <form
      className="quick"
      onSubmit={async (x) => {
        x.preventDefault();
        try {
          await api(`/boards/${board}/tasks`, {
            method: 'POST',
            body: JSON.stringify({ columnId: column, title: t }),
          });
          setT('');
          await refresh();
        } catch (y) {
          setE(err(y));
        }
      }}
    >
      <TextInput
        aria-label="Название задачи"
        placeholder="Новая задача"
        value={t}
        onChange={(x) => setT(x.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            setT('');
            setExpanded(false);
          }
        }}
        autoFocus
        required
      />
      <Button type="submit">Добавить</Button>
      <Tooltip label="Отмена">
        <ActionIcon
          variant="subtle"
          color="gray"
          size="lg"
          aria-label="Отмена"
          onClick={() => {
            setT('');
            setExpanded(false);
          }}
        >
          <X size={17} />
        </ActionIcon>
      </Tooltip>
      {e && <small role="alert">{e}</small>}
    </form>
  );
}
function useCollapsedPreference(key: string) {
  const [value, setValue] = useState(() => {
    try {
      return (
        window.localStorage.getItem(`kanban.collapse.v1.${key}`) === 'true'
      );
    } catch {
      return false;
    }
  });
  const update = (next: boolean) => {
    setValue(next);
    try {
      if (next)
        window.localStorage.setItem(`kanban.collapse.v1.${key}`, 'true');
      else window.localStorage.removeItem(`kanban.collapse.v1.${key}`);
    } catch {
      /* Collapsing still works when browser storage is unavailable. */
    }
  };
  return [value, update] as const;
}
function acknowledgementTime(value: string) {
  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}
function AcknowledgementAvatar({
  acknowledgement,
}: {
  acknowledgement: TaskAcknowledgement;
}) {
  const label = personLabel(acknowledgement),
    initials = [
      acknowledgement.firstName?.slice(0, 1),
      acknowledgement.lastName?.slice(0, 1),
    ]
      .filter(Boolean)
      .join('')
      .toLocaleUpperCase('ru-RU');
  return (
    <Avatar
      size={24}
      radius="xl"
      src={
        acknowledgement.hasAvatar
          ? `/api/profile/avatar/${acknowledgement.userId}`
          : undefined
      }
      title={label}
      aria-label={label}
    >
      {initials || label.slice(0, 1).toLocaleUpperCase('ru-RU')}
    </Avatar>
  );
}
function TaskAcknowledgementControl({
  boardId,
  task,
  refresh,
  placement = 'card',
}: {
  boardId: string;
  task: Task;
  refresh: () => Promise<unknown>;
  placement?: 'card' | 'modal';
}) {
  const queryClient = useQueryClient(),
    [opened, setOpened] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    summary = task.acknowledgements ?? {
      count: 0,
      acknowledgedByMe: false,
      preview: [],
    },
    list = useQuery<{ acknowledgements: TaskAcknowledgement[] }>({
      queryKey: ['task-acknowledgements', boardId, task.id],
      queryFn: () =>
        api(`/boards/${boardId}/tasks/${task.id}/acknowledgements`),
      enabled: opened,
    }),
    toggle = async () => {
      if (busy || task.archivedAt) return;
      setBusy(true);
      setError('');
      try {
        await api(`/boards/${boardId}/tasks/${task.id}/acknowledgement`, {
          method: 'PUT',
          body: JSON.stringify({
            acknowledged: !summary.acknowledgedByMe,
          }),
        });
        await Promise.all([
          refresh(),
          queryClient.invalidateQueries({
            queryKey: ['task-acknowledgements', boardId, task.id],
          }),
          queryClient.invalidateQueries({ queryKey: ['notifications'] }),
        ]);
      } catch (caught) {
        setError(err(caught));
      } finally {
        setBusy(false);
      }
    };
  const firstPerson = summary.preview[0],
    peopleLabel =
      summary.count === 1 && firstPerson
        ? personLabel(firstPerson)
        : `Ознакомились: ${summary.count}`,
    visiblePeopleLabel =
      placement === 'modal' || summary.count === 1
        ? peopleLabel
        : String(summary.count);
  return (
    <div
      className={`task-acknowledgements task-acknowledgements-${placement}`}
      onClick={(event) => event.stopPropagation()}
    >
      <Tooltip
        label={
          task.archivedAt
            ? 'Архивная задача'
            : summary.acknowledgedByMe
              ? 'Снять свою отметку «Ознакомился»'
              : 'Отметить, что ознакомились'
        }
      >
        <ActionIcon
          className="task-acknowledgement-toggle"
          variant="subtle"
          color={summary.acknowledgedByMe ? 'teal' : 'gray'}
          size="md"
          loading={busy}
          disabled={Boolean(task.archivedAt)}
          aria-label={
            summary.acknowledgedByMe
              ? `Снять отметку ознакомления с задачи «${task.title}»`
              : `Отметить задачу «${task.title}» как просмотренную`
          }
          aria-pressed={summary.acknowledgedByMe}
          onClick={() => void toggle()}
        >
          <Eye size={17} />
        </ActionIcon>
      </Tooltip>
      {summary.count > 0 ? (
        <Popover
          opened={opened}
          onChange={setOpened}
          position={placement === 'card' ? 'bottom-start' : 'bottom-end'}
          width={300}
          shadow="md"
        >
          <Popover.Target>
            <button
              type="button"
              className="task-acknowledgement-people"
              aria-label={`${peopleLabel}. Показать список`}
              aria-expanded={opened}
              onClick={() => setOpened((value) => !value)}
            >
              <span className="task-acknowledgement-avatars" aria-hidden="true">
                {summary.preview.map((acknowledgement) => (
                  <AcknowledgementAvatar
                    key={acknowledgement.userId}
                    acknowledgement={acknowledgement}
                  />
                ))}
              </span>
              <span className="task-acknowledgement-label">
                {visiblePeopleLabel}
              </span>
            </button>
          </Popover.Target>
          <Popover.Dropdown>
            <div className="acknowledgement-popover-heading">
              <strong>Ознакомились</strong>
              <span>{summary.count}</span>
            </div>
            {list.isLoading ? (
              <Text size="sm" c="dimmed">
                Загружаем список…
              </Text>
            ) : list.isError ? (
              <div className="acknowledgement-list-state" role="alert">
                <Text size="sm" c="red">
                  Не удалось загрузить список.
                </Text>
                <Button
                  variant="subtle"
                  size="compact-sm"
                  onClick={() => void list.refetch()}
                >
                  Повторить
                </Button>
              </div>
            ) : (
              <div className="acknowledgement-list" role="list">
                {list.data?.acknowledgements.map((acknowledgement) => (
                  <div
                    className="acknowledgement-person"
                    role="listitem"
                    key={acknowledgement.userId}
                  >
                    <AcknowledgementAvatar acknowledgement={acknowledgement} />
                    <span>
                      <strong>{personLabel(acknowledgement)}</strong>
                      <time dateTime={acknowledgement.acknowledgedAt}>
                        {acknowledgementTime(acknowledgement.acknowledgedAt)}
                      </time>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Popover.Dropdown>
        </Popover>
      ) : (
        <span className="task-acknowledgement-empty">
          Пока никто не отметил
        </span>
      )}
      {error && (
        <span className="task-acknowledgement-error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
function Card({
  task,
  data,
  boardId,
  open,
  refresh,
}: {
  task: Task;
  data: Payload;
  boardId: string;
  open: () => void;
  refresh: () => Promise<unknown>;
}) {
  const [collapsed, setCollapsed] = useCollapsedPreference(`task.${task.id}`);
  const [start, setStart] = useState<Date | null>(
      task.activeTimer?.startedAt ? new Date(task.activeTimer.startedAt) : null,
    ),
    [, tick] = useState(0),
    {
      attributes,
      listeners,
      setNodeRef,
      setActivatorNodeRef,
      transform,
      transition,
      isDragging,
    } = useSortable({
      id: task.id,
      disabled: Boolean(task.archivedAt),
      data: { type: 'task', columnId: task.columnId },
    });
  useEffect(() => {
    setStart(
      task.activeTimer?.startedAt ? new Date(task.activeTimer.startedAt) : null,
    );
  }, [task.activeTimer?.startedAt]);
  useEffect(() => {
    if (!start) return;
    const i = setInterval(() => tick((x) => x + 1), 1000);
    return () => clearInterval(i);
  }, [start]);
  const style: CSSProperties = {
    transform: isDragging ? undefined : CSS.Transform.toString(transform),
    transition: isDragging ? undefined : transition,
  };
  return (
    <div
      ref={setNodeRef}
      className={`card${isDragging ? ' dragging' : ''}${collapsed ? ' card-collapsed' : ''}`}
      style={style}
      data-testid="task-card"
    >
      <button className="card-open" onClick={open}>
        <CardBody task={task} data={data} startedAt={start} />
        {!!task.unreadComments && (
          <span
            className="task-unread"
            aria-label={`Новые комментарии: ${task.unreadComments}`}
          >
            <MessageCircle size={14} aria-hidden="true" /> Новые сообщения ·{' '}
            {task.unreadComments}
          </span>
        )}
      </button>
      <TaskAcknowledgementControl
        boardId={boardId}
        task={task}
        refresh={refresh}
      />
      <ActionIcon
        className="card-collapse"
        variant="subtle"
        aria-label={`${collapsed ? 'Развернуть' : 'Свернуть'} задачу «${task.title}»`}
        aria-expanded={!collapsed}
        onClick={() => setCollapsed(!collapsed)}
      >
        {collapsed ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
      </ActionIcon>
      {!task.archivedAt && (
        <ActionIcon
          ref={setActivatorNodeRef}
          className="card-drag-handle"
          variant="subtle"
          color="gray"
          size="md"
          aria-label={`Переместить «${task.title}»`}
          title="Перетащить или переместить клавишами"
          {...attributes}
          {...listeners}
        >
          <GripVertical size={17} />
        </ActionIcon>
      )}
    </div>
  );
}
function CardBody({
  task,
  data,
  startedAt,
}: {
  task: Task;
  data: Payload;
  startedAt: Date | null;
}) {
  const assignee = data.members?.find((item) => item.id === task.assigneeId),
    assigneeLabel =
      (assignee ? personLabel(assignee) : undefined) ?? task.assigneeName ?? '',
    authorLabel = personLabel(task.author),
    topic = data.topics?.find((item) => item.id === task.topicId),
    hasMetadata = Boolean(task.dueAt || task.estimatedMinutes || startedAt);
  return (
    <>
      {Boolean(topic || task.labels?.length) && (
        <span className="card-tags" aria-label="Тема и метки">
          {topic && (
            <i className="topic-tag">
              <span
                className="tag-dot"
                style={{ backgroundColor: topic.color ?? '#64748b' }}
                aria-hidden="true"
              />
              {topic.name}
            </i>
          )}
          {task.labels?.slice(0, 2).map((label) => (
            <i className="label-tag" key={label.id}>
              <span
                className="tag-dot"
                style={{ backgroundColor: label.color ?? '#64748b' }}
                aria-hidden="true"
              />
              {label.name}
            </i>
          ))}
        </span>
      )}
      <b>{task.title}</b>
      {task.description && (
        <span className="card-description">{task.description}</span>
      )}
      <span className="card-people">
        <span title={`Автор: ${authorLabel}`}>
          <UserRound size={13} />
          <span>{authorLabel}</span>
        </span>
        <ArrowRight size={18} className="assignment-arrow" aria-hidden="true" />
        <span
          title={`Исполнитель: ${assigneeLabel || 'Не назначен'}${task.assigneeName ? ' · без учётной записи' : ''}`}
        >
          <span>{assigneeLabel || 'Не назначен'}</span>
        </span>
      </span>
      {hasMetadata && (
        <footer>
          {task.dueAt && (
            <i className="card-meta">
              <CalendarClock size={13} /> {date(task.dueAt)}
            </i>
          )}
          {task.estimatedMinutes && (
            <i className="card-meta">
              <TimerReset size={13} /> {duration(task.estimatedMinutes * 60)}
            </i>
          )}
          {startedAt && (
            <i className="run">
              <Timer size={13} />{' '}
              {duration((Date.now() - startedAt.getTime()) / 1000)}
            </i>
          )}
        </footer>
      )}
    </>
  );
}
function CardDragPreview({ task, data }: { task: Task; data: Payload }) {
  return (
    <div className="card drag-overlay" data-testid="task-drag-preview">
      <div className="card-open">
        <CardBody
          task={task}
          data={data}
          startedAt={
            task.activeTimer?.startedAt
              ? new Date(task.activeTimer.startedAt)
              : null
          }
        />
      </div>
      <span className="card-drag-handle" aria-hidden="true">
        <GripVertical size={17} />
      </span>
    </div>
  );
}
function KanbanColumn({
  collapsed,
  setCollapsed,
  column,
  data,
  boardId,
  canManage,
  visible,
  open,
  refresh,
}: {
  collapsed: boolean;
  setCollapsed: (value: boolean) => void;
  column: Column;
  data: Payload;
  boardId: string;
  canManage: boolean;
  visible: (task: Task) => boolean;
  open: (task: Task) => void;
  refresh: () => Promise<unknown>;
}) {
  const { isOver, setNodeRef } = useDroppable({
    id: `column:${column.id}`,
    data: { type: 'column', columnId: column.id },
  });
  const tasks = column.tasks.filter(visible),
    hasActiveTasks = column.tasks.some((task) => !task.archivedAt),
    [editing, setEditing] = useState(false),
    [confirmArchive, setConfirmArchive] = useState(false),
    [name, setName] = useState(column.name),
    [busy, setBusy] = useState(false),
    [columnError, setColumnError] = useState('');
  const returnToColumnMenu = () =>
    window.requestAnimationFrame(() =>
      document.getElementById(`column-menu-${column.id}`)?.focus(),
    );
  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setColumnError('');
    try {
      await action();
      await refresh();
    } catch (error) {
      setColumnError(err(error));
    } finally {
      setBusy(false);
    }
  };
  return (
    <article
      ref={setNodeRef}
      className={`column${isOver ? ' drop-target' : ''}${collapsed ? ' column-collapsed' : ''}`}
      data-testid="kanban-column"
      data-backlog={column.isBacklog ? 'true' : 'false'}
    >
      <header>
        <div className="column-title-group">
          <h2>{column.name}</h2>
          {column.isBacklog && (
            <span className="backlog-required">обязательная</span>
          )}
          <span className="task-count" aria-label={`Задач: ${tasks.length}`}>
            {tasks.length}
          </span>
        </div>
        <div className="column-header-actions">
          {column.isCompletion && (
            <span
              className="completion-column-mark"
              role="img"
              aria-label="Колонка завершения"
              title="Колонка завершения"
            >
              <CheckCircle2 size={16} aria-hidden="true" />
            </span>
          )}
          <ActionIcon
            id={`column-collapse-${column.id}`}
            variant="subtle"
            aria-label={`${collapsed ? 'Развернуть' : 'Свернуть'} колонку ${column.name}`}
            aria-expanded={!collapsed}
            onClick={() => setCollapsed(!collapsed)}
          >
            {collapsed ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
          </ActionIcon>
          {canManage && (
            <Menu position="bottom-end" withinPortal>
              <Menu.Target>
                <ActionIcon
                  id={`column-menu-${column.id}`}
                  className="column-menu-button"
                  variant="subtle"
                  color="gray"
                  size="sm"
                  aria-label={`Меню колонки ${column.name}`}
                >
                  <MoreHorizontal size={16} />
                </ActionIcon>
              </Menu.Target>
              <Menu.Dropdown>
                <Menu.Label>{column.name}</Menu.Label>
                <Menu.Item
                  leftSection={<Pencil size={15} />}
                  onClick={() => {
                    setName(column.name);
                    setEditing(true);
                    setConfirmArchive(false);
                  }}
                >
                  Переименовать
                </Menu.Item>
                {data.columns
                  .filter((target) => target.id !== column.id)
                  .map((target) => (
                    <Menu.Item
                      key={target.id}
                      disabled={!hasActiveTasks || busy}
                      onClick={() => {
                        const taskIds = column.tasks
                          .filter((task) => !task.archivedAt)
                          .map((task) => task.id);
                        if (!taskIds.length) return;
                        void run(() =>
                          api(`/boards/${boardId}/tasks/bulk-move`, {
                            method: 'POST',
                            body: JSON.stringify({
                              columnId: target.id,
                              taskIds,
                            }),
                          }),
                        );
                      }}
                    >
                      Переместить все в «{target.name}»
                    </Menu.Item>
                  ))}
                <Menu.Item
                  color="red"
                  leftSection={
                    column.isBacklog ? (
                      <Lock size={15} />
                    ) : (
                      <Archive size={15} />
                    )
                  }
                  disabled={
                    hasActiveTasks || column.isCompletion || column.isBacklog
                  }
                  onClick={() => {
                    setEditing(false);
                    setConfirmArchive(true);
                  }}
                >
                  Архивировать колонку
                </Menu.Item>
                {(hasActiveTasks ||
                  column.isCompletion ||
                  column.isBacklog) && (
                  <Menu.Label>
                    {column.isBacklog
                      ? 'Беклог нельзя убрать с доски'
                      : column.isCompletion
                        ? 'Сначала выберите другой этап завершения'
                        : 'Сначала переместите задачи'}
                  </Menu.Label>
                )}
              </Menu.Dropdown>
            </Menu>
          )}
        </div>
      </header>
      {editing && (
        <form
          className="column-inline-form"
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              setEditing(false);
              returnToColumnMenu();
            }
          }}
          onSubmit={(event) => {
            event.preventDefault();
            if (!name.trim()) return;
            void run(async () => {
              await api(`/boards/${boardId}/columns/${column.id}`, {
                method: 'PATCH',
                body: JSON.stringify({ name: name.trim() }),
              });
              setEditing(false);
            });
          }}
        >
          <TextInput
            aria-label="Новое название колонки"
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoFocus
            required
          />
          <ActionIcon
            type="submit"
            variant="light"
            color="blue"
            size="lg"
            disabled={busy}
            aria-label="Сохранить название колонки"
          >
            <Check size={17} />
          </ActionIcon>
          <ActionIcon
            type="button"
            variant="subtle"
            color="gray"
            size="lg"
            aria-label="Отменить переименование колонки"
            onClick={() => {
              setEditing(false);
              returnToColumnMenu();
            }}
          >
            <X size={17} />
          </ActionIcon>
        </form>
      )}
      {confirmArchive && (
        <div
          className="column-confirm"
          role="alertdialog"
          aria-labelledby={`archive-column-title-${column.id}`}
        >
          <strong id={`archive-column-title-${column.id}`}>
            Архивировать пустую колонку?
          </strong>
          <Group gap="xs">
            <Button
              autoFocus
              size="compact-sm"
              color="red"
              variant="light"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await api(`/boards/${boardId}/columns/${column.id}/archive`, {
                    method: 'POST',
                  });
                  setConfirmArchive(false);
                })
              }
            >
              Подтвердить архивирование
            </Button>
            <Button
              size="compact-sm"
              variant="subtle"
              color="gray"
              onClick={() => {
                setConfirmArchive(false);
                returnToColumnMenu();
              }}
            >
              Отмена
            </Button>
          </Group>
        </div>
      )}
      {columnError && (
        <small className="column-error" role="alert">
          {columnError}
        </small>
      )}
      <div className="column-tasks" hidden={collapsed}>
        <QuickAdd board={boardId} column={column.id} refresh={refresh} />
        <SortableContext
          items={tasks.map((task) => task.id)}
          strategy={verticalListSortingStrategy}
        >
          {tasks.map((task) => (
            <Card
              task={task}
              data={data}
              boardId={boardId}
              key={task.id}
              open={() => open(task)}
              refresh={refresh}
            />
          ))}
        </SortableContext>
      </div>
    </article>
  );
}
function BoardColumns(props: {
  data: Payload;
  boardId: string;
  canManage: boolean;
  visible: (task: Task) => boolean;
  open: (task: Task) => void;
  refresh: () => Promise<unknown>;
}) {
  const [collapsed, setCollapsed] = useState<Set<string>>(() => {
    const result = new Set<string>();
    for (const column of props.data.columns) {
      try {
        if (
          localStorage.getItem(`kanban.collapse.v1.column.${column.id}`) ===
          'true'
        )
          result.add(column.id);
      } catch {
        /* In-memory preferences remain available. */
      }
    }
    return result;
  });
  const update = (ids: string[], value: boolean) => {
    setCollapsed((current) => {
      const next = new Set(current);
      for (const id of ids) {
        if (value) next.add(id);
        else next.delete(id);
      }
      return next;
    });
    for (const id of ids) {
      try {
        const key = `kanban.collapse.v1.column.${id}`;
        if (value) localStorage.setItem(key, 'true');
        else localStorage.removeItem(key);
      } catch {
        /* In-memory preferences remain available. */
      }
    }
    requestAnimationFrame(() =>
      document
        .getElementById(`column-collapse-${ids[0]}`)
        ?.focus({ preventScroll: true }),
    );
  };
  const render = (column: Column) => (
    <KanbanColumn
      {...props}
      key={column.id}
      column={column}
      collapsed={collapsed.has(column.id)}
      setCollapsed={(value) => update([column.id], value)}
    />
  );
  const hidden = props.data.columns.filter((column) =>
    collapsed.has(column.id),
  );
  return (
    <div className="board" data-testid="board-scroll">
      {props.data.columns
        .filter((column) => !collapsed.has(column.id))
        .map(render)}
      {hidden.length > 0 && (
        <section className="collapsed-columns" aria-label="Свёрнутые колонки">
          <div className="collapsed-columns-heading">
            <h2>Свёрнутые колонки</h2>
            <button
              type="button"
              onClick={() =>
                update(
                  hidden.map((column) => column.id),
                  false,
                )
              }
            >
              Развернуть все
            </button>
          </div>
          <div className="collapsed-columns-list">{hidden.map(render)}</div>
        </section>
      )}
    </div>
  );
}
function AddColumn({
  boardId,
  refresh,
}: {
  boardId: string;
  refresh: () => Promise<unknown>;
}) {
  const [expanded, setExpanded] = useState(false),
    [name, setName] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const close = () => {
    setExpanded(false);
    setName('');
    setError('');
  };
  return (
    <Popover
      opened={expanded}
      onChange={(opened) => (opened ? setExpanded(true) : close())}
      width={320}
      position="bottom-end"
      shadow="md"
      trapFocus
    >
      <Popover.Target>
        <Button
          variant="default"
          leftSection={<Plus size={16} />}
          onClick={() => setExpanded((value) => !value)}
        >
          Добавить колонку
        </Button>
      </Popover.Target>
      <Popover.Dropdown>
        <form
          className="add-column-form"
          onSubmit={(event) => {
            event.preventDefault();
            setBusy(true);
            setError('');
            void api(`/boards/${boardId}/columns`, {
              method: 'POST',
              body: JSON.stringify({ name: name.trim() }),
            })
              .then(async () => {
                close();
                await refresh();
              })
              .catch((reason: unknown) => setError(err(reason)))
              .finally(() => setBusy(false));
          }}
        >
          <TextInput
            label="Название новой колонки"
            placeholder="Например, На проверке"
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoFocus
            required
          />
          <Group gap="xs">
            <Button type="submit" disabled={busy || !name.trim()}>
              Создать колонку
            </Button>
            <Button type="button" variant="subtle" color="gray" onClick={close}>
              Отмена
            </Button>
          </Group>
          {error && <small role="alert">{error}</small>}
        </form>
      </Popover.Dropdown>
    </Popover>
  );
}
function TaskHistory({ boardId, taskId }: { boardId: string; taskId: string }) {
  const history = useQuery<{ events: TaskEvent[] }>({
    queryKey: ['task-history', boardId, taskId],
    queryFn: () => api(`/boards/${boardId}/tasks/${taskId}/history`),
  });
  const person = (
    value: Partial<
      Pick<Person, 'firstName' | 'lastName' | 'name' | 'email'>
    > | null,
  ) => (value ? personLabel(value) : 'Не назначен');
  if (history.isLoading)
    return <div className="history-state">Загружаем историю…</div>;
  if (history.isError)
    return (
      <div className="history-state" role="alert">
        Не удалось загрузить историю
      </div>
    );
  if (!history.data?.events.length)
    return <div className="history-state">История пока пуста</div>;
  return (
    <ol className="task-history" aria-label="История задачи">
      {history.data.events.map((event) => {
        const actor = person(event.actor);
        return (
          <li
            key={event.id}
            data-event-type={event.type}
            data-testid="task-history-event"
          >
            <span className="history-icon" aria-hidden="true">
              {event.type === 'assignee_changed' ? (
                <UserRound size={16} />
              ) : event.type === 'column_changed' ? (
                <Columns3 size={16} />
              ) : (
                <Plus size={16} />
              )}
            </span>
            <div>
              <p>
                <strong>{actor}</strong>{' '}
                {event.type === 'created' && 'создал задачу'}
                {event.type === 'column_changed' && (
                  <>
                    переместил задачу: <b>{event.fromColumn?.name}</b>
                    <span aria-hidden="true"> → </span>
                    <b>{event.toColumn?.name}</b>
                  </>
                )}
                {event.type === 'assignee_changed' && (
                  <>
                    изменил исполнителя: <b>{person(event.fromAssignee)}</b>
                    <span aria-hidden="true"> → </span>
                    <b>{person(event.toAssignee)}</b>
                  </>
                )}
              </p>
              <time dateTime={event.createdAt}>
                {new Intl.DateTimeFormat('ru-RU', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                }).format(new Date(event.createdAt))}
              </time>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
function TaskComments({
  boardId,
  taskId,
  archived,
  focusCommentId,
  members,
  onDraftChange,
  onBusyChange,
}: {
  boardId: string;
  taskId: string;
  archived: boolean;
  focusCommentId?: string | null;
  members: Person[];
  onDraftChange: (dirty: boolean) => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const section = useRef<HTMLElement>(null);
  const comments = useQuery<{ comments: TaskComment[] }>({
      queryKey: ['task-comments', boardId, taskId],
      queryFn: () => api(`/boards/${boardId}/tasks/${taskId}/comments`),
      refetchInterval: 15000,
    }),
    [body, setBody] = useState(''),
    [mention, setMention] = useState<string | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  useEffect(() => {
    if (
      !comments.data ||
      document.visibilityState !== 'visible' ||
      !section.current?.getClientRects().length
    )
      return;
    const ids = comments.data.comments.map((comment) => comment.id);
    if (!ids.length) return;
    void api(`/boards/${boardId}/tasks/${taskId}/comments/read`, {
      method: 'POST',
      body: JSON.stringify({ ids }),
    })
      .then(() =>
        queryClient.invalidateQueries({ queryKey: ['board', boardId] }),
      )
      .catch(() => {
        /* Keep unread state until a successful acknowledgement. */
      });
  }, [comments.data, comments.dataUpdatedAt, boardId, taskId, queryClient]);
  useEffect(() => {
    const root = section.current;
    if (!root) return;
    root.removeAttribute('data-focused');
    for (const node of root.querySelectorAll('[data-focused="true"]'))
      node.removeAttribute('data-focused');
    if (!focusCommentId || comments.isLoading) return;
    const list = comments.data?.comments ?? [];
    const match = list.find((comment) => comment.id === focusCommentId);
    const fallback = list[list.length - 1];
    const target = match
      ? document.getElementById(`task-comment-${match.id}`)
      : fallback
        ? document.getElementById(`task-comment-${fallback.id}`)
        : root;
    if (!target) return;
    target.setAttribute('data-focused', 'true');
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [focusCommentId, comments.data, comments.isLoading]);
  return (
    <section
      ref={section}
      className="task-comments"
      aria-label="Обсуждение задачи"
    >
      <div className="section-heading">
        <div>
          <h2>Обсуждение</h2>
          <p>Уточнения, решения и результаты работы по задаче</p>
        </div>
        {comments.data && (
          <Badge variant="light">{comments.data.comments.length}</Badge>
        )}
      </div>
      {archived && (
        <Text size="sm" c="dimmed">
          Задача в архиве. Обсуждение доступно для чтения.
        </Text>
      )}
      {!archived && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!body.trim()) return;
            setBusy(true);
            onBusyChange(true);
            setError('');
            void api(`/boards/${boardId}/tasks/${taskId}/comments`, {
              method: 'POST',
              body: JSON.stringify({ body: body.trim() }),
            })
              .then(async () => {
                setBody('');
                onDraftChange(false);
                await comments.refetch();
              })
              .catch((reason) => setError(err(reason)))
              .finally(() => {
                setBusy(false);
                onBusyChange(false);
              });
          }}
        >
          <Textarea
            label="Новый комментарий"
            placeholder="Напишите сообщение участникам задачи"
            value={body}
            onChange={(event) => {
              setBody(event.target.value);
              onDraftChange(Boolean(event.target.value.trim()));
            }}
            disabled={busy}
            minRows={3}
            maxLength={4000}
            required
          />
          {members.length > 0 && (
            <Select
              label="Упомянуть участника"
              placeholder="Добавить в комментарий"
              searchable
              clearable
              value={mention}
              onChange={(value) => {
                setMention(null);
                if (!value) return;
                const person = members.find((item) => item.id === value);
                if (!person) return;
                const token = `@[${personLabel(person)}](${person.id})`;
                if (body.includes(`(${person.id})`)) return;
                const next = body.trim()
                  ? `${body.trimEnd()} ${token} `
                  : `${token} `;
                setBody(next);
                onDraftChange(true);
              }}
              data={members.map((person) => ({
                value: person.id,
                label: personLabel(person),
              }))}
              comboboxProps={{ withinPortal: true }}
            />
          )}
          <Button type="submit" loading={busy} disabled={!body.trim()}>
            Отправить комментарий
          </Button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      {comments.isLoading ? (
        <Skeleton height={80} />
      ) : comments.isError ? (
        <div role="alert">
          <Text>Не удалось загрузить комментарии.</Text>
          <Button variant="subtle" onClick={() => void comments.refetch()}>
            Повторить загрузку
          </Button>
        </div>
      ) : comments.data?.comments.length ? (
        <ol aria-label="Комментарии к задаче">
          {comments.data.comments.map((comment) => (
            <li
              key={comment.id}
              id={`task-comment-${comment.id}`}
              className="task-comment"
              data-testid="task-comment"
            >
              <div>
                <strong>{personLabel(comment.author)}</strong>
                <time dateTime={comment.createdAt}>
                  {new Intl.DateTimeFormat('ru-RU', {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  }).format(new Date(comment.createdAt))}
                </time>
              </div>
              <p>{comment.body}</p>
            </li>
          ))}
        </ol>
      ) : (
        <p className="empty-state">Комментариев пока нет</p>
      )}
    </section>
  );
}
function TaskOverview({ task, data }: { task: Task; data: Payload }) {
  const assignee = data.members?.find(
    (member) => member.id === task.assigneeId,
  );
  const topic = data.topics?.find((item) => item.id === task.topicId);
  const taskLabels =
    task.labels ??
    data.labels?.filter((item) => task.labelIds?.includes(item.id)) ??
    [];
  return (
    <article className="task-overview" aria-label="Содержание задачи">
      <div className="task-overview-tags">
        <Badge variant="light">
          {data.columns.find((column) => column.id === task.columnId)?.name ??
            'Колонка недоступна'}
        </Badge>
        {task.archivedAt && (
          <Badge color="gray" variant="outline">
            В архиве
          </Badge>
        )}
        {topic && (
          <span className="task-overview-tag">
            <span style={{ background: topic.color ?? '#64748b' }} />
            {topic.name}
          </span>
        )}
        {taskLabels.map((label) => (
          <span className="task-overview-tag" key={label.id}>
            <span style={{ background: label.color ?? '#64748b' }} />
            {label.name}
          </span>
        ))}
      </div>
      <section
        aria-label="Описание задачи"
        className="task-overview-description"
      >
        <h2>Описание</h2>
        <p className={task.description?.trim() ? '' : 'task-overview-empty'}>
          {task.description?.trim()
            ? task.description
            : 'Описание пока не добавлено.'}
        </p>
      </section>
      <dl className="task-overview-meta">
        <div>
          <dt>Исполнитель</dt>
          <dd>
            {assignee
              ? personLabel(assignee)
              : task.assigneeName ||
                (task.assigneeId ? 'Участник недоступен' : 'Не назначен')}
          </dd>
        </div>
        <div aria-label="Автор задачи">
          <dt>Автор задачи</dt>
          <dd>{personLabel(task.author)}</dd>
        </div>
        <div>
          <dt>Срок</dt>
          <dd>
            {task.dueAt ? (
              <time dateTime={date(task.dueAt)}>
                {new Intl.DateTimeFormat('ru-RU', {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                }).format(new Date(`${date(task.dueAt)}T12:00:00`))}
              </time>
            ) : (
              'Без срока'
            )}
          </dd>
        </div>
        <div>
          <dt>Оценка времени</dt>
          <dd>
            {task.estimatedMinutes != null
              ? `${task.estimatedMinutes} мин`
              : 'Не задана'}
          </dd>
        </div>
      </dl>
    </article>
  );
}
function TaskModal({
  data,
  task,
  currentUser,
  focusCommentId,
  close,
  refresh,
}: {
  data: Payload;
  task: Task;
  currentUser: User;
  focusCommentId?: string | null;
  close: () => void;
  refresh: () => Promise<unknown>;
}) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false),
    [taskTab, setTaskTab] = useState<string | null>('details'),
    [commentDirty, setCommentDirty] = useState(false),
    [commentBusy, setCommentBusy] = useState(false),
    [discardAction, setDiscardAction] = useState<'close' | 'edit' | null>(null),
    [confirmDelete, setConfirmDelete] = useState(false),
    [t, setT] = useState(task.title),
    [desc, setDesc] = useState(task.description ?? ''),
    [assignee, setAssignee] = useState(taskAssigneeKey(task)),
    [topic, setTopic] = useState(task.topicId ?? ''),
    [labels, setLabels] = useState(
      task.labelIds ?? task.labels?.map((x) => x.id) ?? [],
    ),
    [due, setDue] = useState(date(task.dueAt)),
    [estimate, setEstimate] = useState(
      task.estimatedMinutes ? String(task.estimatedMinutes) : '',
    ),
    [move, setMove] = useState(task.columnId),
    [mins, setMins] = useState(''),
    [workDate, setWorkDate] = useState(new Date().toISOString().slice(0, 10)),
    [labelName, setLabelName] = useState(''),
    [labelColor, setLabelColor] = useState('#2563eb'),
    [previewAttachment, setPreviewAttachment] = useState<Attachment | null>(
      null,
    ),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const canManage = true,
    canDelete =
      currentUser.role === 'superadmin' || task.authorId === currentUser.id;
  const draftDirty =
    editing &&
    (t !== task.title ||
      desc !== (task.description ?? '') ||
      assignee !== taskAssigneeKey(task) ||
      topic !== (task.topicId ?? '') ||
      JSON.stringify(labels) !==
        JSON.stringify(
          task.labelIds ?? task.labels?.map((label) => label.id) ?? [],
        ) ||
      due !== date(task.dueAt) ||
      estimate !==
        (task.estimatedMinutes ? String(task.estimatedMinutes) : ''));
  const childOpened = confirmDelete || !!previewAttachment || !!discardAction;
  const requestClose = () => {
    if (busy || commentBusy || childOpened) return;
    if (draftDirty || commentDirty) setDiscardAction('close');
    else close();
  };
  const resetDraft = () => {
    setT(task.title);
    setDesc(task.description ?? '');
    setAssignee(taskAssigneeKey(task));
    setTopic(task.topicId ?? '');
    setLabels(task.labelIds ?? task.labels?.map((label) => label.id) ?? []);
    setDue(date(task.dueAt));
    setEstimate(task.estimatedMinutes ? String(task.estimatedMinutes) : '');
    setMove(task.columnId);
    setEditing(false);
    setError('');
  };
  const act = async (f: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await f();
      await refresh();
      await queryClient.invalidateQueries({
        queryKey: ['task-history', data.board.id, task.id],
      });
    } catch (x) {
      setError(err(x));
    } finally {
      setBusy(false);
    }
  };
  const save = (e: FormEvent) => {
    e.preventDefault();
    const assigneePatch = assignee.startsWith('user:')
      ? { assigneeId: assignee.slice(5) }
      : assignee.startsWith('text:')
        ? { assigneeName: assignee.slice(5) }
        : { assigneeId: null };
    return act(async () => {
      await api(`/boards/${data.board.id}/tasks/${task.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: t,
          description: desc,
          ...assigneePatch,
          topicId: topic || null,
          labelIds: labels,
          dueAt: due || null,
          estimatedMinutes: estimate ? Number(estimate) : null,
        }),
      });
      setEditing(false);
    });
  };
  return (
    <Modal
      opened
      onClose={requestClose}
      centered
      size={900}
      trapFocus={!childOpened}
      closeOnEscape={!childOpened && !busy && !commentBusy}
      closeOnClickOutside={!childOpened && !busy && !commentBusy}
      closeButtonProps={{
        'aria-label': 'Закрыть задачу',
        disabled: busy || commentBusy,
      }}
      title={
        <div>
          <span className="eyebrow">
            {task.archivedAt ? 'Архивная задача' : 'Задача'}
          </span>
          <h1 className="task-modal-heading">{task.title}</h1>
        </div>
      }
      overlayProps={{ backgroundOpacity: 0.55, blur: 2 }}
      classNames={{
        content: 'task-modal',
        body: 'task-modal-body',
        title: 'task-modal-title',
      }}
    >
      <Tabs
        value={taskTab}
        onChange={setTaskTab}
        keepMounted={false}
        className="task-tabs"
      >
        <div className="task-navigation">
          <Tabs.List>
            <Tabs.Tab value="details">Задача</Tabs.Tab>
            <Tabs.Tab value="history" leftSection={<HistoryIcon size={15} />}>
              История
            </Tabs.Tab>
          </Tabs.List>
          <Group justify="flex-end" gap="xs" className="task-modal-toolbar">
            <TaskAcknowledgementControl
              boardId={data.board.id}
              task={task}
              refresh={refresh}
              placement="modal"
            />
            <Menu position="bottom-end" withinPortal={false}>
              <Menu.Target>
                <ActionIcon
                  variant="subtle"
                  color="gray"
                  size="lg"
                  aria-label="Другие действия"
                  className="task-more-actions"
                >
                  <MoreHorizontal size={20} />
                </ActionIcon>
              </Menu.Target>
              <Menu.Dropdown>
                <Menu.Item
                  color="red"
                  leftSection={<Archive size={16} />}
                  disabled={busy}
                  onClick={() =>
                    void act(async () => {
                      await api(
                        `/boards/${data.board.id}/tasks/${task.id}/${task.archivedAt ? 'restore' : 'archive'}`,
                        { method: 'POST' },
                      );
                      close();
                    })
                  }
                >
                  {task.archivedAt
                    ? 'Восстановить задачу'
                    : 'Архивировать задачу'}
                </Menu.Item>
                {canDelete && (
                  <Menu.Item
                    color="red"
                    leftSection={<Trash2 size={16} />}
                    disabled={busy}
                    onClick={() => setConfirmDelete(true)}
                  >
                    Удалить задачу
                  </Menu.Item>
                )}
              </Menu.Dropdown>
            </Menu>
            <Button
              variant={editing ? 'default' : 'light'}
              leftSection={editing ? <X size={16} /> : <Pencil size={16} />}
              onClick={() => {
                if (!editing) {
                  setTaskTab('details');
                  setEditing(true);
                } else if (draftDirty) setDiscardAction('edit');
                else resetDraft();
              }}
              disabled={Boolean(task.archivedAt) || busy}
            >
              {editing ? 'Отменить редактирование' : 'Редактировать'}
            </Button>
          </Group>
        </div>
        <Tabs.Panel value="details" pt="lg" keepMounted>
          <div className="task-details">
            {!editing && <TaskOverview task={task} data={data} />}
            {editing && (
              <form className="task-form" onSubmit={save}>
                <TextInput
                  label="Название"
                  value={t}
                  onChange={(e) => setT(e.target.value)}
                  required
                  disabled={!editing}
                />
                <Textarea
                  label="Описание"
                  value={desc}
                  onChange={(e) => setDesc(e.target.value)}
                  placeholder="Опишите задачу"
                  autosize
                  minRows={5}
                  maxRows={12}
                  disabled={!editing}
                />
                <div className="property-grid">
                  <AssigneeCombobox
                    members={data.members ?? []}
                    value={assignee}
                    onChange={setAssignee}
                    disabled={!editing}
                  />
                  <Select
                    label="Тема"
                    comboboxProps={{ withinPortal: false }}
                    placeholder="Без темы"
                    clearable
                    searchable
                    value={topic || null}
                    onChange={(value) => setTopic(value ?? '')}
                    data={(data.topics ?? []).map((item) => ({
                      value: item.id,
                      label: item.name,
                    }))}
                    disabled={!editing}
                  />
                  <DateInput
                    label="Срок"
                    popoverProps={{ withinPortal: false }}
                    placeholder="Не указан"
                    dateParser={parseRussianDateInput}
                    value={due || null}
                    onChange={(value) => setDue(value ?? '')}
                    valueFormat="DD.MM.YYYY"
                    clearable
                    disabled={!editing}
                  />
                  <NumberInput
                    label="Оценка времени"
                    placeholder="В минутах"
                    min={1}
                    suffix=" мин"
                    value={estimate}
                    onChange={(value) => setEstimate(String(value))}
                    disabled={!editing}
                  />
                </div>
                <div className="labels-field">
                  <MultiSelect
                    label="Метки"
                    comboboxProps={{ withinPortal: false }}
                    placeholder="Выберите метки"
                    searchable
                    clearable
                    value={labels}
                    onChange={setLabels}
                    data={(data.labels ?? []).map((item) => ({
                      value: item.id,
                      label: item.name,
                    }))}
                    nothingFoundMessage="Метки не найдены"
                    disabled={!editing}
                  />
                  {canManage && editing && (
                    <Popover width={300} position="bottom-start" shadow="md">
                      <Popover.Target>
                        <Button
                          variant="subtle"
                          size="sm"
                          leftSection={<Plus size={15} />}
                        >
                          Создать метку
                        </Button>
                      </Popover.Target>
                      <Popover.Dropdown>
                        <Stack gap="sm">
                          <Text fw={650} size="sm">
                            Новая метка
                          </Text>
                          <TextInput
                            label="Название"
                            value={labelName}
                            onChange={(event) =>
                              setLabelName(event.target.value)
                            }
                          />
                          <ColorInput
                            label="Цвет"
                            value={labelColor}
                            onChange={setLabelColor}
                            format="hex"
                          />
                          <Button
                            disabled={!labelName.trim()}
                            onClick={() =>
                              void act(async () => {
                                const created = await api<{ label: Tag }>(
                                  `/boards/${data.board.id}/labels`,
                                  {
                                    method: 'POST',
                                    body: JSON.stringify({
                                      name: labelName.trim(),
                                      color: labelColor,
                                    }),
                                  },
                                );
                                setLabels((current) => [
                                  ...current,
                                  created.label.id,
                                ]);
                                setLabelName('');
                              })
                            }
                          >
                            Создать и выбрать
                          </Button>
                        </Stack>
                      </Popover.Dropdown>
                    </Popover>
                  )}
                </div>
                <Select
                  label="Колонка"
                  comboboxProps={{ withinPortal: false }}
                  value={move}
                  onChange={(value) => {
                    if (!value) return;
                    setMove(value);
                    if (value !== task.columnId)
                      void act(() =>
                        api(`/boards/${data.board.id}/tasks/${task.id}/move`, {
                          method: 'POST',
                          body: JSON.stringify({ columnId: value }),
                        }),
                      );
                  }}
                  data={data.columns.map((column) => ({
                    value: column.id,
                    label: column.name,
                  }))}
                  disabled={!editing}
                />
                <Group justify="space-between" className="task-actions">
                  {editing ? (
                    <Button type="submit" disabled={busy}>
                      Сохранить изменения
                    </Button>
                  ) : (
                    <span />
                  )}
                </Group>
              </form>
            )}
            <section className="files-section">
              <div className="section-heading">
                <div>
                  <h2>Файлы</h2>
                  <p>Скриншоты и документы до 10 МБ</p>
                </div>
              </div>
              <div className="file-list">
                {!task.attachments?.length && (
                  <p className="task-overview-empty">
                    Файлы пока не прикреплены.
                  </p>
                )}
                {task.attachments?.map((attachment) => {
                  const url = `/api/attachments/${attachment.id}`;
                  return (
                    <div className="file-row" key={attachment.id}>
                      {isImageAttachment(attachment) ? (
                        <button
                          type="button"
                          className="file-preview-trigger"
                          onClick={() => setPreviewAttachment(attachment)}
                          aria-label={`Предпросмотр ${attachment.fileName}`}
                        >
                          <Eye size={15} /> {attachment.fileName}
                        </button>
                      ) : (
                        <a href={url}>
                          <Paperclip size={15} /> {attachment.fileName}
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
              <FileInput
                aria-label="Прикрепить файл"
                placeholder="Выберите файл"
                leftSection={<FileUp size={16} />}
                disabled={busy || !!task.archivedAt}
                clearable
                onChange={(file) => {
                  if (file)
                    void act(() => {
                      const body = new FormData();
                      body.append('file', file);
                      return api(`/tasks/${task.id}/attachments`, {
                        method: 'POST',
                        body,
                      });
                    });
                }}
              />
            </section>
            <TaskComments
              boardId={data.board.id}
              taskId={task.id}
              archived={Boolean(task.archivedAt)}
              focusCommentId={focusCommentId}
              members={data.members ?? []}
              onDraftChange={setCommentDirty}
              onBusyChange={setCommentBusy}
            />
            <div className="task-time-section">
              <section className="timer-panel" aria-label="Учёт времени">
                <div>
                  <span>Затрачено</span>
                  <strong>{duration(task.timeSeconds)}</strong>
                </div>
                {task.activeTimer ? (
                  <Button
                    color="red"
                    leftSection={<Timer size={17} />}
                    disabled={busy}
                    onClick={() =>
                      void act(() =>
                        api(`/time-entries/${task.activeTimer!.id}/stop`, {
                          method: 'POST',
                        }),
                      )
                    }
                  >
                    Остановить таймер
                  </Button>
                ) : (
                  <Button
                    variant="light"
                    leftSection={<Timer size={17} />}
                    disabled={busy || !!task.archivedAt}
                    onClick={() =>
                      void act(() =>
                        api(`/tasks/${task.id}/timer/start`, {
                          method: 'POST',
                        }),
                      )
                    }
                  >
                    Запустить таймер
                  </Button>
                )}
              </section>
            </div>
            <details className="manual-time">
              <summary>Добавить время вручную</summary>
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  void act(async () => {
                    await api(`/tasks/${task.id}/time-entries/manual`, {
                      method: 'POST',
                      body: JSON.stringify({ minutes: Number(mins), workDate }),
                    });
                    setMins('');
                  });
                }}
              >
                <div className="manual-time-grid">
                  <NumberInput
                    label="Продолжительность"
                    min={1}
                    max={1440}
                    suffix=" мин"
                    value={mins}
                    onChange={(value) => setMins(String(value))}
                    required
                  />
                  <DateInput
                    label="Дата работы"
                    dateParser={parseRussianDateInput}
                    value={workDate}
                    onChange={(value) => setWorkDate(value ?? '')}
                    valueFormat="DD.MM.YYYY"
                    required
                  />
                  <Button type="submit" disabled={busy}>
                    Добавить время
                  </Button>
                </div>
              </form>
            </details>
            {error && <p role="alert">{error}</p>}
          </div>
        </Tabs.Panel>
        <Tabs.Panel value="history" pt="lg">
          <TaskHistory boardId={data.board.id} taskId={task.id} />
        </Tabs.Panel>
      </Tabs>
      <Modal
        opened={!!discardAction}
        onClose={() => setDiscardAction(null)}
        title="Отменить несохранённые изменения?"
        centered
      >
        <Stack>
          <Text>
            Несохранённые изменения
            {discardAction === 'close' ? ' и черновик комментария' : ''} будут
            потеряны.
          </Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setDiscardAction(null)}>
              Продолжить работу
            </Button>
            <Button
              color="red"
              onClick={() => {
                const action = discardAction;
                setDiscardAction(null);
                if (action === 'close') close();
                else resetDraft();
              }}
            >
              Отбросить изменения
            </Button>
          </Group>
        </Stack>
      </Modal>
      <Modal
        opened={confirmDelete}
        onClose={() => {
          if (!busy) setConfirmDelete(false);
        }}
        closeOnEscape={!busy}
        closeOnClickOutside={!busy}
        closeButtonProps={{ disabled: busy }}
        title="Удалить задачу?"
        centered
      >
        <Stack>
          <Text>
            Задача «{task.title}», её комментарии, файлы и учёт времени будут
            удалены без возможности восстановления.
          </Text>
          <Group justify="flex-end">
            <Button
              variant="default"
              disabled={busy}
              onClick={() => setConfirmDelete(false)}
            >
              Отмена
            </Button>
            <Button
              color="red"
              loading={busy}
              onClick={() =>
                void act(async () => {
                  await api(`/boards/${data.board.id}/tasks/${task.id}`, {
                    method: 'DELETE',
                  });
                  setConfirmDelete(false);
                  close();
                })
              }
            >
              Удалить навсегда
            </Button>
          </Group>
        </Stack>
      </Modal>
      <Modal
        opened={!!previewAttachment}
        onClose={() => setPreviewAttachment(null)}
        title={
          previewAttachment
            ? `Предпросмотр: ${previewAttachment.fileName}`
            : 'Предпросмотр изображения'
        }
        centered
        size="xl"
      >
        {previewAttachment && (
          <div className="attachment-preview">
            <img
              className="attachment-preview-image"
              src={`/api/attachments/${previewAttachment.id}`}
              alt={previewAttachment.fileName}
            />
            <Button
              component="a"
              href={`/api/attachments/${previewAttachment.id}`}
              leftSection={<Download size={16} />}
            >
              Скачать оригинал
            </Button>
          </div>
        )}
      </Modal>
    </Modal>
  );
}
function TimeView({ data, close }: { data: Payload; close: () => void }) {
  const [from, setFrom] = useState(''),
    [to, setTo] = useState(''),
    [fromCalendarOpened, setFromCalendarOpened] = useState(false),
    [toCalendarOpened, setToCalendarOpened] = useState(false),
    [person, setPerson] = useState(''),
    [topic, setTopic] = useState(''),
    [taskFilter, setTaskFilter] = useState('');
  const q = useQuery<{
    entries: {
      id: string;
      taskId: string;
      userId: string;
      startedAt: string;
      stoppedAt: string | null;
    }[];
  }>({
    queryKey: ['time', data.board.id],
    queryFn: () => api(`/boards/${data.board.id}/time-entries`),
  });
  const tasks = data.columns.flatMap((column) => column.tasks);
  const entries =
    q.data?.entries.filter((entry) => {
      const task = tasks.find((item) => item.id === entry.taskId);
      return (
        (!from || entry.startedAt.slice(0, 10) >= from) &&
        (!to || entry.startedAt.slice(0, 10) <= to) &&
        (!person || entry.userId === person) &&
        (!topic || task?.topicId === topic) &&
        (!taskFilter || entry.taskId === taskFilter)
      );
    }) ?? [];
  return (
    <MantineDrawer
      opened
      onClose={close}
      position="right"
      size={620}
      title={
        <div>
          <span className="eyebrow">Доска «{data.board.name}»</span>
          <strong>Учёт времени</strong>
        </div>
      }
      classNames={{ content: 'task-drawer', body: 'task-drawer-body' }}
    >
      <div className="time-filters">
        <DateInput
          label="Дата от"
          dateParser={parseRussianDateInput}
          value={from || null}
          onChange={(value) => {
            setFrom(value ?? '');
            if (value) setFromCalendarOpened(false);
          }}
          onFocus={() => setFromCalendarOpened(true)}
          onClick={() => setFromCalendarOpened(true)}
          onBlur={() => setFromCalendarOpened(false)}
          popoverProps={{
            opened: fromCalendarOpened,
            onChange: setFromCalendarOpened,
          }}
          valueFormat="DD.MM.YYYY"
          clearable
        />
        <DateInput
          label="Дата до"
          dateParser={parseRussianDateInput}
          value={to || null}
          onChange={(value) => {
            setTo(value ?? '');
            if (value) setToCalendarOpened(false);
          }}
          onFocus={() => setToCalendarOpened(true)}
          onClick={() => setToCalendarOpened(true)}
          onBlur={() => setToCalendarOpened(false)}
          popoverProps={{
            opened: toCalendarOpened,
            onChange: setToCalendarOpened,
          }}
          valueFormat="DD.MM.YYYY"
          clearable
        />
        <Select
          label="Пользователь"
          placeholder="Все пользователи"
          clearable
          searchable
          value={person || null}
          onChange={(value) => setPerson(value ?? '')}
          data={(data.members ?? []).map((member) => ({
            value: member.id,
            label: personOptionLabel(member),
          }))}
        />
        <Select
          label="Тема"
          placeholder="Все темы"
          clearable
          value={topic || null}
          onChange={(value) => setTopic(value ?? '')}
          data={(data.topics ?? []).map((item) => ({
            value: item.id,
            label: item.name,
          }))}
        />
        <Select
          className="time-task-filter"
          label="Задача"
          placeholder="Все задачи"
          clearable
          searchable
          value={taskFilter || null}
          onChange={(value) => setTaskFilter(value ?? '')}
          data={tasks.map((item) => ({ value: item.id, label: item.title }))}
        />
      </div>
      <div className="time-list">
        {q.isLoading && <Text c="dimmed">Загрузка…</Text>}
        {!q.isLoading && entries.length === 0 && (
          <div className="empty-state">
            <Clock3 size={22} />
            <span>За выбранный период записей нет</span>
          </div>
        )}
        {entries.map((entry) => {
          const task = tasks.find((item) => item.id === entry.taskId);
          const member = data.members?.find((item) => item.id === entry.userId);
          return (
            <div className="time-entry" key={entry.id}>
              <div>
                <strong>{task?.title ?? 'Задача'}</strong>
                <span>{personLabel(member)}</span>
              </div>
              <div>
                <strong>
                  {entry.stoppedAt
                    ? duration(
                        (new Date(entry.stoppedAt).getTime() -
                          new Date(entry.startedAt).getTime()) /
                          1000,
                      )
                    : 'Таймер запущен'}
                </strong>
                <span>{date(entry.startedAt)}</span>
              </div>
            </div>
          );
        })}
      </div>
    </MantineDrawer>
  );
}
function SortableSettingsColumn({
  column,
  index,
  disabled,
  children,
}: {
  column: Column;
  index: number;
  disabled: boolean;
  children: ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: column.id, disabled });
  return (
    <div
      ref={setNodeRef}
      className={`settings-column-item${column.isCompletion ? ' is-completion' : ''}${column.isBacklog ? ' is-backlog' : ''}${isDragging ? ' is-dragging' : ''}`}
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      <div className="settings-column-order">
        <ActionIcon
          ref={setActivatorNodeRef}
          variant="subtle"
          color="gray"
          size="lg"
          aria-label={`Изменить позицию колонки ${column.name}. Сейчас ${index + 1}`}
          title="Перетащите или используйте клавиатуру"
          {...attributes}
          {...listeners}
        >
          <GripVertical size={18} />
        </ActionIcon>
        <span aria-label={`Позиция ${index + 1}`}>{index + 1}</span>
      </div>
      <div className="settings-column-content">{children}</div>
    </div>
  );
}
function Settings({
  data,
  currentUser,
  departments,
  close,
  refresh,
  refreshNavigation,
  archiveBoard,
}: {
  data: Payload;
  currentUser: User;
  departments: Department[];
  close: () => void;
  refresh: () => Promise<unknown>;
  refreshNavigation: () => Promise<unknown>;
  archiveBoard: () => Promise<void>;
}) {
  const archivedColumns = useQuery<{ columns: ArchivedColumn[] }>({
      queryKey: ['archived-columns', data.board.id],
      queryFn: () => api(`/boards/${data.board.id}/columns/archived`),
    }),
    directory = useQuery<{ users: AdminUser[] }>({
      queryKey: ['admin-users', 'active'],
      queryFn: () => api('/admin/users?status=active'),
      enabled: isGlobalAdmin(currentUser.role),
    }),
    [boardName, setBoardName] = useState(data.board.name),
    [boardDepartment, setBoardDepartment] = useState(
      data.board.departmentId ?? '',
    ),
    [memberUserId, setMemberUserId] = useState(''),
    [columnName, setColumnName] = useState(''),
    [topicName, setTopicName] = useState(''),
    [topicColor, setTopicColor] = useState('#64748b'),
    [labelName, setLabelName] = useState(''),
    [labelColor, setLabelColor] = useState('#2563eb'),
    [pendingColumnArchive, setPendingColumnArchive] = useState<string | null>(
      null,
    ),
    [pendingBoardArchive, setPendingBoardArchive] = useState(false),
    [orderedColumns, setOrderedColumns] = useState(data.columns),
    [columnOrderBusy, setColumnOrderBusy] = useState(false),
    [error, setError] = useState(''),
    columnSensors = useSensors(
      useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
      useSensor(TouchSensor, {
        activationConstraint: { delay: 180, tolerance: 6 },
      }),
      useSensor(KeyboardSensor, {
        coordinateGetter: sortableKeyboardCoordinates,
      }),
    );
  useEffect(() => setOrderedColumns(data.columns), [data.columns]);
  const returnToSettingsArchive = (columnId: string) =>
    window.requestAnimationFrame(() =>
      document.getElementById(`settings-archive-${columnId}`)?.focus(),
    );
  const run = async (f: () => Promise<unknown>) => {
    try {
      setError('');
      await f();
      await refresh();
      return true;
    } catch (e) {
      setError(err(e));
      return false;
    }
  };
  const reorderColumns = async (event: DragEndEvent) => {
    if (!event.over || event.active.id === event.over.id || columnOrderBusy)
      return;
    const from = orderedColumns.findIndex(
        (column) => column.id === event.active.id,
      ),
      to = orderedColumns.findIndex((column) => column.id === event.over?.id);
    if (from < 0 || to < 0) return;
    const next = arrayMove(orderedColumns, from, to);
    setOrderedColumns(next);
    setColumnOrderBusy(true);
    const saved = await run(() =>
      api(`/boards/${data.board.id}/columns/order`, {
        method: 'PUT',
        body: JSON.stringify({
          columnIds: next.map((column) => column.id),
        }),
      }),
    );
    if (!saved) setOrderedColumns(data.columns);
    setColumnOrderBusy(false);
  };
  return (
    <MantineDrawer
      opened
      onClose={close}
      position="right"
      size={660}
      title={
        <div>
          <span className="eyebrow">{data.board.name}</span>
          <strong>Настроить доску</strong>
        </div>
      }
      classNames={{ content: 'task-drawer', body: 'task-drawer-body' }}
    >
      <Tabs defaultValue="general" keepMounted={false}>
        <Tabs.List className="settings-tabs">
          <Tabs.Tab value="general">Общие</Tabs.Tab>
          <Tabs.Tab value="columns">Колонки</Tabs.Tab>
          <Tabs.Tab value="taxonomy">Темы и метки</Tabs.Tab>
          {isGlobalAdmin(currentUser.role) && (
            <Tabs.Tab value="members">Доступ</Tabs.Tab>
          )}
        </Tabs.List>

        <Tabs.Panel value="general" pt="lg">
          <Stack gap="lg">
            <form
              className="settings-form"
              onSubmit={(event) => {
                event.preventDefault();
                void run(async () => {
                  await api(`/boards/${data.board.id}`, {
                    method: 'PATCH',
                    body: JSON.stringify({ name: boardName.trim() }),
                  });
                  await refreshNavigation();
                });
              }}
            >
              <TextInput
                label="Название доски"
                value={boardName}
                onChange={(event) => setBoardName(event.target.value)}
                required
              />
              <Button type="submit">Сохранить название</Button>
            </form>
            <form
              className="settings-form"
              onSubmit={(event) => {
                event.preventDefault();
                if (!boardDepartment) return;
                void run(async () => {
                  await api(`/boards/${data.board.id}`, {
                    method: 'PATCH',
                    body: JSON.stringify({ departmentId: boardDepartment }),
                  });
                  await refreshNavigation();
                });
              }}
            >
              <Select
                label="Отдел"
                value={boardDepartment || null}
                onChange={(value) => setBoardDepartment(value ?? '')}
                data={departments
                  .filter(
                    (department) =>
                      department.id === data.board.departmentId ||
                      department.canManage !== false,
                  )
                  .map((department) => ({
                    value: department.id,
                    label: department.name,
                  }))}
                required
              />
              <Button
                type="submit"
                disabled={
                  !boardDepartment ||
                  boardDepartment === data.board.departmentId
                }
              >
                Сменить отдел
              </Button>
            </form>
            <section className="danger-zone">
              <div>
                <h3>Архивировать доску</h3>
                <p>Доска исчезнет из рабочего списка, но данные сохранятся.</p>
              </div>
              {!pendingBoardArchive ? (
                <Button
                  color="red"
                  variant="light"
                  leftSection={<Archive size={16} />}
                  onClick={() => setPendingBoardArchive(true)}
                >
                  Архивировать доску
                </Button>
              ) : (
                <div
                  className="settings-column-confirm"
                  role="alertdialog"
                  aria-labelledby="archive-board-title"
                >
                  <strong id="archive-board-title">
                    Архивировать «{data.board.name}»?
                  </strong>
                  <Group gap="xs">
                    <Button
                      autoFocus
                      size="compact-sm"
                      variant="subtle"
                      color="gray"
                      onClick={() => setPendingBoardArchive(false)}
                    >
                      Отмена
                    </Button>
                    <Button
                      size="compact-sm"
                      color="red"
                      onClick={() =>
                        void archiveBoard().catch((reason) =>
                          setError(err(reason)),
                        )
                      }
                    >
                      Архивировать
                    </Button>
                  </Group>
                </div>
              )}
            </section>
          </Stack>
        </Tabs.Panel>

        <Tabs.Panel value="columns" pt="lg">
          <Stack gap="md">
            <div className="section-heading">
              <div>
                <h2>Колонки</h2>
                <p>Этапы рабочего процесса слева направо</p>
              </div>
            </div>
            <div className="settings-workflow-note">
              <GripVertical size={20} aria-hidden="true" />
              <div>
                <strong>Порядок этапов</strong>
                <span>
                  Перетащите строки за маркер. Номер соответствует расположению
                  колонки на доске.
                </span>
              </div>
            </div>
            <DndContext
              sensors={columnSensors}
              collisionDetection={closestCorners}
              onDragEnd={(event) => void reorderColumns(event)}
            >
              <SortableContext
                items={orderedColumns.map((column) => column.id)}
                strategy={verticalListSortingStrategy}
              >
                <div className="settings-columns-list">
                  {orderedColumns.map((column, index) => {
                    const hasTasks = column.tasks.some(
                      (task) => !task.archivedAt,
                    );
                    return (
                      <SortableSettingsColumn
                        column={column}
                        index={index}
                        disabled={columnOrderBusy}
                        key={column.id}
                      >
                        <form
                          className="settings-row"
                          onSubmit={(event) => {
                            event.preventDefault();
                            const name = String(
                              new FormData(event.currentTarget).get('name') ??
                                '',
                            ).trim();
                            if (name)
                              void run(() =>
                                api(
                                  `/boards/${data.board.id}/columns/${column.id}`,
                                  {
                                    method: 'PATCH',
                                    body: JSON.stringify({ name }),
                                  },
                                ),
                              );
                          }}
                        >
                          <TextInput
                            name="name"
                            aria-label={`Название колонки ${column.name}`}
                            defaultValue={column.name}
                          />
                          <ActionIcon
                            type="submit"
                            variant="light"
                            color="blue"
                            size="lg"
                            aria-label={`Сохранить колонку ${column.name}`}
                          >
                            <Check size={17} />
                          </ActionIcon>
                          <ActionIcon
                            id={`settings-archive-${column.id}`}
                            type="button"
                            variant="subtle"
                            color="red"
                            size="lg"
                            disabled={
                              hasTasks ||
                              column.isCompletion ||
                              column.isBacklog
                            }
                            title={
                              column.isBacklog
                                ? 'Беклог нельзя убрать с доски'
                                : column.isCompletion
                                  ? 'Сначала выберите другой этап завершения'
                                  : hasTasks
                                    ? 'Сначала переместите задачи'
                                    : 'Архивировать колонку'
                            }
                            aria-label={`Архивировать колонку ${column.name}`}
                            onClick={() => setPendingColumnArchive(column.id)}
                          >
                            <Archive size={17} />
                          </ActionIcon>
                        </form>
                        <Radio
                          className="completion-column-choice"
                          checked={column.isCompletion}
                          disabled={column.isBacklog}
                          label={
                            column.isBacklog
                              ? 'Обязательный беклог'
                              : column.isCompletion
                                ? 'Этап завершения · +10 баллов'
                                : 'Считать задачу выполненной на этом этапе'
                          }
                          description={
                            column.isCompletion
                              ? 'Первое попадание задачи сюда приносит исполнителю 10 баллов.'
                              : undefined
                          }
                          onChange={() => {
                            if (column.isCompletion || column.isBacklog) return;
                            void run(() =>
                              api(
                                `/boards/${data.board.id}/columns/completion`,
                                {
                                  method: 'PUT',
                                  body: JSON.stringify({
                                    columnId: column.id,
                                  }),
                                },
                              ),
                            );
                          }}
                        />
                        {column.isBacklog && (
                          <Text size="xs" c="dimmed">
                            Обязательная колонка. Её нельзя архивировать, а
                            новые задачи без колонки попадают сюда.
                          </Text>
                        )}
                        {hasTasks &&
                          !column.isCompletion &&
                          !column.isBacklog && (
                            <Text size="xs" c="dimmed">
                              Чтобы архивировать колонку, сначала переместите
                              задачи
                            </Text>
                          )}
                        {pendingColumnArchive === column.id && (
                          <div
                            className="settings-column-confirm"
                            role="alertdialog"
                            aria-labelledby={`settings-archive-title-${column.id}`}
                          >
                            <strong id={`settings-archive-title-${column.id}`}>
                              Архивировать пустую колонку «{column.name}»?
                            </strong>
                            <Group gap="xs">
                              <Button
                                size="compact-sm"
                                color="red"
                                variant="light"
                                onClick={() =>
                                  void run(async () => {
                                    await api(
                                      `/boards/${data.board.id}/columns/${column.id}/archive`,
                                      { method: 'POST' },
                                    );
                                    setPendingColumnArchive(null);
                                    await archivedColumns.refetch();
                                  })
                                }
                              >
                                Архивировать
                              </Button>
                              <Button
                                autoFocus
                                size="compact-sm"
                                variant="subtle"
                                color="gray"
                                onClick={() => {
                                  setPendingColumnArchive(null);
                                  returnToSettingsArchive(column.id);
                                }}
                              >
                                Отмена
                              </Button>
                            </Group>
                          </div>
                        )}
                      </SortableSettingsColumn>
                    );
                  })}
                </div>
              </SortableContext>
            </DndContext>
            <form
              className="settings-create-row"
              onSubmit={(event) => {
                event.preventDefault();
                void run(async () => {
                  await api(`/boards/${data.board.id}/columns`, {
                    method: 'POST',
                    body: JSON.stringify({ name: columnName.trim() }),
                  });
                  setColumnName('');
                });
              }}
            >
              <TextInput
                label="Новая колонка"
                placeholder="Например, На проверке"
                value={columnName}
                onChange={(event) => setColumnName(event.target.value)}
                required
              />
              <Button type="submit" leftSection={<Plus size={16} />}>
                Создать колонку
              </Button>
            </form>
            <section className="archived-columns">
              <div className="section-heading">
                <div>
                  <h3>Архив колонок</h3>
                  <p>Восстановленная колонка появится справа на доске</p>
                </div>
              </div>
              {archivedColumns.isLoading && (
                <Text size="sm" c="dimmed">
                  Загружаем архив…
                </Text>
              )}
              {archivedColumns.isError && (
                <Text size="sm" c="red" role="alert">
                  Не удалось загрузить архив колонок
                </Text>
              )}
              {archivedColumns.data?.columns.length === 0 && (
                <Text size="sm" c="dimmed">
                  Архивных колонок нет
                </Text>
              )}
              {archivedColumns.data?.columns.map((column) => (
                <div className="archived-column-row" key={column.id}>
                  <div>
                    <strong>{column.name}</strong>
                    <span>Архивирована {date(column.archivedAt)}</span>
                  </div>
                  <Button
                    variant="light"
                    onClick={() =>
                      void run(async () => {
                        await api(
                          `/boards/${data.board.id}/columns/${column.id}/restore`,
                          { method: 'POST' },
                        );
                        await archivedColumns.refetch();
                      })
                    }
                  >
                    Восстановить
                  </Button>
                </div>
              ))}
            </section>
          </Stack>
        </Tabs.Panel>

        <Tabs.Panel value="taxonomy" pt="lg">
          <div className="taxonomy-grid">
            <section>
              <div className="section-heading">
                <div>
                  <h2>Темы</h2>
                  <p>Одна основная категория задачи</p>
                </div>
              </div>
              <div className="taxonomy-list">
                {(data.topics ?? []).map((item) => (
                  <Badge
                    key={item.id}
                    variant="light"
                    color={item.color ?? 'gray'}
                  >
                    {item.name}
                  </Badge>
                ))}
              </div>
              <form
                className="taxonomy-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  void run(async () => {
                    await api(`/boards/${data.board.id}/topics`, {
                      method: 'POST',
                      body: JSON.stringify({
                        name: topicName.trim(),
                        color: topicColor,
                      }),
                    });
                    setTopicName('');
                  });
                }}
              >
                <TextInput
                  label="Название темы"
                  value={topicName}
                  onChange={(event) => setTopicName(event.target.value)}
                  required
                />
                <ColorInput
                  label="Цвет"
                  value={topicColor}
                  onChange={setTopicColor}
                  format="hex"
                />
                <Button type="submit" leftSection={<Plus size={16} />}>
                  Создать тему
                </Button>
              </form>
            </section>
            <section>
              <div className="section-heading">
                <div>
                  <h2>Метки</h2>
                  <p>Дополнительные признаки задачи</p>
                </div>
              </div>
              <div className="taxonomy-list">
                {(data.labels ?? []).map((item) => (
                  <Badge
                    key={item.id}
                    variant="dot"
                    color={item.color ?? 'gray'}
                  >
                    {item.name}
                  </Badge>
                ))}
              </div>
              <form
                className="taxonomy-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  void run(async () => {
                    await api(`/boards/${data.board.id}/labels`, {
                      method: 'POST',
                      body: JSON.stringify({
                        name: labelName.trim(),
                        color: labelColor,
                      }),
                    });
                    setLabelName('');
                  });
                }}
              >
                <TextInput
                  label="Название метки"
                  value={labelName}
                  onChange={(event) => setLabelName(event.target.value)}
                  required
                />
                <ColorInput
                  label="Цвет"
                  value={labelColor}
                  onChange={setLabelColor}
                  format="hex"
                />
                <Button type="submit" leftSection={<Plus size={16} />}>
                  Создать метку
                </Button>
              </form>
            </section>
          </div>
        </Tabs.Panel>

        {isGlobalAdmin(currentUser.role) && (
          <Tabs.Panel value="members" pt="lg">
            <Stack gap="md">
              <div className="section-heading">
                <div>
                  <h2>Доступ к доске</h2>
                  <p>Участники видят задачи и могут работать с доской</p>
                </div>
              </div>
              <form
                className="settings-form member-create-form"
                onSubmit={async (event) => {
                  event.preventDefault();
                  if (!memberUserId) return;
                  const succeeded = await run(() =>
                    api(`/boards/${data.board.id}/members`, {
                      method: 'POST',
                      body: JSON.stringify({
                        userId: memberUserId,
                      }),
                    }),
                  );
                  if (succeeded) setMemberUserId('');
                }}
              >
                <Select
                  label="Добавить пользователя"
                  placeholder="Выберите из активных пользователей"
                  searchable
                  value={memberUserId || null}
                  onChange={(value) => setMemberUserId(value ?? '')}
                  data={(directory.data?.users ?? [])
                    .filter(
                      (candidate) =>
                        candidate.role === 'user' &&
                        !(data.members ?? []).some(
                          (member) => member.id === candidate.id,
                        ),
                    )
                    .map((candidate) => ({
                      value: candidate.id,
                      label: personOptionLabel(candidate),
                    }))}
                  nothingFoundMessage="Все пользователи уже добавлены"
                  required
                />
                <Button type="submit" disabled={!memberUserId}>
                  Добавить на доску
                </Button>
                {directory.isError && (
                  <Text c="red" size="sm" role="alert">
                    Не удалось загрузить список пользователей
                  </Text>
                )}
              </form>
              {(data.members ?? []).map((member) => {
                const source = member.accessSource ?? 'board';
                const canRemoveDirect = source === 'board' || source === 'both';
                return (
                  <div className="member-row" key={member.id}>
                    <div>
                      <strong>{personLabel(member)}</strong>
                      <span>
                        {member.accountRole
                          ? roleLabel[member.accountRole]
                          : 'Пользователь'}
                        {' · '}
                        {accessSourceLabel[source]}
                        {member.archivedAt ? ' · отключён' : ''}
                      </span>
                    </div>
                    {canRemoveDirect ? (
                      <Button
                        variant="subtle"
                        color="red"
                        onClick={() =>
                          void run(() =>
                            api(
                              `/boards/${data.board.id}/members/${member.id}`,
                              {
                                method: 'DELETE',
                              },
                            ),
                          )
                        }
                      >
                        Убрать доступ
                      </Button>
                    ) : (
                      <Badge variant="light" color="gray">
                        Без прямого доступа
                      </Badge>
                    )}
                  </div>
                );
              })}
            </Stack>
          </Tabs.Panel>
        )}
      </Tabs>
      {error && <p role="alert">{error}</p>}
    </MantineDrawer>
  );
}
function CreateDepartmentPopover({
  afterCreate,
}: {
  afterCreate: (department: Department) => Promise<void>;
}) {
  const [opened, setOpened] = useState(false),
    [name, setName] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  return (
    <Popover
      opened={opened}
      onChange={setOpened}
      width={280}
      position="bottom-start"
      shadow="md"
    >
      <Popover.Target>
        <Button
          variant="subtle"
          color="gray"
          leftSection={<Plus size={16} />}
          onClick={() => setOpened((value) => !value)}
        >
          Создать отдел
        </Button>
      </Popover.Target>
      <Popover.Dropdown>
        <form
          className="sidebar-create-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (!name.trim()) return;
            setBusy(true);
            setError('');
            void api<{ department: Department }>('/departments', {
              method: 'POST',
              body: JSON.stringify({ name: name.trim() }),
            })
              .then(async ({ department }) => {
                await afterCreate(department);
                setName('');
                setOpened(false);
              })
              .catch((reason) => setError(err(reason)))
              .finally(() => setBusy(false));
          }}
        >
          <TextInput
            label="Название нового отдела"
            value={name}
            onChange={(event) => setName(event.currentTarget.value)}
            autoFocus
            required
          />
          <Button type="submit" loading={busy} disabled={!name.trim()}>
            Создать отдел
          </Button>
          {error && (
            <Text role="alert" c="red" size="sm">
              {error}
            </Text>
          )}
        </form>
      </Popover.Dropdown>
    </Popover>
  );
}
function RenameDepartmentPopover({
  department,
  afterUpdate,
  afterDelete,
}: {
  department: Department;
  afterUpdate: () => Promise<unknown>;
  afterDelete: (department: Department) => Promise<unknown>;
}) {
  const [opened, setOpened] = useState(false),
    [name, setName] = useState(department.name),
    [confirmDelete, setConfirmDelete] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  useEffect(() => {
    if (!opened) {
      setName(department.name);
      setConfirmDelete(false);
      setError('');
    }
  }, [department.name, opened]);
  return (
    <Popover
      opened={opened}
      onChange={setOpened}
      width={280}
      position="bottom-start"
      shadow="md"
    >
      <Popover.Target>
        <ActionIcon
          variant="subtle"
          color="gray"
          size="sm"
          aria-label={`Действия отдела ${department.name}`}
          onClick={() => setOpened((value) => !value)}
        >
          <MoreHorizontal size={16} />
        </ActionIcon>
      </Popover.Target>
      <Popover.Dropdown>
        <form
          className="sidebar-create-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (!name.trim()) return;
            setBusy(true);
            setError('');
            void api(`/departments/${department.id}`, {
              method: 'PATCH',
              body: JSON.stringify({ name: name.trim() }),
            })
              .then(async () => {
                await afterUpdate();
                setOpened(false);
              })
              .catch((reason) => setError(err(reason)))
              .finally(() => setBusy(false));
          }}
        >
          <TextInput
            label="Новое название отдела"
            value={name}
            onChange={(event) => setName(event.currentTarget.value)}
            autoFocus
            required
          />
          <Button type="submit" loading={busy} disabled={!name.trim()}>
            Сохранить отдел
          </Button>
          {!confirmDelete ? (
            <Button
              type="button"
              variant="subtle"
              color="red"
              leftSection={<Trash2 size={15} />}
              onClick={() => setConfirmDelete(true)}
            >
              Удалить отдел
            </Button>
          ) : (
            <div
              className="user-action-panel"
              role="alertdialog"
              aria-labelledby={`delete-department-${department.id}`}
            >
              <strong id={`delete-department-${department.id}`}>
                Удалить отдел «{department.name}»?
              </strong>
              <Text size="xs" c="dimmed">
                Удалить можно только отдел без активных и архивных досок.
              </Text>
              <Group gap="xs" justify="flex-end">
                <Button
                  type="button"
                  size="compact-sm"
                  variant="subtle"
                  color="gray"
                  autoFocus
                  onClick={() => setConfirmDelete(false)}
                >
                  Отмена
                </Button>
                <Button
                  type="button"
                  size="compact-sm"
                  color="red"
                  loading={busy}
                  onClick={() => {
                    setBusy(true);
                    setError('');
                    void api(`/departments/${department.id}`, {
                      method: 'DELETE',
                    })
                      .then(async () => {
                        await afterDelete(department);
                        setOpened(false);
                      })
                      .catch((reason) => setError(err(reason)))
                      .finally(() => setBusy(false));
                  }}
                >
                  Удалить
                </Button>
              </Group>
            </div>
          )}
          {error && (
            <Text role="alert" c="red" size="sm">
              {error}
            </Text>
          )}
        </form>
      </Popover.Dropdown>
    </Popover>
  );
}
function CreateBoardPopover({
  departments,
  initialDepartmentId,
  afterCreate,
}: {
  departments: Department[];
  initialDepartmentId?: string | null;
  afterCreate: (board: Board) => Promise<void>;
}) {
  const [opened, setOpened] = useState(false),
    [name, setName] = useState(''),
    [departmentId, setDepartmentId] = useState(
      initialDepartmentId ?? departments[0]?.id ?? '',
    ),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  useEffect(() => {
    if (!departments.some((department) => department.id === departmentId))
      setDepartmentId(initialDepartmentId ?? departments[0]?.id ?? '');
  }, [departmentId, departments, initialDepartmentId]);
  return (
    <Popover
      opened={opened}
      onChange={setOpened}
      width={300}
      position="bottom-start"
      shadow="md"
    >
      <Popover.Target>
        <Button
          leftSection={<Plus size={16} />}
          onClick={() => setOpened((value) => !value)}
          disabled={departments.length === 0}
          title={departments.length ? undefined : 'Сначала создайте отдел'}
        >
          Создать доску
        </Button>
      </Popover.Target>
      <Popover.Dropdown>
        <form
          className="sidebar-create-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (!name.trim() || !departmentId) return;
            setBusy(true);
            setError('');
            void api<{ board: Board }>('/boards', {
              method: 'POST',
              body: JSON.stringify({
                name: name.trim(),
                departmentId,
              }),
            })
              .then(async ({ board }) => {
                await afterCreate(board);
                setName('');
                setOpened(false);
              })
              .catch((reason) => setError(err(reason)))
              .finally(() => setBusy(false));
          }}
        >
          <TextInput
            label="Название новой доски"
            value={name}
            onChange={(event) => setName(event.currentTarget.value)}
            autoFocus
            required
          />
          <Select
            label="Отдел"
            value={departmentId || null}
            comboboxProps={{ withinPortal: false }}
            onChange={(value) => setDepartmentId(value ?? '')}
            data={departments.map((department) => ({
              value: department.id,
              label: department.name,
            }))}
            required
          />
          <Button
            type="submit"
            loading={busy}
            disabled={!name.trim() || !departmentId}
          >
            Создать доску
          </Button>
          {error && (
            <Text role="alert" c="red" size="sm">
              {error}
            </Text>
          )}
        </form>
      </Popover.Dropdown>
    </Popover>
  );
}
type BoardGroup = {
  id: string;
  name: string;
  canManage?: boolean;
  boards: Board[];
};
function SidebarContent({
  groups,
  departments,
  selected,
  expanded,
  loading,
  error,
  selectBoard,
  toggleDepartment,
  retry,
  boardCreated,
  departmentCreated,
  departmentsChanged,
  departmentDeleted,
}: {
  groups: BoardGroup[];
  departments: Department[];
  selected: Board | null;
  expanded: Set<string>;
  loading: boolean;
  error: boolean;
  selectBoard: (board: Board) => void;
  toggleDepartment: (id: string) => void;
  retry: () => Promise<unknown>;
  boardCreated: (board: Board) => Promise<void>;
  departmentCreated: (department: Department) => Promise<void>;
  departmentsChanged: () => Promise<unknown>;
  departmentDeleted: (department: Department) => Promise<unknown>;
}) {
  const boardCount = groups.reduce(
    (total, group) => total + group.boards.length,
    0,
  );
  return (
    <div className="sidebar-content">
      <div className="aside-heading">
        <h2>Доски</h2>
        <span>{boardCount}</span>
      </div>
      {loading && groups.length === 0 && (
        <div className="sidebar-state" role="status" aria-live="polite">
          <span className="visually-hidden">Загружаем доски</span>
          <Skeleton height={32} radius="sm" />
          <Skeleton height={32} radius="sm" />
          <Skeleton height={32} radius="sm" />
        </div>
      )}
      {error && (
        <div className="sidebar-error" role="alert">
          <span>Не удалось загрузить доски</span>
          <Button
            variant="subtle"
            size="compact-sm"
            leftSection={<RefreshCw size={14} />}
            onClick={() => void retry()}
          >
            Повторить
          </Button>
        </div>
      )}
      {!loading && !error && boardCount === 0 && (
        <div className="sidebar-empty">Досок пока нет</div>
      )}
      {groups.length > 0 && (
        <nav aria-label="Доски по отделам">
          {groups.map((group) => {
            const isExpanded = expanded.has(group.id),
              panelId = `department-boards-${group.id}`;
            return (
              <section
                className="department-section"
                data-testid="department-section"
                key={group.id}
              >
                <div className="department-header">
                  <button
                    type="button"
                    className="department-toggle"
                    aria-expanded={isExpanded}
                    aria-controls={panelId}
                    aria-label={`${isExpanded ? 'Свернуть' : 'Развернуть'} отдел ${group.name}`}
                    onClick={() => toggleDepartment(group.id)}
                  >
                    {isExpanded ? (
                      <ChevronDown size={15} aria-hidden="true" />
                    ) : (
                      <ChevronRight size={15} aria-hidden="true" />
                    )}
                    <strong>{group.name}</strong>
                    <span>{group.boards.length}</span>
                  </button>
                  {group.id !== 'ungrouped' && group.canManage !== false && (
                    <RenameDepartmentPopover
                      department={{
                        id: group.id,
                        name: group.name,
                        canManage: group.canManage,
                      }}
                      afterUpdate={departmentsChanged}
                      afterDelete={departmentDeleted}
                    />
                  )}
                </div>
                <div id={panelId} hidden={!isExpanded}>
                  {group.boards.length === 0 ? (
                    <p className="department-empty">Нет доступных досок</p>
                  ) : (
                    <ul className="department-boards">
                      {group.boards.map((board) => (
                        <li key={board.id}>
                          <button
                            type="button"
                            className={
                              selected?.id === board.id ? 'selected' : ''
                            }
                            aria-current={
                              selected?.id === board.id ? 'page' : undefined
                            }
                            onClick={() => selectBoard(board)}
                            title={board.name}
                          >
                            <Columns3 size={15} aria-hidden="true" />
                            <span>{board.name}</span>
                            {!!board.newTaskCount && (
                              <span
                                className="board-new-tasks"
                                aria-label={`Новые задачи: ${board.newTaskCount}`}
                              >
                                {board.newTaskCount}
                              </span>
                            )}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </section>
            );
          })}
        </nav>
      )}
      <div className="sidebar-actions">
        {!loading && !error && (
          <>
            <CreateBoardPopover
              departments={departments.filter(
                (department) => department.canManage !== false,
              )}
              initialDepartmentId={selected?.departmentId}
              afterCreate={boardCreated}
            />
            <CreateDepartmentPopover afterCreate={departmentCreated} />
          </>
        )}
      </div>
    </div>
  );
}
function Workspace({
  user,
  logout,
  updateCurrentUser,
}: {
  user: User;
  logout: () => void;
  updateCurrentUser: (user: User) => void;
}) {
  const q = useQueryClient(),
    boards = useQuery<{ boards: Board[] }>({
      queryKey: ['boards'],
      queryFn: () => api('/boards'),
      refetchInterval: 15000,
    }),
    departments = useQuery<{ departments: Department[] }>({
      queryKey: ['departments'],
      queryFn: () => api('/departments'),
    }),
    archivedBoards = useQuery<{ boards: Board[] }>({
      queryKey: ['boards', 'archived'],
      queryFn: () => api('/boards?archived=true'),
    }),
    [selected, setSelected] = useState<Board | null>(null),
    [open, setOpen] = useState<Task | null>(null),
    [filter, setFilter] = useState(''),
    [authorFilter, setAuthorFilter] = useState(''),
    [assigneeFilter, setAssigneeFilter] = useState(''),
    [topicFilter, setTopicFilter] = useState(''),
    [labelFilter, setLabelFilter] = useState(''),
    [dueFilter, setDueFilter] = useState(''),
    [showArchived, setShowArchived] = useState(false),
    [time, setTime] = useState(false),
    [settings, setSettings] = useState(false),
    [archiveOpen, setArchiveOpen] = useState(false),
    [usersOpen, setUsersOpen] = useState(false),
    [profileOpen, setProfileOpen] = useState(false),
    [pendingNotification, setPendingNotification] =
      useState<ParsedNotificationAction | null>(null),
    [focusCommentId, setFocusCommentId] = useState<string | null>(null),
    [rewardsHeader, setRewardsHeader] = useState<HTMLDivElement | null>(null),
    [mobileSidebarOpen, setMobileSidebarOpen] = useState(false),
    [sidebarCollapsed, setSidebarCollapsed] = useState(
      () => window.localStorage.getItem('kanban.sidebar-collapsed') === 'true',
    ),
    [teamRailCollapsed, setTeamRailCollapsed] = useState(
      () =>
        window.localStorage.getItem('kanban.collapse.v1.team-rail') === 'true',
    ),
    [expandedDepartments, setExpandedDepartments] = useState<Set<string>>(
      new Set(),
    ),
    knownDepartmentGroups = useRef(new Set<string>()),
    [activeDragId, setActiveDragId] = useState<string | null>(null),
    [moveError, setMoveError] = useState('');
  const groups = useMemo<BoardGroup[]>(() => {
      const allBoards = boards.data?.boards ?? [],
        allDepartments = departments.data?.departments ?? [],
        knownIds = new Set(allDepartments.map((department) => department.id)),
        result = allDepartments.map((department) => ({
          ...department,
          boards: allBoards.filter(
            (boardItem) => boardItem.departmentId === department.id,
          ),
        })),
        ungrouped = allBoards.filter(
          (boardItem) =>
            !boardItem.departmentId || !knownIds.has(boardItem.departmentId),
        );
      if (ungrouped.length)
        result.push({ id: 'ungrouped', name: 'Без отдела', boards: ungrouped });
      return result;
    }, [boards.data?.boards, departments.data?.departments]),
    resetFilters = () => {
      setFilter('');
      setAuthorFilter('');
      setAssigneeFilter('');
      setTopicFilter('');
      setLabelFilter('');
      setDueFilter('');
      setShowArchived(false);
    },
    selectBoard = (next: Board, closeNavigation = true) => {
      const focusBoardTitle = closeNavigation && mobileSidebarOpen;
      if (selected?.id !== next.id) resetFilters();
      setSelected(next);
      setOpen(null);
      setMoveError('');
      if (closeNavigation) setMobileSidebarOpen(false);
      const group = groups.find((item) =>
        item.boards.some((boardItem) => boardItem.id === next.id),
      );
      if (group)
        setExpandedDepartments((current) => new Set(current).add(group.id));
      if (focusBoardTitle)
        window.setTimeout(
          () => document.getElementById('board-title')?.focus(),
          220,
        );
    },
    toggleDepartment = (id: string) =>
      setExpandedDepartments((current) => {
        const next = new Set(current);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 200, tolerance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  useEffect(() => {
    window.localStorage.setItem(
      'kanban.sidebar-collapsed',
      String(sidebarCollapsed),
    );
  }, [sidebarCollapsed]);
  useEffect(() => {
    window.localStorage.setItem(
      'kanban.collapse.v1.team-rail',
      String(teamRailCollapsed),
    );
  }, [teamRailCollapsed]);
  useEffect(() => {
    const newGroupIds = groups
      .map((group) => group.id)
      .filter((groupId) => !knownDepartmentGroups.current.has(groupId));
    if (!newGroupIds.length) return;
    for (const groupId of newGroupIds)
      knownDepartmentGroups.current.add(groupId);
    setExpandedDepartments((current) => {
      const next = new Set(current);
      for (const groupId of newGroupIds) next.add(groupId);
      return next;
    });
  }, [groups]);
  useEffect(() => {
    const selectedGroup = groups.find((group) =>
      group.boards.some((boardItem) => boardItem.id === selected?.id),
    );
    if (selectedGroup)
      setExpandedDepartments((current) => {
        if (current.has(selectedGroup.id)) return current;
        return new Set(current).add(selectedGroup.id);
      });
  }, [groups, selected?.id]);
  useEffect(() => {
    const list = boards.data?.boards;
    if (!list) return;
    const current = selected
      ? list.find((boardItem) => boardItem.id === selected.id)
      : undefined;
    if (!current && list.length) selectBoard(list[0], false);
    else if (!current) setSelected(null);
    else if (
      current.name !== selected?.name ||
      current.departmentId !== selected?.departmentId
    )
      setSelected(current);
  }, [boards.data?.boards, selected]);
  const board = useQuery<Payload>({
    queryKey: ['board', selected?.id, showArchived],
    queryFn: () =>
      api(
        `/boards/${selected!.id}?archived=${showArchived ? 'true' : 'false'}`,
      ),
    enabled: !!selected,
    refetchInterval: 15000,
  });
  useEffect(() => {
    if (!pendingNotification || pendingNotification.kind !== 'card') return;
    if (!board.data || board.data.board.id !== pendingNotification.boardId)
      return;
    const task =
      board.data.columns
        .flatMap((column) => column.tasks)
        .find((item) => item.id === pendingNotification.cardId) ?? null;
    if (task) setOpen(task);
    setPendingNotification(null);
  }, [pendingNotification, board.data]);
  useEffect(() => {
    if (!selected?.id || !board.isSuccess || board.isFetching) return;
    void q.invalidateQueries({ queryKey: ['boards'] });
  }, [board.dataUpdatedAt, board.isFetching, board.isSuccess, q, selected?.id]);
  const refresh = async () => {
    await q.invalidateQueries({ queryKey: ['board', selected?.id] });
    await board.refetch();
  };
  const refreshNavigation = async () => {
    await Promise.all([boards.refetch(), departments.refetch()]);
  };
  const boardCreated = async (created: Board) => {
    await boards.refetch();
    if (created.departmentId)
      setExpandedDepartments((current) =>
        new Set(current).add(created.departmentId!),
      );
    selectBoard(created);
  };
  const departmentCreated = async (created: Department) => {
    await departments.refetch();
    setExpandedDepartments((current) => new Set(current).add(created.id));
  };
  const departmentDeleted = async (deleted: Department) => {
    setExpandedDepartments((current) => {
      const next = new Set(current);
      next.delete(deleted.id);
      return next;
    });
    await Promise.all([
      departments.refetch(),
      boards.refetch(),
      archivedBoards.refetch(),
    ]);
  };
  const archiveSelectedBoard = async () => {
    if (!selected) return;
    await api(`/boards/${selected.id}/archive`, { method: 'POST' });
    setSettings(false);
    setOpen(null);
    setSelected(null);
    await Promise.all([boards.refetch(), archivedBoards.refetch()]);
  };
  const restoreBoard = async (archived: Board) => {
    await api(`/boards/${archived.id}/restore`, { method: 'POST' });
    await Promise.all([boards.refetch(), archivedBoards.refetch()]);
    selectBoard(archived);
    setArchiveOpen(false);
  };
  const deleteBoard = async (archived: Board) => {
    await api(`/boards/${archived.id}`, { method: 'DELETE' });
    if (selected?.id === archived.id) {
      setSelected(null);
      setOpen(null);
    }
    await Promise.all([boards.refetch(), archivedBoards.refetch()]);
  };
  const task = useMemo(
    () =>
      open &&
      board.data?.columns.flatMap((c) => c.tasks).find((x) => x.id === open.id),
    [open, board.data],
  );
  const activeDragTask = useMemo(
      () =>
        activeDragId
          ? (board.data?.columns
              .flatMap((column) => column.tasks)
              .find((item) => item.id === activeDragId) ?? null)
          : null,
      [activeDragId, board.data],
    ),
    textAssignees = useMemo(
      () =>
        [
          ...new Set(
            (board.data?.columns ?? [])
              .flatMap((column) => column.tasks)
              .map((taskItem) => taskItem.assigneeName?.trim())
              .filter((name): name is string => Boolean(name)),
          ),
        ].sort((left, right) => left.localeCompare(right, 'ru')),
      [board.data?.columns],
    ),
    assigneeFilterData = [
      {
        group: 'Участники доски',
        items: (board.data?.members ?? []).map((member) => ({
          value: userAssigneeKey(member.id),
          label: personOptionLabel(member),
        })),
      },
      {
        group: 'Произвольные имена',
        items: textAssignees.map((name) => ({
          value: textAssigneeKey(name),
          label: name,
        })),
      },
    ].filter((group) => group.items.length > 0);
  const authorFilterData = Array.from(
    new Map(
      [
        ...(board.data?.members ?? []),
        ...(board.data?.columns ?? [])
          .flatMap((column) => column.tasks)
          .flatMap((taskItem) => (taskItem.author ? [taskItem.author] : [])),
      ].map((person) => [
        person.id,
        { value: person.id, label: personOptionLabel(person) },
      ]),
    ).values(),
  );
  const visible = (t: Task) => {
    const text =
      !filter ||
      t.title.toLowerCase().includes(filter.toLowerCase()) ||
      t.description.toLowerCase().includes(filter.toLowerCase());
    const due =
      !dueFilter ||
      (dueFilter === 'overdue'
        ? !!t.dueAt && new Date(t.dueAt) < new Date()
        : !!t.dueAt);
    return (
      text &&
      (!authorFilter || t.authorId === authorFilter) &&
      (!assigneeFilter ||
        (assigneeFilter.startsWith('user:')
          ? t.assigneeId === assigneeFilter.slice(5)
          : assigneeFilter.startsWith('text:') &&
            !t.assigneeId &&
            t.assigneeName === assigneeFilter.slice(5))) &&
      (!topicFilter || t.topicId === topicFilter) &&
      (!labelFilter ||
        Boolean(t.labels?.some((label) => label.id === labelFilter))) &&
      due
    );
  };
  const activeFilterCount = [
    authorFilter,
    assigneeFilter,
    topicFilter,
    labelFilter,
    dueFilter,
    showArchived ? 'archived' : '',
  ].filter(Boolean).length;
  const canManage = Boolean(board.data);
  const moveTask = async ({ active, over }: DragEndEvent) => {
    if (!over || !board.data || !selected) return;
    const taskId = String(active.id),
      sourceColumn = board.data.columns.find((column) =>
        column.tasks.some((item) => item.id === taskId),
      ),
      task = sourceColumn?.tasks.find((item) => item.id === taskId),
      targetColumnId = String(over.data.current?.columnId ?? ''),
      targetColumn = board.data.columns.find(
        (column) => column.id === targetColumnId,
      );
    if (!sourceColumn || !task || !targetColumn) return;

    const destination = targetColumn.tasks.filter((item) => item.id !== taskId);
    let insertAt = destination.length;
    if (over.data.current?.type === 'task') {
      const overIndex = destination.findIndex(
        (item) => item.id === String(over.id),
      );
      if (overIndex >= 0) {
        const translated = active.rect.current.translated,
          below =
            !!translated &&
            translated.top > over.rect.top + over.rect.height / 2;
        insertAt = overIndex + (below ? 1 : 0);
      }
    }
    const beforeTaskId = destination[insertAt]?.id ?? null,
      nextDestination = [...destination];
    nextDestination.splice(insertAt, 0, { ...task, columnId: targetColumnId });
    if (
      sourceColumn.id === targetColumnId &&
      sourceColumn.tasks.map((item) => item.id).join() ===
        nextDestination.map((item) => item.id).join()
    )
      return;

    const snapshot = board.data,
      optimistic: Payload = {
        ...snapshot,
        columns: snapshot.columns.map((column) => {
          if (column.id === targetColumnId)
            return { ...column, tasks: nextDestination };
          if (column.id === sourceColumn.id)
            return {
              ...column,
              tasks: column.tasks.filter((item) => item.id !== taskId),
            };
          return column;
        }),
      };
    setMoveError('');
    q.setQueryData(['board', selected.id, showArchived], optimistic);
    try {
      await api(`/boards/${selected.id}/tasks/${taskId}/move`, {
        method: 'POST',
        body: JSON.stringify({ columnId: targetColumnId, beforeTaskId }),
      });
      await q.invalidateQueries({ queryKey: ['board', selected.id] });
    } catch (error) {
      q.setQueryData(['board', selected.id, showArchived], snapshot);
      setMoveError(err(error));
    }
  };
  const sidebar = (
    <SidebarContent
      groups={groups}
      departments={departments.data?.departments ?? []}
      selected={selected}
      expanded={expandedDepartments}
      loading={boards.isLoading || departments.isLoading}
      error={boards.isError || departments.isError}
      selectBoard={selectBoard}
      toggleDepartment={toggleDepartment}
      retry={() => Promise.all([boards.refetch(), departments.refetch()])}
      boardCreated={boardCreated}
      departmentCreated={departmentCreated}
      departmentsChanged={() => departments.refetch()}
      departmentDeleted={departmentDeleted}
    />
  );
  const openNotification = (url: string) => {
    const action = parseNotificationAction(url);
    if (!action) return;
    const boardItem = (boards.data?.boards ?? []).find(
      (item) => item.id === action.boardId,
    );
    if (!boardItem) return;
    if (boardItem.id !== selected?.id) selectBoard(boardItem, false);
    if (action.kind === 'board') {
      setPendingNotification(null);
      setFocusCommentId(null);
      setOpen(null);
      return;
    }
    setFocusCommentId(action.commentId ?? null);
    setPendingNotification(action);
  };
  return (
    <main
      className={`workspace${sidebarCollapsed ? ' sidebar-collapsed' : ''}${teamRailCollapsed ? ' team-rail-collapsed' : ''}`}
      data-testid="workspace"
    >
      <header data-testid="app-header">
        <ActionIcon
          className="mobile-sidebar-trigger"
          data-testid="mobile-sidebar-trigger"
          variant="subtle"
          color="gray"
          size="lg"
          aria-label="Открыть меню досок"
          aria-expanded={mobileSidebarOpen}
          onClick={() => setMobileSidebarOpen(true)}
        >
          <MenuIcon size={20} />
        </ActionIcon>
        <div className="brand" aria-label="ТФОМС Югры — Канбан">
          <img src="/tfoms-yugra-logo.png" alt="" width="38" height="34" />
          <b>Канбан</b>
        </div>
        <span data-testid="user-email" className="visually-hidden">
          {user.email}
        </span>
        <div className="header-rewards-slot" ref={setRewardsHeader} />
        <div className="header-alerts">
          <AwarenessCenter
            boardId={selected?.id ?? null}
            enabled={Boolean(
              board.data && user.id === board.data.board.ownerId,
            )}
            onOpenTask={(taskId) => {
              if (!selected) return;
              setFocusCommentId(null);
              setPendingNotification({
                kind: 'card',
                boardId: selected.id,
                cardId: taskId,
              });
            }}
          />
          <NotificationCenter onNavigate={openNotification} />
        </div>
        <UserMenu
          user={user}
          logout={logout}
          openArchivedBoards={() => setArchiveOpen(true)}
          openUsers={() => setUsersOpen(true)}
          openProfile={() => setProfileOpen(true)}
        />
      </header>
      <TeamProgress
        headerTarget={rewardsHeader}
        user={user}
        updateUser={updateCurrentUser}
        request={api}
        profileOpen={profileOpen}
        closeProfile={() => setProfileOpen(false)}
        railCollapsed={teamRailCollapsed}
        toggleRail={() => setTeamRailCollapsed((value) => !value)}
      />
      <aside className="workspace-sidebar" data-testid="desktop-sidebar">
        <div className="sidebar-toolbar">
          <ActionIcon
            data-testid="sidebar-collapse"
            variant="subtle"
            color="gray"
            size="lg"
            aria-label={
              sidebarCollapsed
                ? 'Развернуть боковую панель'
                : 'Свернуть боковую панель'
            }
            aria-expanded={!sidebarCollapsed}
            onClick={() => setSidebarCollapsed((value) => !value)}
          >
            {sidebarCollapsed ? (
              <ChevronRight size={19} />
            ) : (
              <ChevronLeft size={19} />
            )}
          </ActionIcon>
        </div>
        {!sidebarCollapsed && sidebar}
      </aside>
      <MantineDrawer
        opened={mobileSidebarOpen}
        onClose={() => setMobileSidebarOpen(false)}
        closeOnClickOutside
        closeOnEscape
        closeButtonProps={{
          'aria-label': 'Закрыть меню досок',
          title: 'Закрыть меню досок',
        }}
        position="left"
        size="min(320px, 88vw)"
        title="Доски"
        classNames={{ content: 'mobile-sidebar', body: 'mobile-sidebar-body' }}
        data-testid="mobile-sidebar"
      >
        {sidebar}
      </MantineDrawer>
      <section className="area">
        {(boards.isLoading || departments.isLoading) && !selected && (
          <div className="workspace-state" role="status">
            <Skeleton height={24} width={220} />
            <Skeleton height={180} />
            <span className="visually-hidden">
              Загружаем рабочее пространство
            </span>
          </div>
        )}
        {(boards.isError || departments.isError) && !selected && (
          <div className="workspace-state" role="alert">
            <strong>Не удалось загрузить рабочее пространство</strong>
            <Button
              variant="light"
              leftSection={<RefreshCw size={16} />}
              onClick={() =>
                void Promise.all([boards.refetch(), departments.refetch()])
              }
            >
              Повторить
            </Button>
          </div>
        )}
        {!boards.isLoading && !boards.isError && !selected && (
          <div className="workspace-state empty-state">
            <strong>Досок пока нет</strong>
            <span>Создайте первую доску в боковом меню.</span>
          </div>
        )}
        {selected && board.isLoading && !board.data && (
          <div className="workspace-state" role="status">
            <Skeleton height={24} width={220} />
            <Skeleton height={180} />
            <span className="visually-hidden">Загружаем доску</span>
          </div>
        )}
        {selected && board.isError && !board.data && (
          <div className="workspace-state" role="alert">
            <strong>Не удалось загрузить доску</strong>
            <Button
              variant="light"
              leftSection={<RefreshCw size={16} />}
              onClick={() => void board.refetch()}
            >
              Повторить
            </Button>
          </div>
        )}
        {selected && board.data && (
          <>
            <div className="board-heading" data-testid="board-toolbar">
              <div>
                <span className="eyebrow">Рабочая доска</span>
                <h1 id="board-title" tabIndex={-1}>
                  {board.data.board.name}
                </h1>
              </div>
              <div className="board-actions">
                <Button
                  variant="default"
                  leftSection={<Clock3 size={17} />}
                  onClick={() => setTime(true)}
                >
                  Учёт времени
                </Button>
                {canManage && (
                  <>
                    <AddColumn boardId={selected.id} refresh={refresh} />
                    <Button
                      variant="default"
                      leftSection={<SettingsIcon size={17} />}
                      onClick={() => setSettings(true)}
                    >
                      Настроить доску
                    </Button>
                  </>
                )}
              </div>
            </div>
            <div className="filters" aria-label="Фильтры задач">
              <TextInput
                className="board-search"
                aria-label="Поиск задач"
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
                placeholder="Поиск по задачам"
                leftSection={<Search size={16} />}
              />
              <Popover width={340} position="bottom-start" shadow="md">
                <Popover.Target>
                  <Button variant="default" leftSection={<Filter size={16} />}>
                    Фильтры{activeFilterCount ? ` · ${activeFilterCount}` : ''}
                  </Button>
                </Popover.Target>
                <Popover.Dropdown>
                  <Stack gap="sm">
                    <Group justify="space-between">
                      <Text fw={700} size="sm">
                        Фильтры задач
                      </Text>
                      {activeFilterCount > 0 && (
                        <Button
                          variant="subtle"
                          size="compact-sm"
                          onClick={resetFilters}
                        >
                          Сбросить
                        </Button>
                      )}
                    </Group>
                    <Select
                      label="Автор"
                      placeholder="Все авторы"
                      clearable
                      searchable
                      value={authorFilter || null}
                      onChange={(value) => setAuthorFilter(value ?? '')}
                      data={authorFilterData}
                    />
                    <Select
                      label="Исполнитель"
                      placeholder="Все исполнители"
                      clearable
                      searchable
                      value={assigneeFilter || null}
                      onChange={(value) => setAssigneeFilter(value ?? '')}
                      data={assigneeFilterData}
                    />
                    <div className="filter-grid">
                      <Select
                        label="Тема"
                        placeholder="Все темы"
                        clearable
                        value={topicFilter || null}
                        onChange={(value) => setTopicFilter(value ?? '')}
                        data={(board.data.topics ?? []).map((item) => ({
                          value: item.id,
                          label: item.name,
                        }))}
                      />
                      <Select
                        label="Метка"
                        placeholder="Все метки"
                        clearable
                        value={labelFilter || null}
                        onChange={(value) => setLabelFilter(value ?? '')}
                        data={(board.data.labels ?? []).map((item) => ({
                          value: item.id,
                          label: item.name,
                        }))}
                      />
                    </div>
                    <Select
                      label="Срок"
                      placeholder="Любой срок"
                      clearable
                      value={dueFilter || null}
                      onChange={(value) => setDueFilter(value ?? '')}
                      data={[
                        { value: 'due', label: 'Со сроком' },
                        { value: 'overdue', label: 'Просроченные' },
                      ]}
                    />
                    <Checkbox
                      label="Показывать архивные задачи"
                      checked={showArchived}
                      onChange={(event) =>
                        setShowArchived(event.currentTarget.checked)
                      }
                    />
                  </Stack>
                </Popover.Dropdown>
              </Popover>
              {activeFilterCount > 0 && (
                <div className="active-filter-summary" aria-live="polite">
                  <Badge variant="light">Активно: {activeFilterCount}</Badge>
                  <Button
                    variant="subtle"
                    size="compact-sm"
                    onClick={resetFilters}
                  >
                    Сбросить
                  </Button>
                </div>
              )}
            </div>
            {moveError && <p role="alert">{moveError}</p>}
            <DndContext
              sensors={sensors}
              // With a supporting rail, 20% would scroll inside a target column.
              // Keep automatic scrolling available only near the horizontal edge.
              autoScroll={{ threshold: { x: 0.06, y: 0.2 } }}
              collisionDetection={taskCollisionDetection}
              onDragStart={({ active }) => setActiveDragId(String(active.id))}
              onDragCancel={() => setActiveDragId(null)}
              onDragEnd={(event) => {
                setActiveDragId(null);
                void moveTask(event);
              }}
            >
              <BoardColumns
                key={selected.id}
                data={board.data}
                boardId={selected.id}
                canManage={Boolean(canManage)}
                visible={visible}
                open={(task) => {
                  setFocusCommentId(null);
                  setOpen(task);
                }}
                refresh={refresh}
              />
              {createPortal(
                <DragOverlay dropAnimation={null}>
                  {activeDragTask ? (
                    <CardDragPreview task={activeDragTask} data={board.data} />
                  ) : null}
                </DragOverlay>,
                document.body,
              )}
            </DndContext>
          </>
        )}
      </section>
      {board.data && task && (
        <TaskModal
          key={task.id}
          data={board.data}
          task={task}
          currentUser={user}
          focusCommentId={focusCommentId}
          close={() => {
            setFocusCommentId(null);
            setOpen(null);
          }}
          refresh={refresh}
        />
      )}{' '}
      {selected && time && board.data && (
        <TimeView data={board.data} close={() => setTime(false)} />
      )}
      {settings && board.data && (
        <Settings
          data={board.data}
          currentUser={user}
          departments={departments.data?.departments ?? []}
          close={() => setSettings(false)}
          refresh={refresh}
          refreshNavigation={refreshNavigation}
          archiveBoard={archiveSelectedBoard}
        />
      )}
      {archiveOpen && (
        <ArchivedBoardsDrawer
          boards={archivedBoards.data?.boards ?? []}
          close={() => setArchiveOpen(false)}
          restore={restoreBoard}
          destroy={deleteBoard}
        />
      )}
      {usersOpen && user.role !== 'user' && (
        <AdminUsersDrawer
          currentUser={user}
          departments={departments.data?.departments ?? []}
          boards={[
            ...(boards.data?.boards ?? []),
            ...(archivedBoards.data?.boards ?? []),
          ]}
          updateCurrentUser={updateCurrentUser}
          close={() => setUsersOpen(false)}
        />
      )}
    </main>
  );
}
function App() {
  const [u, setU] = useState<User | null>(null),
    [email, setEmail] = useState(readStoredLoginEmail),
    [password, setPassword] = useState(''),
    me = useQuery<{ user: User }>({
      queryKey: ['me'],
      queryFn: () => api('/auth/me'),
      retry: false,
    });
  useEffect(() => {
    if (me.data) setU(me.data.user);
  }, [me.data]);
  if (me.isLoading) return <main className="loading">Загрузка…</main>;
  return u ? (
    <Workspace
      user={u}
      updateCurrentUser={setU}
      logout={async () => {
        await api('/auth/sign-out', { method: 'POST' });
        setPassword('');
        setU(null);
      }}
    />
  ) : (
    <Login
      email={email}
      password={password}
      onEmailChange={(value) => {
        setEmail(value);
        storeLoginEmail(value);
      }}
      onPasswordChange={setPassword}
      done={(user) => {
        setPassword('');
        setU(user);
      }}
    />
  );
}
createRoot(document.getElementById('root')!).render(
  <MantineProvider theme={theme} defaultColorScheme="auto">
    <DatesProvider settings={{ locale: 'ru', firstDayOfWeek: 1 }}>
      <QueryClientProvider client={new QueryClient()}>
        <App />
      </QueryClientProvider>
    </DatesProvider>
  </MantineProvider>,
);
