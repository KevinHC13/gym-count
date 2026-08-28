import type { Notifier } from '@/ports';

/**
 * Notificación de fin de descanso. Se pide permiso cuando el usuario enciende el
 * temporizador, no al arrancar la app: pedirlo antes de que signifique algo es la forma
 * más rápida de que lo nieguen para siempre.
 */
export function makeBrowserNotifier(): Notifier {
  const supported = typeof Notification !== 'undefined';

  return {
    async requestPermission() {
      if (!supported) return false;
      if (Notification.permission === 'granted') return true;
      if (Notification.permission === 'denied') return false;
      return (await Notification.requestPermission()) === 'granted';
    },

    async restFinished() {
      if (!supported || Notification.permission !== 'granted') return;
      // Con service worker la notificación sobrevive a que la pestaña esté en segundo
      // plano; sin él, se cae al constructor directo.
      const registration = await navigator.serviceWorker?.getRegistration();
      if (registration) {
        await registration.showNotification('Descanso terminado', {
          body: 'A la siguiente serie',
          tag: 'descanso',
          silent: false,
        });
        return;
      }
      new Notification('Descanso terminado', { body: 'A la siguiente serie', tag: 'descanso' });
    },
  };
}
