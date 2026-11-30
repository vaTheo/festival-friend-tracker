// The header sync indicator (004 FR-019, contracts/ui.md "Sync indicator"): an icon alone while in
// sync or sending, words only when they matter (offline, with the waiting changes counted).
import { CloudCheckIcon, CloudOffIcon, RefreshCwIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { SyncView } from '@/sync/engine'

function offlineText(pending: number): string {
  if (pending === 0) return 'Hors ligne'
  return `Hors ligne · ${pending} ${pending === 1 ? 'modification' : 'modifications'} en attente`
}

export function SyncStatus({ status, pending, className }: SyncView & { className?: string }) {
  return (
    <div
      data-testid="sync-status"
      role="status"
      data-sync-state={status}
      data-pending={pending}
      className={cn('flex min-w-0 items-center gap-1.5 text-[13px] leading-tight font-semibold text-sand', className)}
    >
      {status === 'synced' && (
        <>
          <CloudCheckIcon aria-hidden className="size-5 shrink-0" />
          <span className="sr-only">Synchronisé</span>
        </>
      )}
      {status === 'syncing' && (
        <>
          <RefreshCwIcon aria-hidden className="size-[18px] shrink-0 motion-safe:animate-spin" />
          <span className="sr-only">Synchronisation…</span>
        </>
      )}
      {status === 'offline' && (
        <>
          <CloudOffIcon aria-hidden className="size-5 shrink-0" />
          <span>{offlineText(pending)}</span>
        </>
      )}
    </div>
  )
}
