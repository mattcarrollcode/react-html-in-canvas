import { TestLayout } from './TestLayout.jsx';

// NotImplemented — placeholder used by stub test pages until their real
// implementation lands. Keeps the app navigable and the build green.
export function NotImplemented({ id, planRef, title, priority, blurb }) {
  return (
    <TestLayout
      id={id}
      planRef={planRef}
      priority={priority}
      title={title}
      hypothesis={blurb}
      method="(pending implementation)"
    >
      <div
        style={{
          padding: 40,
          border: '1px dashed var(--border-bright)',
          borderRadius: 8,
          color: 'var(--text-dim)',
          maxWidth: 480,
        }}
      >
        <div style={{ fontSize: 32, marginBottom: 8 }}>🚧</div>
        <p>
          This test page (<code>{planRef}</code>) is scaffolded but not yet
          implemented.
        </p>
        <p className="muted">
          It will use <code>CanvasStage</code> + <code>usePaintBridge</code> like
          tests 5.1 and 5.2.
        </p>
      </div>
    </TestLayout>
  );
}
