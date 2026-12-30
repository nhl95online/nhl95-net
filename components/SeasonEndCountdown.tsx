'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Clock, Trophy, Calendar, Edit3, Check, X } from 'lucide-react';
import { useCoachAuth } from '@/lib/coach-auth';

interface SeasonEndCountdownProps {
  leagueId: number | string;
  seasonLabel?: string;
  variant?: 'dark' | 'light';
}

function toLocalInputValue(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function SeasonEndCountdown({
  leagueId,
  seasonLabel,
  variant = 'dark',
}: SeasonEndCountdownProps) {
  const { isLoggedIn } = useCoachAuth();
  const [seasonEndDate, setSeasonEndDate] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [isEditing, setIsEditing] = useState(false);
  const [draftDate, setDraftDate] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const fetchEndDate = useCallback(async () => {
    if (!leagueId) return;
    try {
      const res = await fetch(`/api/season-end-date?leagueId=${encodeURIComponent(String(leagueId))}`, {
        cache: 'no-store',
      });
      if (!res.ok) return;
      const data = await res.json();
      setSeasonEndDate(data.seasonEndDate || null);
      setDraftDate(toLocalInputValue(data.seasonEndDate || null));
    } catch {
      // ignore transient network errors
    }
  }, [leagueId]);

  useEffect(() => {
    fetchEndDate();
  }, [fetchEndDate]);

  useEffect(() => {
    if (!seasonEndDate) return;
    setNowMs(Date.now());
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [seasonEndDate]);

  const handleSave = async () => {
    setIsSaving(true);
    setSaveError(null);
    try {
      const isoValue = draftDate ? new Date(draftDate).toISOString() : null;
      const res = await fetch('/api/season-end-date', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leagueId: Number(leagueId), seasonEndDate: isoValue }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save end date');
      }
      setSeasonEndDate(data.seasonEndDate || null);
      setIsEditing(false);
    } catch (err: any) {
      setSaveError(err?.message || 'Error saving date');
    } finally {
      setIsSaving(false);
    }
  };

  const handleClear = async () => {
    setIsSaving(true);
    setSaveError(null);
    try {
      const res = await fetch('/api/season-end-date', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leagueId: Number(leagueId), seasonEndDate: null }),
      });
      if (res.ok) {
        setSeasonEndDate(null);
        setDraftDate('');
        setIsEditing(false);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const targetMs = seasonEndDate ? new Date(seasonEndDate).getTime() : null;
  const remainingMs = targetMs !== null && !Number.isNaN(targetMs) ? targetMs - nowMs : null;
  const isExpired = remainingMs !== null && remainingMs <= 0;

  let countdownStr = '';
  if (remainingMs !== null && remainingMs > 0) {
    const totalSec = Math.floor(remainingMs / 1000);
    const days = Math.floor(totalSec / 86400);
    const hrs = Math.floor((totalSec % 86400) / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    const pad = (n: number) => String(n).padStart(2, '0');
    countdownStr = `${days}d ${pad(hrs)}h ${pad(mins)}m ${pad(secs)}s`;
  }

  const isDark = variant === 'dark';
  const boxClass = isDark
    ? 'border border-neutral-700 bg-neutral-900/90 text-white p-2.5'
    : 'border border-slate-300 bg-white text-slate-900 px-3 py-2 rounded shadow-xs';

  return (
    <div className={boxClass}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {isExpired ? (
            <Trophy className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          ) : (
            <Clock className={`w-3.5 h-3.5 shrink-0 ${isDark ? 'text-amber-400' : 'text-amber-600'}`} />
          )}
          <span className={`text-[10px] font-mono font-black uppercase tracking-wider truncate ${isDark ? 'text-neutral-300' : 'text-slate-600'}`}>
            {seasonLabel ? `${seasonLabel} ` : ''}
            {isExpired ? 'Playoffs Active' : 'Season End Countdown'}
          </span>
        </div>

        {isLoggedIn && !isEditing && (
          <button
            type="button"
            onClick={() => {
              setDraftDate(toLocalInputValue(seasonEndDate));
              setSaveError(null);
              setIsEditing(true);
            }}
            className={`text-[9px] font-mono font-bold uppercase flex items-center gap-1 px-1.5 py-0.5 border cursor-pointer shrink-0 ${
              isDark
                ? 'border-neutral-600 text-neutral-300 hover:border-amber-400 hover:text-amber-300'
                : 'border-slate-300 text-slate-600 hover:border-slate-900 hover:text-slate-900 rounded'
            }`}
            title="Set Season End Date (triggers bot Playoff flip)"
          >
            <Edit3 className="w-2.5 h-2.5" />
            {seasonEndDate ? 'Edit' : 'Set Date'}
          </button>
        )}
      </div>

      {!isEditing ? (
        <div className="mt-1.5">
          {isExpired ? (
            <div className="flex items-center justify-between gap-2">
              <span className="bg-amber-400 text-black font-mono text-[10px] font-black uppercase px-1.5 py-0.5">
                PLAYOFFS TRIGGERED
              </span>
              <span className={`text-[10px] font-mono ${isDark ? 'text-neutral-400' : 'text-slate-500'}`}>
                Ended {new Date(seasonEndDate!).toLocaleDateString()}
              </span>
            </div>
          ) : seasonEndDate ? (
            <div>
              <div className={`font-mono font-black text-base tracking-tight ${isDark ? 'text-amber-400' : 'text-slate-900'}`}>
                {countdownStr}
              </div>
              <div className={`text-[9px] font-mono mt-0.5 flex items-center gap-1 ${isDark ? 'text-neutral-400' : 'text-slate-500'}`}>
                <Calendar className="w-2.5 h-2.5 shrink-0" />
                <span>Ends {new Date(seasonEndDate).toLocaleString()} &bull; Bot flips to Playoffs at 0:00</span>
              </div>
            </div>
          ) : (
            <div className={`text-[10px] font-mono italic ${isDark ? 'text-neutral-500' : 'text-slate-400'}`}>
              No regular-season end date set.
            </div>
          )}
        </div>
      ) : (
        <div className="mt-2 space-y-1.5">
          <input
            type="datetime-local"
            value={draftDate}
            onChange={(e) => setDraftDate(e.target.value)}
            className={`w-full text-[11px] font-mono px-2 py-1 border focus:outline-none ${
              isDark
                ? 'bg-neutral-950 border-neutral-600 text-white'
                : 'bg-white border-slate-300 text-slate-900 rounded'
            }`}
          />
          {saveError && (
            <div className="text-[10px] text-red-400 font-mono">{saveError}</div>
          )}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={isSaving}
              onClick={handleSave}
              className="flex-1 bg-amber-400 text-black font-mono text-[10px] font-black uppercase py-1 px-2 flex items-center justify-center gap-1 cursor-pointer hover:brightness-110 disabled:opacity-50"
            >
              <Check className="w-3 h-3" />
              Save
            </button>
            {seasonEndDate && (
              <button
                type="button"
                disabled={isSaving}
                onClick={handleClear}
                className={`font-mono text-[10px] font-bold uppercase py-1 px-2 border cursor-pointer disabled:opacity-50 ${
                  isDark ? 'border-neutral-600 text-neutral-300 hover:text-white' : 'border-slate-300 text-slate-700'
                }`}
              >
                Clear
              </button>
            )}
            <button
              type="button"
              disabled={isSaving}
              onClick={() => setIsEditing(false)}
              aria-label="Cancel"
              className={`p-1 border cursor-pointer ${
                isDark ? 'border-neutral-700 text-neutral-400 hover:text-white' : 'border-slate-300 text-slate-500'
              }`}
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
