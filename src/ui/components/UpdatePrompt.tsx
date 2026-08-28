import { useRegisterSW } from 'virtual:pwa-register/react';

// TODO(C30): no mostrar durante una sesión activa. Ver documento 03 §6.3.
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  if (!needRefresh) return null;

  return (
    <div
      role="status"
      style={{
        position: 'fixed',
        bottom: 'calc(env(safe-area-inset-bottom) + 16px)',
        left: 'var(--gutter)',
        right: 'var(--gutter)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        padding: '12px 16px',
        background: 'var(--surface-raised)',
        border: `1px solid var(--hairline-firm)`,
        borderRadius: 'var(--radius-control)',
        fontSize: 15,
      }}
    >
      Hay una versión nueva
      <button
        onClick={() => void updateServiceWorker(true)}
        style={{
          padding: '0 16px',
          border: `1px solid var(--hairline-firm)`,
          borderRadius: 'var(--radius-control)',
          fontWeight: 500,
        }}
      >
        Recargar
      </button>
    </div>
  );
}
