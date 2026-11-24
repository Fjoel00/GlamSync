import React from 'react';
import { useSyncStatus } from '../../sync/useSyncStatus';
import { Wifi, WifiOff, RefreshCw, AlertCircle } from 'lucide-react';

export const SyncStatusBadge: React.FC = () => {
  const { isOnline, isSyncing, pendingCount, errorCount, triggerSync } = useSyncStatus();

  return (
    <div className="flex items-center gap-2">
      {/* Indicador de red */}
      <div
        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider ${
          isOnline
            ? 'bg-emerald-950/70 text-emerald-400 border border-emerald-500/30'
            : 'bg-amber-950/70 text-amber-400 border border-amber-500/30 animate-pulse'
        }`}
      >
        {isOnline ? (
          <>
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
            <Wifi className="w-3 h-3 text-emerald-400" />
            <span className="hidden sm:inline">Online</span>
          </>
        ) : (
          <>
            <span className="w-2 h-2 rounded-full bg-amber-400"></span>
            <WifiOff className="w-3 h-3 text-amber-400" />
            <span>Offline</span>
          </>
        )}
      </div>

      {/* Botón de sincronización con contador */}
      <button
        type="button"
        onClick={triggerSync}
        disabled={isSyncing || (!isOnline && pendingCount === 0)}
        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold transition active:scale-95 ${
          pendingCount > 0
            ? 'bg-coral-500 text-white hover:bg-coral-600 shadow-sm animate-pulse'
            : 'bg-white/10 text-slate-200 hover:bg-white/20 border border-white/10'
        } disabled:opacity-50`}
        title={pendingCount > 0 ? `${pendingCount} operaciones pendientes de subir` : 'Todo sincronizado'}
      >
        <RefreshCw className={`w-3 h-3 ${isSyncing ? 'animate-spin' : ''}`} />
        <span>
          {isSyncing ? 'Sync...' : `Sync ${pendingCount > 0 ? `(${pendingCount})` : 'OK'}`}
        </span>
      </button>

      {errorCount > 0 && (
        <span
          className="flex items-center gap-1 bg-red-950/80 text-red-400 border border-red-500/30 px-2 py-0.5 rounded-full text-[10px] font-bold"
          title={`${errorCount} errores de sincronización`}
        >
          <AlertCircle className="w-3 h-3 text-red-400" />
          <span>{errorCount}</span>
        </span>
      )}
    </div>
  );
};
