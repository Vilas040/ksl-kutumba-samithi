import { useCallback, useEffect, useState } from 'react';

const STORAGE_KEY = 'ksl_member_nicknames';
const EVENT_KEY = 'ksl:nicknames-updated';

/**
 * Load local nicknames from localStorage.
 */
export function loadLocalNicknames() {
  if (typeof window === 'undefined' || !window.localStorage) {
    return {};
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return typeof parsed === 'object' && parsed !== null ? parsed : {};
  } catch {
    return {};
  }
}

/**
 * Save a nickname for a user locally and broadcast the update.
 */
export function saveLocalNickname(targetId, nickname) {
  if (!targetId || typeof window === 'undefined' || !window.localStorage) return;
  const trimmed = String(nickname || '').trim();
  const current = loadLocalNicknames();

  if (!trimmed) {
    delete current[targetId];
  } else {
    current[targetId] = trimmed.slice(0, 40);
  }

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
    window.dispatchEvent(new CustomEvent(EVENT_KEY, { detail: { targetId, nickname: current[targetId] || null } }));
  } catch {
    // Non-fatal quota error
  }
}

/**
 * Remove a nickname for a user.
 */
export function removeLocalNickname(targetId) {
  saveLocalNickname(targetId, '');
}

/**
 * Resolves the display name for a member, giving priority to custom nickname.
 */
export function resolveDisplayName(targetId, fallbackName, nicknamesMap = {}) {
  const custom = nicknamesMap?.[targetId]?.trim();
  const original = String(fallbackName || 'KSL Member').trim();

  if (custom) {
    return {
      displayName: custom,
      realName: original,
      isCustom: true,
      formatted: `${custom} (${original})`,
    };
  }

  return {
    displayName: original,
    realName: original,
    isCustom: false,
    formatted: original,
  };
}

/**
 * Syncs nickname with remote Supabase table/RPC if available.
 */
export async function syncNicknameWithRemote(supabase, targetId, nickname) {
  if (!supabase || !targetId) return;
  const trimmed = String(nickname || '').trim().slice(0, 40);

  // 1. Always update local storage first for zero-latency UI
  saveLocalNickname(targetId, trimmed);

  try {
    // Try set_member_nickname RPC
    const { error: rpcErr } = await supabase.rpc('set_member_nickname', {
      p_target_id: targetId,
      p_nickname: trimmed || null,
    });
    if (!rpcErr) return;
  } catch {
    // Non-fatal, local storage has it
  }
}

/**
 * React hook to access and manage member nicknames.
 */
export function useMemberNicknames(supabase = null) {
  const [nicknames, setNicknames] = useState(() => loadLocalNicknames());

  useEffect(() => {
    function handleUpdate() {
      setNicknames(loadLocalNicknames());
    }

    if (typeof window !== 'undefined') {
      window.addEventListener(EVENT_KEY, handleUpdate);
      window.addEventListener('storage', handleUpdate);
    }

    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener(EVENT_KEY, handleUpdate);
        window.removeEventListener('storage', handleUpdate);
      }
    };
  }, []);

  // Fetch remote nicknames on mount if supabase is available
  useEffect(() => {
    if (!supabase) return;
    let active = true;

    async function loadRemote() {
      try {
        const { data, error } = await supabase.rpc('get_my_nicknames');
        if (!error && Array.isArray(data) && active) {
          const remoteMap = {};
          data.forEach((row) => {
            if (row.target_id && row.nickname) {
              remoteMap[row.target_id] = row.nickname;
            }
          });
          const merged = { ...loadLocalNicknames(), ...remoteMap };
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
          setNicknames(merged);
        }
      } catch {
        // Non-fatal
      }
    }

    loadRemote();
    return () => {
      active = false;
    };
  }, [supabase]);

  const setNickname = useCallback(
    async (targetId, name) => {
      await syncNicknameWithRemote(supabase, targetId, name);
      setNicknames(loadLocalNicknames());
    },
    [supabase]
  );

  const removeNickname = useCallback(
    async (targetId) => {
      await syncNicknameWithRemote(supabase, targetId, '');
      setNicknames(loadLocalNicknames());
    },
    [supabase]
  );

  const getDisplayName = useCallback(
    (targetId, fallbackName) => {
      return resolveDisplayName(targetId, fallbackName, nicknames);
    },
    [nicknames]
  );

  return {
    nicknames,
    setNickname,
    removeNickname,
    getDisplayName,
  };
}

