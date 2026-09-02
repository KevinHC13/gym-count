import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { makeBrowserNotifier } from './notifier';

/**
 * jsdom no trae Web Audio ni `vibrate`, así que se montan al vuelo. Lo que se prueba no
 * es el sonido —eso no se puede afirmar desde un test— sino las decisiones alrededor:
 * a quién se avisa, con qué, y cuándo se calla para no avisar dos veces.
 */
const stubAudio = () => {
  const started: number[] = [];
  const resume = vi.fn(() => Promise.resolve());
  class FakeAudioContext {
    state = 'running';
    currentTime = 0;
    destination = {};
    resume = resume;
    createOscillator() {
      return {
        type: '',
        frequency: { value: 0 },
        connect: (node: unknown) => node,
        start: (at: number) => started.push(at),
        stop: () => undefined,
      };
    }
    createGain() {
      return {
        gain: {
          setValueAtTime: () => undefined,
          linearRampToValueAtTime: () => undefined,
          exponentialRampToValueAtTime: () => undefined,
        },
        connect: (node: unknown) => node,
      };
    }
  }
  vi.stubGlobal('AudioContext', FakeAudioContext);
  return { started, resume };
};

const setVisibility = (state: 'visible' | 'hidden') =>
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });

beforeEach(() => {
  setVisibility('visible');
  vi.stubGlobal('Notification', undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('makeBrowserNotifier', () => {
  it('suena la campana al terminar si el usuario la quiere', async () => {
    const { started } = stubAudio();
    const notifier = makeBrowserNotifier({ isSoundEnabled: () => Promise.resolve(true) });

    await notifier.restFinished();

    // Dos parciales: la campana no es un pitido.
    expect(started).toHaveLength(2);
  });

  it('no suena si el usuario apagó la campana', async () => {
    const { started } = stubAudio();
    const notifier = makeBrowserNotifier({ isSoundEnabled: () => Promise.resolve(false) });

    await notifier.restFinished();

    expect(started).toHaveLength(0);
  });

  it('vibra aunque la campana esté apagada: es el aviso del teléfono en silencio', async () => {
    stubAudio();
    const vibrate = vi.fn();
    vi.stubGlobal('navigator', { ...navigator, vibrate });
    const notifier = makeBrowserNotifier({ isSoundEnabled: () => Promise.resolve(false) });

    await notifier.restFinished();

    expect(vibrate).toHaveBeenCalledWith([180, 90, 180]);
  });

  it('en segundo plano no suena la campana: el audio de una pestaña oculta se estrangula', async () => {
    const { started } = stubAudio();
    setVisibility('hidden');
    const notifier = makeBrowserNotifier({ isSoundEnabled: () => Promise.resolve(true) });

    await notifier.restFinished();

    expect(started).toHaveLength(0);
  });

  it('la notificación va en silencio en primer plano y con sonido en segundo', async () => {
    stubAudio();
    const showNotification =
      vi.fn<(title: string, options: NotificationOptions) => Promise<void>>();
    vi.stubGlobal('Notification', { permission: 'granted' });
    vi.stubGlobal('navigator', {
      ...navigator,
      serviceWorker: { getRegistration: () => Promise.resolve({ showNotification }) },
    });
    const notifier = makeBrowserNotifier({ isSoundEnabled: () => Promise.resolve(true) });

    await notifier.restFinished();
    expect(showNotification.mock.calls[0]?.[1]).toMatchObject({ silent: true });

    setVisibility('hidden');
    await notifier.restFinished();
    expect(showNotification.mock.calls[1]?.[1]).toMatchObject({ silent: false });
  });

  it('avisa aunque las notificaciones estén denegadas', async () => {
    const { started } = stubAudio();
    vi.stubGlobal('Notification', { permission: 'denied' });
    const notifier = makeBrowserNotifier({ isSoundEnabled: () => Promise.resolve(true) });

    // El permiso es de las notificaciones del sistema, no del altavoz: negarlo no puede
    // dejar al usuario sin ningún aviso.
    await notifier.restFinished();

    expect(started).toHaveLength(2);
  });

  it('pedir permiso reanuda el audio, que nace suspendido sin un gesto', async () => {
    const { resume } = stubAudio();
    vi.stubGlobal('Notification', { permission: 'granted' });
    const notifier = makeBrowserNotifier();

    await notifier.requestPermission();

    expect(resume).toHaveBeenCalled();
  });

  it('sin Web Audio ni vibración no revienta', async () => {
    vi.stubGlobal('AudioContext', undefined);
    vi.stubGlobal('navigator', { ...navigator, vibrate: undefined });
    const notifier = makeBrowserNotifier({ isSoundEnabled: () => Promise.resolve(true) });

    await expect(notifier.restFinished()).resolves.toBeUndefined();
  });
});
