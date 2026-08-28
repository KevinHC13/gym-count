const TYPE_SCALE = [
  { rol: 'Número de sesión', px: 56, cls: 'num', muestra: '102.5' },
  { rol: 'Número secundario', px: 32, cls: 'num', muestra: '47.5' },
  { rol: 'Título de pantalla', px: 24, cls: 'num', muestra: 'Press de banca' },
  { rol: 'Nombre de ejercicio', px: 17, cls: '', muestra: 'Remo con mancuerna' },
  { rol: 'Cuerpo', px: 15, cls: '', muestra: 'Completaste el rango' },
  { rol: 'Etiqueta y referencia', px: 13, cls: '', muestra: '← 42.5 kg × 8' },
  { rol: 'Unidad y dato mono', px: 11, cls: 'unit', muestra: 'KG · 1:47' },
] as const;

const PLATES = [
  { kg: '25', token: '--plate-25', hex: '#C8322C' },
  { kg: '20', token: '--plate-20', hex: '#1F5FBF' },
  { kg: '15', token: '--plate-15', hex: '#E0A81C' },
  { kg: '10', token: '--plate-10', hex: '#3C8C46' },
  { kg: '5', token: '--plate-5', hex: '#E8E4D9' },
  { kg: '2.5', token: '--plate-2-5', hex: '#2B2C29' },
  { kg: '1.25', token: '--plate-1-25', hex: '#9A9C94' },
] as const;

const SURFACES = [
  { nombre: 'canvas', token: '--canvas', hex: '#17181A' },
  { nombre: 'surface', token: '--surface', hex: '#1E2023' },
  { nombre: 'surface-raised', token: '--surface-raised', hex: '#262A2D' },
] as const;

const TEXTOS = [
  { nombre: 'chalk', token: '--chalk', hex: '#E8E4D9', contraste: '13.2:1' },
  { nombre: 'iron', token: '--iron', hex: '#9A9C94', contraste: '5.1:1' },
  { nombre: 'iron-dim', token: '--iron-dim', hex: '#6A6C66', contraste: '2.6:1' },
] as const;

const Section = ({ titulo, children }: { titulo: string; children: React.ReactNode }) => (
  <section style={{ marginBottom: 'calc(var(--row-gap) * 2)' }}>
    <h2 className="unit" style={{ margin: '0 0 12px' }}>
      {titulo}
    </h2>
    {children}
  </section>
);

export function TokensPage() {
  return (
    <main style={{ padding: 'var(--gutter)', maxWidth: 560, margin: '0 auto' }}>
      <h1 className="num" style={{ fontSize: 24, margin: '0 0 var(--row-gap)' }}>
        Tokens
      </h1>

      <Section titulo="Escala tipográfica">
        {TYPE_SCALE.map((t) => (
          <div key={t.rol} style={{ padding: '12px 0', borderTop: '1px solid var(--hairline)' }}>
            <div style={{ fontSize: 13, color: 'var(--iron)' }}>
              {t.rol} · {t.px}px
            </div>
            <div className={t.cls} style={{ fontSize: t.px, lineHeight: 1.1 }}>
              {t.muestra}
            </div>
          </div>
        ))}
      </Section>

      <Section titulo="Número con unidad">
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          <span className="num" style={{ fontSize: 56 }}>
            102.5
          </span>
          <span className="unit">kg</span>
          <span className="num" style={{ fontSize: 56, marginLeft: 16 }}>
            ×
          </span>
          <span className="num" style={{ fontSize: 56 }}>
            8
          </span>
        </div>
        <p style={{ fontSize: 13, color: 'var(--iron)', margin: '8px 0 0' }}>
          Los dígitos deben ser tabulares: 111.1 y 888.8 ocupan lo mismo.
        </p>
        <div className="num" style={{ fontSize: 32 }}>
          111.1
        </div>
        <div className="num" style={{ fontSize: 32 }}>
          888.8
        </div>
      </Section>

      <Section titulo="Discos">
        {PLATES.map((p) => (
          <div
            key={p.kg}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              padding: '8px 0',
              borderTop: '1px solid var(--hairline)',
            }}
          >
            <span
              style={{
                width: 40,
                height: 24,
                background: `var(${p.token})`,
                borderRadius: 2,
                flexShrink: 0,
              }}
            />
            <span className="num" style={{ fontSize: 17, minWidth: 56 }}>
              {p.kg} kg
            </span>
            <span className="unit">{p.hex}</span>
          </div>
        ))}
      </Section>

      <Section titulo="Barra de discos">
        <div style={{ fontSize: 13, color: 'var(--iron)', marginBottom: 6 }}>
          102.5 kg con barra de 20: 25 · 20 · 15 · 2.5 por lado
        </div>
        <div style={{ display: 'flex', gap: 1, height: 6 }}>
          <span style={{ flex: 25, background: 'var(--plate-25)' }} />
          <span style={{ flex: 20, background: 'var(--plate-20)' }} />
          <span style={{ flex: 15, background: 'var(--plate-15)' }} />
          <span style={{ flex: 2.5, background: 'var(--plate-2-5)' }} />
        </div>
      </Section>

      <Section titulo="Superficies">
        {SURFACES.map((s) => (
          <div
            key={s.nombre}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              padding: 12,
              background: `var(${s.token})`,
              border: '1px solid var(--hairline)',
              marginBottom: 4,
            }}
          >
            <span style={{ fontSize: 15, flex: 1 }}>{s.nombre}</span>
            <span className="unit">{s.hex}</span>
          </div>
        ))}
      </Section>

      <Section titulo="Texto y contraste sobre canvas">
        {TEXTOS.map((t) => (
          <div
            key={t.nombre}
            style={{
              display: 'flex',
              alignItems: 'baseline',
              gap: 12,
              padding: '8px 0',
              borderTop: '1px solid var(--hairline)',
            }}
          >
            <span style={{ color: `var(${t.token})`, fontSize: 15, flex: 1 }}>
              {t.nombre} — texto de muestra
            </span>
            <span className="unit">{t.contraste}</span>
          </div>
        ))}
      </Section>

      <Section titulo="Estado">
        <div style={{ display: 'flex', gap: 16, alignItems: 'baseline' }}>
          <span style={{ color: 'var(--record)', fontSize: 13 }}>↑ récord</span>
          <span style={{ color: 'var(--timer)', fontSize: 13 }}>descanso 1:47</span>
          <span style={{ color: 'var(--ok)', fontSize: 13 }}>sincronizado</span>
          <span style={{ color: 'var(--iron)', fontSize: 13 }}>sin conexión</span>
        </div>
      </Section>

      <Section titulo="Serie activa (inversión)">
        <div
          style={{
            display: 'flex',
            alignItems: 'baseline',
            gap: 12,
            padding: '12px 16px',
            background: 'var(--chalk)',
            color: 'var(--canvas)',
            borderLeft: '3px solid var(--canvas)',
          }}
        >
          <span style={{ fontSize: 13 }}>2</span>
          <span className="num" style={{ fontSize: 56 }}>
            42.5
          </span>
          <span className="unit" style={{ color: 'var(--canvas)' }}>
            kg
          </span>
        </div>
        <p style={{ fontSize: 13, color: 'var(--iron)', margin: '8px 0 0' }}>
          Única superficie clara de la app. Ver documento 05 §1.4.
        </p>
      </Section>
    </main>
  );
}
