import { useState, useMemo, useEffect, useRef } from 'react';
import { X, Search, RotateCcw, Loader2, Sparkles, Check } from 'lucide-react';
import { EMOJI_CATEGORIES, getRecentEmojis, recordRecentEmoji } from '../lib/emojiData';
import {
  DEFAULT_QUICK_REACTIONS,
  updateQuickReactionSlots,
  isValidEmoji,
} from '../lib/reactionHelpers';
import { useScrollLock } from '../hooks/useScrollLock';

export default function EmojiPickerSheet({
  isOpen,
  onClose,
  quickReactions = DEFAULT_QUICK_REACTIONS,
  onSelectEmoji,
  onSaveQuickReactions,
  isSavingQuickReactions = false,
}) {
  useScrollLock(isOpen);

  // Modes: 'react' | 'customize'
  const [mode, setMode] = useState('react');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState(EMOJI_CATEGORIES[0].id);

  // Customize mode slots state
  const [selectedSlotIndex, setSelectedSlotIndex] = useState(0);
  const [customSlots, setCustomSlots] = useState(quickReactions);
  const [customizeNotice, setCustomizeNotice] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const scrollContainerRef = useRef(null);
  const searchInputRef = useRef(null);
  const categoryRefs = useRef({});

  // Sync customSlots when quickReactions prop changes
  useEffect(() => {
    if (Array.isArray(quickReactions) && quickReactions.length === 4) {
      setCustomSlots(quickReactions);
    }
  }, [quickReactions]);

  // Reset state on open
  useEffect(() => {
    if (isOpen) {
      setMode('react');
      setSearchQuery('');
      setCustomizeNotice('');
      setErrorMessage('');
      setCustomSlots(quickReactions);
      setSelectedSlotIndex(0);
    }
  }, [isOpen, quickReactions]);

  const recents = useMemo(() => {
    return getRecentEmojis();
  }, [isOpen]);

  // Search filter
  const filteredCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return EMOJI_CATEGORIES;

    return EMOJI_CATEGORIES.map((cat) => {
      const matched = cat.emojis.filter((e) => {
        return (
          e.name.toLowerCase().includes(q) ||
          e.keywords.some((k) => k.toLowerCase().includes(q))
        );
      });
      return {
        ...cat,
        emojis: matched,
      };
    }).filter((cat) => cat.emojis.length > 0);
  }, [searchQuery]);

  const hasSlotChanges = useMemo(() => {
    return (
      customSlots.length === 4 &&
      customSlots.some((emoji, idx) => emoji !== quickReactions[idx])
    );
  }, [customSlots, quickReactions]);

  if (!isOpen) return null;

  const handleEmojiClick = (emoji) => {
    if (mode === 'react') {
      recordRecentEmoji(emoji);
      onSelectEmoji?.(emoji);
      onClose();
    } else {
      // Customize mode: slot assignment
      const { newSlots, changed, swapped } = updateQuickReactionSlots(
        customSlots,
        selectedSlotIndex,
        emoji
      );
      if (changed) {
        setCustomSlots(newSlots);
        if (swapped) {
          setCustomizeNotice(`Swapped ${emoji} into slot ${selectedSlotIndex + 1}`);
        } else {
          setCustomizeNotice('');
        }
        // Advance selection to next slot cyclically
        setSelectedSlotIndex((prev) => (prev + 1) % 4);
      }
    }
  };

  const handleResetDefaults = () => {
    setCustomSlots([...DEFAULT_QUICK_REACTIONS]);
    setSelectedSlotIndex(0);
    setCustomizeNotice('Reset to default reactions');
  };

  const handleSaveCustomSlots = async () => {
    setErrorMessage('');
    try {
      await onSaveQuickReactions?.(customSlots);
      setMode('react');
    } catch (err) {
      setErrorMessage(err?.message || 'Could not save quick reactions. Please try again.');
    }
  };

  const scrollToCategory = (categoryId) => {
    setActiveCategory(categoryId);
    const targetEl = categoryRefs.current[categoryId];
    if (targetEl && scrollContainerRef.current) {
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="emoji-sheet-title"
      className="fixed inset-0 z-50 flex flex-col justify-end bg-black/60 backdrop-blur-xs transition-opacity duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl mx-auto rounded-t-3xl bg-[var(--ksl-surface)] border-t border-[var(--ksl-border)] shadow-2xl flex flex-col overflow-hidden max-h-[85dvh] min-h-[75dvh] animate-in slide-in-from-bottom duration-250 ease-out"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 16px)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag handle */}
        <div className="w-full pt-3 pb-1 flex justify-center items-center shrink-0">
          <div className="w-12 h-1.5 rounded-full bg-[var(--ksl-border-strong)]/60" />
        </div>

        {/* Sheet Header */}
        <div className="px-4 py-2.5 flex items-center justify-between border-b border-[var(--ksl-border)] shrink-0">
          <div>
            <h2 id="emoji-sheet-title" className="text-base font-bold text-[var(--ksl-text-primary)]">
              {mode === 'react' ? 'React to message' : 'Customize quick reactions'}
            </h2>
            <p className="text-xs text-[var(--ksl-text-muted)] mt-0.5">
              {mode === 'react'
                ? 'Choose an emoji or edit your quick bar'
                : 'Tap a slot, then pick an emoji below'}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close emoji picker"
            className="w-11 h-11 rounded-full flex items-center justify-center text-[var(--ksl-text-muted)] hover:text-[var(--ksl-text-primary)] hover:bg-[var(--ksl-surface-muted)] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Quick Reactions Bar / Custom Slot Bar */}
        <div className="px-4 py-3 bg-[var(--ksl-surface-muted)]/50 border-b border-[var(--ksl-border)] shrink-0">
          {mode === 'react' ? (
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold text-[var(--ksl-text-muted)] uppercase tracking-wider">
                  Quick
                </span>
                <div className="flex items-center gap-1.5">
                  {quickReactions.map((emoji, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleEmojiClick(emoji)}
                      className="w-10 h-10 rounded-xl bg-[var(--ksl-surface)] border border-[var(--ksl-border)] hover:border-[var(--ksl-accent)] active:scale-95 flex items-center justify-center text-xl shadow-xs transition-transform cursor-pointer"
                      title={emoji}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setMode('customize');
                  setCustomSlots([...quickReactions]);
                  setSelectedSlotIndex(0);
                  setCustomizeNotice('');
                  setErrorMessage('');
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-[var(--ksl-accent)] hover:bg-[var(--ksl-accent)]/10 transition-colors cursor-pointer"
              >
                Customize
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="grid grid-cols-4 gap-2.5 flex-1 max-w-[280px]">
                  {customSlots.map((emoji, idx) => {
                    const isSelected = selectedSlotIndex === idx;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setSelectedSlotIndex(idx)}
                        className={`w-14 h-14 rounded-2xl flex flex-col items-center justify-center text-2xl transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-[var(--ksl-surface)] ring-3 ring-[var(--ksl-accent)] shadow-md scale-105'
                            : 'bg-[var(--ksl-surface)]/80 border border-[var(--ksl-border)] opacity-85 hover:opacity-100'
                        }`}
                        aria-label={`Slot ${idx + 1}: ${emoji}. ${isSelected ? 'Selected' : 'Tap to select'}`}
                      >
                        <span>{emoji}</span>
                        <span className="text-[9px] font-bold text-[var(--ksl-text-muted)] -mt-0.5">
                          #{idx + 1}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={handleResetDefaults}
                  className="flex items-center gap-1 text-xs font-semibold text-[var(--ksl-text-muted)] hover:text-[var(--ksl-accent)] transition-colors p-2"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              </div>

              {customizeNotice ? (
                <p className="text-[11px] font-medium text-[var(--ksl-accent)] flex items-center gap-1">
                  <Sparkles className="w-3 h-3" />
                  <span>{customizeNotice}</span>
                </p>
              ) : null}

              {errorMessage ? (
                <p className="text-[11px] font-medium text-[var(--ksl-danger-text)]">
                  {errorMessage}
                </p>
              ) : null}
            </div>
          )}
        </div>

        {/* Search Bar */}
        <div className="px-4 py-2 border-b border-[var(--ksl-border)] shrink-0">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--ksl-text-muted)]" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search emojis..."
              className="w-full pl-9 pr-8 py-2 rounded-xl bg-[var(--ksl-surface-muted)] border border-transparent focus:border-[var(--ksl-accent)] text-sm text-[var(--ksl-text-primary)] placeholder-[var(--ksl-text-muted)] focus:outline-none transition-all"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--ksl-text-muted)] hover:text-[var(--ksl-text-primary)]"
              >
                <X className="w-4 h-4" />
              </button>
            ) : null}
          </div>
        </div>

        {/* Category Pills (when not searching) */}
        {!searchQuery ? (
          <div className="px-4 py-1.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar border-b border-[var(--ksl-border)] shrink-0">
            {EMOJI_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => scrollToCategory(cat.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1 shrink-0 transition-colors cursor-pointer ${
                  activeCategory === cat.id
                    ? 'bg-[var(--ksl-accent)] text-[var(--ksl-on-accent)] font-semibold'
                    : 'text-[var(--ksl-text-secondary)] hover:bg-[var(--ksl-surface-muted)]'
                }`}
              >
                <span>{cat.icon}</span>
                <span>{cat.name.split(' ')[0]}</span>
              </button>
            ))}
          </div>
        ) : null}

        {/* Scrollable Emoji Grid Area */}
        <div
          ref={scrollContainerRef}
          className="flex-1 overflow-y-auto px-4 py-3 space-y-5"
        >
          {/* Recents section (if not searching and in react mode) */}
          {!searchQuery && mode === 'react' && recents.length > 0 ? (
            <div>
              <h3 className="text-xs font-bold text-[var(--ksl-text-muted)] uppercase tracking-wider mb-2">
                Recently Used
              </h3>
              <div className="grid grid-cols-7 sm:grid-cols-9 gap-1.5">
                {recents.map((emoji, idx) => (
                  <button
                    key={`recent-${idx}`}
                    type="button"
                    onClick={() => handleEmojiClick(emoji)}
                    className="w-11 h-11 rounded-xl flex items-center justify-center text-2xl hover:bg-[var(--ksl-surface-muted)] active:scale-95 transition-all cursor-pointer"
                    title={emoji}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {/* Categorized Emojis */}
          {filteredCategories.map((cat) => (
            <div
              key={cat.id}
              ref={(el) => (categoryRefs.current[cat.id] = el)}
              className="space-y-2"
            >
              <h3 className="text-xs font-bold text-[var(--ksl-text-muted)] uppercase tracking-wider flex items-center gap-1.5 sticky top-0 bg-[var(--ksl-surface)] py-1 z-10">
                <span>{cat.icon}</span>
                <span>{cat.name}</span>
              </h3>

              <div className="grid grid-cols-7 sm:grid-cols-9 gap-1.5">
                {cat.emojis.map((item, idx) => (
                  <button
                    key={`${cat.id}-${idx}`}
                    type="button"
                    onClick={() => handleEmojiClick(item.emoji)}
                    className="w-11 h-11 rounded-xl flex items-center justify-center text-2xl hover:bg-[var(--ksl-surface-muted)] active:scale-90 transition-transform cursor-pointer"
                    title={item.name}
                    aria-label={item.name}
                  >
                    {item.emoji}
                  </button>
                ))}
              </div>
            </div>
          ))}

          {filteredCategories.length === 0 ? (
            <div className="py-12 text-center text-sm text-[var(--ksl-text-muted)]">
              No emojis found for "{searchQuery}"
            </div>
          ) : null}
        </div>

        {/* Sticky Action Footer in Customize Mode */}
        {mode === 'customize' ? (
          <div className="p-4 border-t border-[var(--ksl-border)] bg-[var(--ksl-surface)] shrink-0 flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setCustomSlots([...quickReactions]);
                setMode('react');
              }}
              className="min-h-[52px] flex-1 basis-[44%] rounded-xl border border-[var(--ksl-border)] text-sm font-semibold text-[var(--ksl-text-primary)] hover:bg-[var(--ksl-surface-muted)] transition-colors cursor-pointer"
            >
              Cancel
            </button>

            <button
              type="button"
              disabled={!hasSlotChanges || isSavingQuickReactions}
              onClick={handleSaveCustomSlots}
              className={`min-h-[52px] flex-1 basis-[44%] rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                hasSlotChanges && !isSavingQuickReactions
                  ? 'bg-[var(--ksl-accent)] text-[var(--ksl-on-accent)] hover:opacity-95 shadow-md active:scale-[0.99]'
                  : 'bg-[var(--ksl-surface-muted)] text-[var(--ksl-text-muted)] cursor-not-allowed border border-[var(--ksl-border)]'
              }`}
            >
              {isSavingQuickReactions ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>Save</span>
                </>
              )}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

