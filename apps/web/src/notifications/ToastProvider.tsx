import { ActionIcon, Avatar, Paper, Transition } from '@mantine/core';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { initials } from './copy';
import type { NotificationGroup, NotificationType } from './types';

export type NotificationToast = {
  id: string;
  type: NotificationType;
  title: string;
  actionUrl: string;
  avatarUrl?: string | null;
  avatarName: string;
};

const ToastContext = createContext<(toast: NotificationToast) => void>(() => {
  /* Replaced by ToastProvider. */
});

export function toastFromGroup(group: NotificationGroup): NotificationToast {
  const newest = group.notifications[0];
  if (group.type === 'board.member_added' && newest?.target.kind === 'board') {
    return {
      id: group.id,
      type: group.type,
      title: group.title,
      actionUrl: group.actionUrl,
      avatarUrl: newest.target.avatarUrl,
      avatarName: newest.target.name,
    };
  }
  return {
    id: group.id,
    type: group.type,
    title: group.title,
    actionUrl: group.actionUrl,
    avatarUrl: newest?.actor?.avatarUrl,
    avatarName: newest?.actor?.name ?? 'Уведомление',
  };
}

function ToastCard({
  toast,
  onOpen,
  onDismiss,
}: {
  toast: NotificationToast;
  onOpen: (url: string) => void;
  onDismiss: (id: string) => void;
}) {
  const [mounted, setMounted] = useState(true);
  const close = () => setMounted(false);
  useEffect(() => {
    const timer = window.setTimeout(close, 8000);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <Transition
      mounted={mounted}
      transition="slide-up"
      duration={200}
      timingFunction="ease-out"
      onExited={() => onDismiss(toast.id)}
    >
      {(styles) => (
        <Paper
          radius="md"
          className="notification-toast"
          style={styles}
          data-testid="notification-toast"
          data-type={toast.type}
        >
          <button
            type="button"
            className="notification-toast-open"
            onClick={() => {
              close();
              onOpen(toast.actionUrl);
            }}
          >
            <Avatar
              radius="md"
              size={42}
              color="blue"
              variant="light"
              src={toast.avatarUrl || undefined}
            >
              {initials(toast.avatarName)}
            </Avatar>
            <span className="notification-toast-copy">
              <strong>{toast.title}</strong>
              <span>Перейти</span>
            </span>
          </button>
          <ActionIcon
            className="notification-toast-close"
            variant="subtle"
            color="gray"
            aria-label="Закрыть уведомление"
            onClick={close}
          >
            <X size={16} />
          </ActionIcon>
        </Paper>
      )}
    </Transition>
  );
}

export function ToastProvider({
  children,
  onNavigate,
}: {
  children: ReactNode;
  onNavigate: (url: string) => void;
}) {
  const [toasts, setToasts] = useState<NotificationToast[]>([]);
  const push = useCallback((toast: NotificationToast) => {
    setToasts((current) => {
      if (current.some((item) => item.id === toast.id)) return current;
      return [...current, toast].slice(-3);
    });
  }, []);
  const dismiss = useCallback((id: string) => {
    setToasts((current) => current.filter((item) => item.id !== id));
  }, []);
  return (
    <ToastContext.Provider value={push}>
      {children}
      {typeof document !== 'undefined' &&
        createPortal(
          <div className="notification-toasts" aria-live="polite">
            {toasts.map((toast) => (
              <ToastCard
                key={toast.id}
                toast={toast}
                onOpen={onNavigate}
                onDismiss={dismiss}
              />
            ))}
          </div>,
          document.body,
        )}
    </ToastContext.Provider>
  );
}

export function useToastPush() {
  return useContext(ToastContext);
}
