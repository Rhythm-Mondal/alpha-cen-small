import { LogoMark } from './Icons.jsx';

function StatusPill({ label, configured, loading, hint }) {
  let tone = 'border-line bg-surface/70 text-muted';
  let dot = 'bg-line-strong';
  let state = 'checking';

  if (!loading && configured) {
    tone = 'border-pine-100 bg-pine-50/80 text-pine-800';
    dot = 'bg-pine-500';
    state = 'ready';
  }
  if (!loading && !configured) {
    tone = 'border-attention-line bg-attention-soft text-attention';
    dot = 'bg-attention';
    state = 'setup';
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[11px] font-semibold sm:px-3 ${tone}`}
      title={hint}
    >
      <span
        className={`size-1.5 rounded-full ${dot} ${loading ? 'animate-pulse' : ''}`}
        aria-hidden="true"
      />
      <span>{label}</span>
      <span className="hidden text-[10px] font-medium opacity-65 lg:inline">
        {loading ? 'checking' : state}
      </span>
    </span>
  );
}

export function AppHeader({ config, bootStatus }) {
  const loading = bootStatus === 'loading';
  const hasConfig = Boolean(config);

  return (
    <header className="mx-auto w-full max-w-6xl px-4 pt-5 sm:px-6 sm:pt-7 lg:px-8">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <LogoMark className="size-8 shrink-0 text-pine-800 sm:size-9" />
          <div className="min-w-0">
            <p className="text-[15px] font-bold tracking-[-0.02em] text-ink sm:text-base">
              Invoice Intake
            </p>
            <p className="hidden text-[10px] font-medium uppercase tracking-[0.15em] text-muted sm:block">
              Read · review · post
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <StatusPill
            label="Mindee"
            loading={loading}
            configured={hasConfig ? config.mindeeConfigured : false}
            hint={
              loading
                ? 'Checking server configuration'
                : config?.mindeeConfigured
                  ? 'Mindee extraction is configured on the server'
                  : 'Add MINDEE_API_KEY and MINDEE_MODEL_ID to .env and restart'
            }
          />
          <StatusPill
            label="Accounting"
            loading={loading}
            configured={hasConfig ? config.accountingConfigured : false}
            hint={
              loading
                ? 'Checking server configuration'
                : config?.accountingConfigured
                  ? 'The accounting API key is configured on the server'
                  : 'Add ACCOUNTING_API_KEY to .env and restart'
            }
          />
        </div>
      </div>
    </header>
  );
}
