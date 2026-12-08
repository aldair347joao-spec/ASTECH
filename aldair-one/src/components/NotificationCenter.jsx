
import { useState, useEffect, useCallback } from "react";
import {
  Bell,
  Check,
  CheckCheck,
  CalendarDays,
  X,
  RefreshCw
} from "lucide-react";

import { notificationsAPI } from "../services/api";

function NotificationCenter() {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const loadNotifications = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await notificationsAPI.getMyNotifications({
        page: 1,
        limit: 20
      });

      setNotifications(response.notifications || []);
      setUnreadCount(response.unreadCount || 0);

    } catch (err) {
      setError(
        err.message || "Não foi possível carregar as notificações."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNotifications();

    const interval = setInterval(() => {
      loadNotifications();
    }, 45000);

    return () => clearInterval(interval);
  }, [loadNotifications]);

  async function markAsRead(notificationId) {
    try {
      await notificationsAPI.markAsRead(notificationId);

      setNotifications(current =>
        current.map(notification =>
          notification._id === notificationId
            ? { ...notification, readAt: new Date().toISOString() }
            : notification
        )
      );

      setUnreadCount(current => Math.max(0, current - 1));

    } catch (err) {
      setError(err.message || "Não foi possível actualizar a notificação.");
    }
  }

  async function markAllAsRead() {
    try {
      await notificationsAPI.markAllAsRead();

      const now = new Date().toISOString();

      setNotifications(current =>
        current.map(notification => ({
          ...notification,
          readAt: notification.readAt || now
        }))
      );

      setUnreadCount(0);

    } catch (err) {
      setError(err.message || "Não foi possível marcar as notificações.");
    }
  }

  function formatDate(date) {
    if (!date) return "";

    return new Intl.DateTimeFormat("pt-PT", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Africa/Luanda"
    }).format(new Date(date));
  }

  return (
    <div className="notification-center">
      <button
        type="button"
        className="dashboard-icon-button notification-trigger"
        title="Notificações"
        aria-label={`Notificações. ${unreadCount} por ler`}
        aria-expanded={isOpen}
        onClick={() => {
          const nextState = !isOpen;
          setIsOpen(nextState);

          if (nextState) {
            loadNotifications();
          }
        }}
      >
        <Bell size={19} />

        {unreadCount > 0 && (
          <span className="notification-badge">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <>
          <button
            type="button"
            className="notification-dismiss"
            aria-label="Fechar notificações"
            onClick={() => setIsOpen(false)}
          />

          <section
            className="notification-dropdown"
            aria-label="Painel de notificações"
          >
            <header className="notification-header">
              <div>
                <h3>Notificações</h3>
                <span>
                  {unreadCount} por ler
                </span>
              </div>

              <button
                type="button"
                onClick={loadNotifications}
                title="Actualizar"
                aria-label="Actualizar notificações"
              >
                <RefreshCw size={16} />
              </button>

              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title="Fechar"
                aria-label="Fechar painel"
              >
                <X size={18} />
              </button>
            </header>

            {unreadCount > 0 && (
              <button
                type="button"
                className="notification-read-all"
                onClick={markAllAsRead}
              >
                <CheckCheck size={16} />
                Marcar todas como lidas
              </button>
            )}

            {error && (
              <div className="notification-error">
                {error}
              </div>
            )}

            <div className="notification-list">
              {loading && notifications.length === 0 ? (
                <div className="notification-empty">
                  <RefreshCw size={22} />
                  <span>A carregar notificações...</span>
                </div>
              ) : notifications.length === 0 ? (
                <div className="notification-empty">
                  <Bell size={27} />
                  <strong>Sem notificações</strong>
                  <span>
                    Quando receberes uma notificação, ela aparecerá aqui.
                  </span>
                </div>
              ) : (
                notifications.map(notification => (
                  <article
                    key={notification._id}
                    className={
                      notification.readAt
                        ? "notification-item"
                        : "notification-item unread"
                    }
                  >
                    <div className="notification-item-icon">
                      <CalendarDays size={19} />
                    </div>

                    <div className="notification-item-content">
                      <strong>{notification.title}</strong>

                      <p>{notification.message}</p>

                      <time>
                        {formatDate(notification.createdAt)}
                      </time>

                      {!notification.readAt && (
                        <button
                          type="button"
                          className="notification-mark-read"
                          onClick={() => markAsRead(notification._id)}
                        >
                          <Check size={14} />
                          Marcar como lida
                        </button>
                      )}
                    </div>

                    {!notification.readAt && (
                      <span
                        className="notification-unread-dot"
                        title="Não lida"
                      />
                    )}
                  </article>
                ))
              )}
            </div>

            <footer className="notification-footer">
              <span>
                ALDAIR ONE · Central de notificações
              </span>
            </footer>
          </section>
        </>
      )}
    </div>
  );
}

export default NotificationCenter;
