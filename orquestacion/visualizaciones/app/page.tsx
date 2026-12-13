type Backend = { ready?: boolean; docker?: string; database?: string | null; starting?: boolean; instance?: string | null }
type Trace = { id: number; time: number; channel: string; test: boolean; method: string; path: string; backend: number | null; status: number | null; ms: number | null }
type State = { enabled: Record<string, boolean[]>; selected: Record<string, number | null>; backends: Backend[]; frontend: boolean; last: { mobile: number | null }; urls: Record<string, string>; backendPorts: string[]; count: number; history: Trace[] }

function Form({ action, label, kind = '' }: { action: string; label: string; kind?: string }) {
  return <form method="post" action={action}><button className={kind}>{label}</button></form>
}
function Badge({ text, ok }: { text: string; ok?: boolean }) {
  return <span className={'badge ' + (ok ? 'up' : '')}>{text}</span>
}
function BackendNode({ b, i, port }: { b: Backend; i: number; port: string }) {
  const running = ['running', 'restarting'].includes(b.docker || '')
  const missing = b.docker === 'missing'
  return <div className="node"><strong>▣ &nbsp; Backend {i + 1}</strong><small>Spring Boot · :{port}</small>
    {b.instance ? <small>{b.instance}</small> : null}
    {missing
      ? <><Badge text="No creado" /><small>Prepáralo con el comando del README</small></>
      : <><Badge text={b.starting ? 'Arrancando…' : b.ready ? 'En línea' : running ? 'Sin respuesta' : 'Apagado'} ok={!b.starting && b.ready} />
        <Form action={running ? '/confirm/' + i : '/power/start/' + i} label={running ? 'Apagar' : 'Encender'} /></>}</div>
}
function Routes({ state, channel }: { state: State; channel: string }) {
  return <>{[0, 1].map(i => {
    const on = state.enabled[channel][i]
    const active = state.selected[channel] === i
    return <div key={i} className={'route ' + (active ? 'active' : on ? 'standby' : 'cut')}>
      <span>Backend {i + 1} · {active ? 'En uso' : on ? 'Habilitada' : 'Cortada'}</span>
      <Form action={'/route/' + channel + '/' + i + '/' + (on ? 'off' : 'on')} label={on ? 'Quitar' : 'Agregar'} />
    </div>
  })}</>
}
export default async function Page() {
  let state: State
  try {
    const response = await fetch(`${process.env.PANEL_URL ?? 'http://127.0.0.1:9191'}/state`, { cache: 'no-store', signal: AbortSignal.timeout(3000) })
    if (!response.ok) throw new Error()
    state = await response.json()
  } catch {
    return <main className="wrap"><section className="traffic"><h1>Sin conexión con operaciones</h1><p>Comprueba que el servicio Python esté activo.</p></section></main>
  }
  const running = state.backends.some(b => ['running', 'restarting'].includes(b.docker || ''))
  const webUrl = state.urls.web ?? 'http://localhost:7071'
  const mobileActive = state.last.mobile !== null && Date.now() - state.last.mobile < 60000
  const db = state.backends.some(b => b.database === 'UP')
  return <><header><div className="wrap"><b>🍔 &nbsp; Estación Burger</b><span>Orquestación</span><span className="live">● &nbsp; En vivo</span></div></header>
    <main className="wrap"><div className="heading"><h1>Mapa de conexiones</h1><div className="actions">
      <Form action={running ? '/confirm/both' : '/power/start/both'} label={running ? 'Apagar ambos' : 'Encender ambos'} kind={running ? 'danger' : ''} />
      <Form action="/test" label="▶  Probar flujo" kind="primary" /></div></div>
      <section className="canvas"><div className="map"><div className="clients">
        <div className="node"><strong>▣ &nbsp; Frontend</strong><small>Next.js · Web · :7071</small><Badge text={state.frontend ? 'En línea' : 'Sin respuesta'} ok={state.frontend} /><a href={webUrl} target="_blank">Abrir web</a></div>
        <div className="node"><strong>▯ &nbsp; App móvil</strong><small>React Native · Expo · :2325</small><Badge text={mobileActive ? 'Tráfico reciente' : 'Sin tráfico reciente'} ok={mobileActive} /></div></div>
        <div className="paths"><h3>Conexiones web</h3><Routes state={state} channel="web" /><h3>Conexiones móvil</h3><Routes state={state} channel="mobile" /></div>
        <div className="servers">{state.backends.map((b, i) => <BackendNode key={i} b={b} i={i} port={state.backendPorts[i] ?? (i ? '8082' : '8080')} />)}</div>
        <div className="database"><div className="node"><strong>▤ &nbsp; PostgreSQL</strong><small>Base compartida</small><Badge text={db ? 'Conectada' : 'Sin datos'} ok={db} /></div></div>
      </div><div className="legend">● En uso &nbsp;&nbsp; ◌ Habilitada &nbsp;&nbsp; ○ Cortada &nbsp;&nbsp; · &nbsp;&nbsp; Estado actualizado cada 5 segundos</div></section>
      <section className="traffic"><h2>Peticiones <span>{state.count}</span></h2><div className="scroll"><table><thead><tr><th>Hora</th><th>Origen</th><th>Petición</th><th>Destino</th><th>Estado</th><th>Duración</th></tr></thead>
        <tbody>{state.history.length ? state.history.map(r => <tr key={r.id}><td>{new Date(r.time).toLocaleTimeString('es-EC', { timeZone: 'America/Guayaquil', hour12: false })}</td><td>{r.channel === 'web' ? 'Web' : 'Móvil'}{r.test ? ' · Prueba' : ''}</td><td>{r.method} {r.path}</td><td>{r.backend === null ? 'Sin ruta' : 'Backend ' + (r.backend + 1)}</td><td>{r.status ?? 'En curso'}</td><td>{r.ms === null ? '—' : r.ms + ' ms'}</td></tr>) : <tr><td colSpan={6}>Esperando peticiones. Pulsa Probar flujo para comenzar.</td></tr>}</tbody></table></div></section>
      <p className="note">Las conexiones afectan al tráfico que pasa por los puertos de presentación. El estado de PostgreSQL proviene de los backends.</p></main></>
}
