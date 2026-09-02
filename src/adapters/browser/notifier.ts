import type { Notifier } from '@/ports';

export interface NotifierDeps {
  /** Si el usuario quiere campana. Se consulta al sonar y no al construir, porque el
   * ajuste se puede cambiar a media sesión. */
  isSoundEnabled?: () => Promise<boolean>;
}

/** Dos parciales y una caída exponencial: una campana, no un pitido. Sintetizada y no
 * un archivo, porque un `.mp3` en el precaché de la PWA pesa más que estas líneas y
 * habría que servirlo sin conexión. */
const BELL_PARTIALS: readonly [frequencyHz: number, gain: number, decaySeconds: number][] = [
  [880, 0.5, 1.4],
  [1320, 0.22, 0.9],
];

const VIBRATION_PATTERN = [180, 90, 180];

export function makeBrowserNotifier(deps: NotifierDeps = {}): Notifier {
  const supported = typeof Notification !== 'undefined';
  const canPlay = typeof AudioContext !== 'undefined';

  /** Una sola instancia: crear un `AudioContext` por descanso los va acumulando hasta
   * que el navegador se niega a dar más. */
  let audio: AudioContext | null = null;

  const context = (): AudioContext | null => {
    if (!canPlay) return null;
    audio ??= new AudioContext();
    return audio;
  };

  const playBell = () => {
    const ctx = context();
    if (!ctx || ctx.state !== 'running') return;
    const start = ctx.currentTime;
    for (const [frequencyHz, gain, decaySeconds] of BELL_PARTIALS) {
      const oscillator = ctx.createOscillator();
      const envelope = ctx.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = frequencyHz;
      // El ataque de 10 ms evita el chasquido de arrancar una onda en un salto seco.
      envelope.gain.setValueAtTime(0.0001, start);
      envelope.gain.linearRampToValueAtTime(gain, start + 0.01);
      envelope.gain.exponentialRampToValueAtTime(0.0001, start + decaySeconds);
      oscillator.connect(envelope).connect(ctx.destination);
      oscillator.start(start);
      oscillator.stop(start + decaySeconds);
    }
  };

  return {
    /**
     * Se llama desde el toque que enciende el descanso, y hace dos cosas que necesitan
     * un gesto del usuario: pedir el permiso de notificación y desbloquear el audio. Un
     * `AudioContext` nace suspendido si no lo crea un gesto, y entonces la campana no
     * suena nunca —sin error, simplemente en silencio—.
     */
    async requestPermission() {
      void context()?.resume();
      if (!supported) return false;
      if (Notification.permission === 'granted') return true;
      if (Notification.permission === 'denied') return false;
      return (await Notification.requestPermission()) === 'granted';
    },

    async restFinished() {
      // En primer plano avisa la app: campana y vibración. La notificación va en
      // silencio para no sonar dos veces. En segundo plano es al revés, porque el
      // audio de una pestaña oculta se estrangula y `vibrate` no hace nada.
      const inForeground = document.visibilityState === 'visible';

      if (inForeground && (await (deps.isSoundEnabled?.() ?? Promise.resolve(true)))) {
        playBell();
      }
      // La vibración no depende del ajuste de sonido: es justo lo que sirve con el
      // teléfono en silencio, que es como está en un gimnasio.
      navigator.vibrate?.(VIBRATION_PATTERN);

      if (!supported || Notification.permission !== 'granted') return;
      // Con service worker la notificación sobrevive a que la pestaña esté en segundo
      // plano; sin él, se cae al constructor directo.
      const registration = await navigator.serviceWorker?.getRegistration();
      if (registration) {
        await registration.showNotification('Descanso terminado', {
          body: 'A la siguiente serie',
          tag: 'descanso',
          silent: inForeground,
        });
        return;
      }
      new Notification('Descanso terminado', { body: 'A la siguiente serie', tag: 'descanso' });
    },
  };
}
