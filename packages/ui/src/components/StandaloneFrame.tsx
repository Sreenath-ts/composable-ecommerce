import type { ReactNode } from 'react';

// Only used when a remote runs on its own port; inside the shell, the shell's layout provides this.
export function StandaloneFrame({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-canvas px-4 py-6 text-ink">
      <div className="mx-auto w-full max-w-6xl">{children}</div>
    </div>
  );
}
