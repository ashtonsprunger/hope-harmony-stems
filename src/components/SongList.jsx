import React, { useState, useMemo, useEffect } from 'react';
import {
  Disc,
  ArrowRight,
  ExternalLink,
  ChevronDown,
  Info,
  X,
  Music,
  Users,
  StickyNote,
  ListOrdered,
  User,
  Filter,
  Mic,
  Layers,
} from 'lucide-react';
import {
  isOrderItem,
  isTalkingOrderEntry,
  parseLineup,
  getRosterMembers,
  buildPersonPracticeData,
} from '../utils/practicePlan';

function getOrderItems(song) {
  const raw = song?.items || song?.order || song?.songs;
  return Array.isArray(raw) ? raw.filter((item) => !isTalkingOrderEntry(item)) : [];
}

function getSongKey(song) {
  return typeof song?.key === 'string' ? song.key.trim() : '';
}

function hasSongInfo(song) {
  return getSongKey(song).length > 0 || parseLineup(song?.lineup).length > 0;
}

export default function SongList({ songs, onSelectSong }) {
  const [openCategories, setOpenCategories] = useState({});
  const [infoModalSong, setInfoModalSong] = useState(null);

  const [selectedPerson, setSelectedPerson] = useState(() => {
    try {
      return localStorage.getItem('hh_practice_person') || '';
    } catch (e) {
      return '';
    }
  });

  const [groupBy, setGroupBy] = useState(() => {
    try {
      const saved = localStorage.getItem('hh_practice_group_by');
      return saved === 'order' ? 'order' : 'role';
    } catch (e) {
      return 'role';
    }
  });

  const [roleFilter, setRoleFilter] = useState(() => {
    try {
      return localStorage.getItem('hh_practice_role_filter') || 'all';
    } catch (e) {
      return 'all';
    }
  });

  useEffect(() => {
    if (!infoModalSong) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setInfoModalSong(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [infoModalSong]);

  const toggleCategory = (catKey) => {
    setOpenCategories((prev) => ({
      ...prev,
      [catKey]: !prev[catKey],
    }));
  };

  const songList = useMemo(() => {
    return (songs || []).filter((song) => {
      if (song.hidden === true || song.hidden === 'true') return false;
      if (song.hide === true || song.hide === 'true') return false;
      if (song.visible === false || song.visible === 'false') return false;
      if (song.disabled === true || song.disabled === 'true') return false;
      return true;
    });
  }, [songs]);

  const primaryOrderSong = useMemo(() => {
    return (songs || []).find(
      (s) =>
        isOrderItem(s) &&
        s.hidden !== true &&
        s.hidden !== 'true' &&
        s.disabled !== true &&
        s.disabled !== 'true'
    );
  }, [songs]);

  const rosterMembers = useMemo(
    () => getRosterMembers(primaryOrderSong),
    [primaryOrderSong]
  );

  // If saved person is no longer in the roster, clear cleanly
  const activePerson =
    selectedPerson && rosterMembers.includes(selectedPerson) ? selectedPerson : '';

  const practiceData = useMemo(
    () => buildPersonPracticeData(primaryOrderSong, songs, activePerson),
    [primaryOrderSong, songs, activePerson]
  );

  // Ensure active roleFilter is valid for the currently selected person
  const activeRoleFilter = useMemo(() => {
    if (!activePerson || roleFilter === 'all') return 'all';
    const exists = practiceData.availableRoles.some((r) => r.role === roleFilter);
    return exists ? roleFilter : 'all';
  }, [activePerson, roleFilter, practiceData.availableRoles]);

  const handleSelectPerson = (name) => {
    setSelectedPerson(name);
    setRoleFilter('all');
    try {
      localStorage.setItem('hh_practice_person', name);
      localStorage.setItem('hh_practice_role_filter', 'all');
    } catch (e) {}
  };

  const handleSelectGroupBy = (mode) => {
    setGroupBy(mode);
    try {
      localStorage.setItem('hh_practice_group_by', mode);
    } catch (e) {}
  };

  const handleSelectRoleFilter = (role) => {
    setRoleFilter(role);
    try {
      localStorage.setItem('hh_practice_role_filter', role);
    } catch (e) {}
  };

  // Filtered entries for "Song Order" grouping mode
  const filteredOrderEntries = useMemo(() => {
    if (!activePerson) return [];
    if (activeRoleFilter === 'all') return practiceData.entries;
    return practiceData.entries.filter((entry) =>
      entry.personRoles.some((pr) => pr.role === activeRoleFilter)
    );
  }, [activePerson, activeRoleFilter, practiceData.entries]);

  // Split Song Order practice view into contiguous song cards + floating talking text
  const orderPracticeBlocks = useMemo(() => {
    const groups = [];
    for (const entry of filteredOrderEntries) {
      const last = groups[groups.length - 1];
      if (last && last.kind === entry.kind) {
        last.items.push(entry);
      } else {
        groups.push({ kind: entry.kind, key: entry.id, items: [entry] });
      }
    }
    return groups;
  }, [filteredOrderEntries]);

  // Role-grouped sections for "By Role" grouping mode
  const rolePracticeSections = useMemo(() => {
    if (!activePerson) return [];
    const targetRoles =
      activeRoleFilter === 'all'
        ? practiceData.availableRoles
        : practiceData.availableRoles.filter((r) => r.role === activeRoleFilter);

    return targetRoles.map(({ role }) => {
      const items = practiceData.entries
        .filter((entry) => entry.personRoles.some((pr) => pr.role === role))
        .map((entry) => ({
          ...entry,
          matchedRoleParts: entry.personRoles
            .filter((pr) => pr.role === role && pr.part && pr.part !== role)
            .map((pr) => pr.part),
        }));
      return { role, items };
    });
  }, [activePerson, activeRoleFilter, practiceData.availableRoles, practiceData.entries]);

  // Place 'order' items at the very top above the songs, followed by category cards, then uncategorized songs
  const displayBlocks = useMemo(() => {
    const orderBlocks = [];
    const categoryBlocks = [];
    const categoryGroups = new Map();
    const uncategorizedSongs = [];

    songList.forEach((song, idx) => {
      if (isOrderItem(song)) {
        orderBlocks.push({
          type: 'order',
          key: `order-${song.id || song.title || song.name || idx}`,
          song,
          idx,
        });
        return;
      }

      const rawCat = typeof song.category === 'string' ? song.category.trim() : '';
      if (!rawCat) {
        uncategorizedSongs.push({ song, idx });
        return;
      }

      const catKey = rawCat.toLowerCase();
      if (!categoryGroups.has(catKey)) {
        const group = {
          type: 'category',
          key: catKey,
          name: rawCat,
          songs: [],
        };
        categoryGroups.set(catKey, group);
        categoryBlocks.push(group);
      }
      categoryGroups.get(catKey).songs.push({ song, idx });
    });

    if (uncategorizedSongs.length > 0) {
      categoryBlocks.push({
        type: 'uncategorized',
        key: 'uncategorized-all',
        songs: uncategorizedSongs,
      });
    }

    return [...orderBlocks, ...categoryBlocks];
  }, [songList]);

  const renderSongRow = (song, idx) => {
    const isDisabled = song.disabled === true || song.disabled === 'true';
    const isLink = song.type === 'link' || Boolean(song.url);
    const displayName = song.name || song.title;
    const itemKey = song.id || song.name || song.title || idx;
    const showInfoBtn = hasSongInfo(song);

    const infoButton = showInfoBtn ? (
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setInfoModalSong(song);
        }}
        title={`View info for ${displayName}`}
        aria-label={`View info for ${displayName}`}
        className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-blue-100 dark:hover:bg-blue-500/20 text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors flex items-center justify-center shrink-0 cursor-pointer"
      >
        <Info className="w-4 h-4" />
      </button>
    ) : null;

    if (isDisabled) {
      return (
        <div
          key={itemKey}
          aria-disabled="true"
          className="px-4 py-3 sm:px-5 sm:py-3.5 min-h-[3.5rem] sm:min-h-[3.75rem] bg-slate-50/80 dark:bg-slate-950/40 flex items-center justify-between gap-3"
        >
          <span className="text-sm font-medium text-slate-500 dark:text-slate-400 truncate">
            {displayName}
          </span>
          {infoButton}
        </div>
      );
    }

    if (isLink) {
      return (
        <a
          key={itemKey}
          href={song.url}
          target="_blank"
          rel="noopener noreferrer"
          className="group px-4 py-3 sm:px-5 sm:py-3.5 bg-white dark:bg-slate-900 hover:bg-blue-50/40 dark:hover:bg-slate-800/80 transition-colors cursor-pointer flex items-center justify-between gap-3"
        >
          <span className="text-base sm:text-lg font-bold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors truncate">
            {displayName}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            {infoButton}
            <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 group-hover:bg-blue-600 group-hover:text-white transition-colors flex items-center justify-center shrink-0">
              <ExternalLink className="w-4 h-4" />
            </div>
          </div>
        </a>
      );
    }

    return (
      <div
        key={itemKey}
        onClick={() => onSelectSong(song)}
        className="group px-4 py-3 sm:px-5 sm:py-3.5 bg-white dark:bg-slate-900 hover:bg-blue-50/40 dark:hover:bg-slate-800/80 transition-colors cursor-pointer flex items-center justify-between gap-3"
      >
        <span className="text-base sm:text-lg font-bold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors truncate">
          {displayName}
        </span>
        <div className="flex items-center gap-2 shrink-0">
          {infoButton}
          <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 group-hover:bg-blue-600 group-hover:text-white transition-colors flex items-center justify-center shrink-0">
            <ArrowRight className="w-4 h-4" />
          </div>
        </div>
      </div>
    );
  };

  const renderPracticeSongRow = (item, { showRoleBadges = true, partBadges = null } = {}) => {
    const infoButton = item.hasInfo ? (
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setInfoModalSong(item.infoTarget);
        }}
        title={`View info for ${item.title}`}
        aria-label={`View info for ${item.title}`}
        className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-blue-100 dark:hover:bg-blue-500/20 text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors flex items-center justify-center shrink-0 cursor-pointer"
      >
        <Info className="w-4 h-4" />
      </button>
    ) : null;

    const badgesToShow = showRoleBadges
      ? item.personRoles
          .filter((pr) => activeRoleFilter === 'all' || pr.role === activeRoleFilter)
          .map((pr) => (pr.part && pr.part !== pr.role ? `${pr.role} · ${pr.part}` : pr.role))
      : partBadges || [];

    const rowContent = (
      <>
        <div className="flex items-center gap-3 sm:gap-3.5 min-w-0 flex-1">
          <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono text-xs sm:text-sm font-bold flex items-center justify-center shrink-0">
            {item.number}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`text-sm sm:text-base font-bold text-slate-900 dark:text-white ${
                  item.isPlayable || item.isLink
                    ? 'group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors'
                    : ''
                }`}
              >
                {item.title}
              </span>
              {item.key && (
                <span className="text-[11px] px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 font-mono font-semibold border border-blue-200/60 dark:border-blue-500/30 shrink-0">
                  {item.key}
                </span>
              )}
            </div>
            {badgesToShow.length > 0 && (
              <div className="flex items-center gap-1.5 flex-wrap mt-1">
                {badgesToShow.map((label, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] sm:text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                  >
                    {label}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {infoButton}
          {item.isLink && (
            <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 group-hover:bg-blue-600 group-hover:text-white transition-colors flex items-center justify-center shrink-0">
              <ExternalLink className="w-4 h-4" />
            </div>
          )}
          {item.isPlayable && (
            <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 group-hover:bg-blue-600 group-hover:text-white transition-colors flex items-center justify-center shrink-0">
              <ArrowRight className="w-4 h-4" />
            </div>
          )}
        </div>
      </>
    );

    const rowKey = `${item.id}-${showRoleBadges ? 'order' : 'role'}`;

    if (item.isLink && item.matched?.url) {
      return (
        <a
          key={rowKey}
          href={item.matched.url}
          target="_blank"
          rel="noopener noreferrer"
          className="group px-4 py-3 sm:px-5 sm:py-3.5 bg-white dark:bg-slate-900 hover:bg-blue-50/40 dark:hover:bg-slate-800/80 transition-colors cursor-pointer flex items-center justify-between gap-3"
        >
          {rowContent}
        </a>
      );
    }

    if (item.isPlayable && item.matched && onSelectSong) {
      return (
        <div
          key={rowKey}
          onClick={() => onSelectSong(item.matched)}
          className="group px-4 py-3 sm:px-5 sm:py-3.5 bg-white dark:bg-slate-900 hover:bg-blue-50/40 dark:hover:bg-slate-800/80 transition-colors cursor-pointer flex items-center justify-between gap-3"
        >
          {rowContent}
        </div>
      );
    }

    return (
      <div
        key={rowKey}
        className="px-4 py-3 sm:px-5 sm:py-3.5 bg-white dark:bg-slate-900 flex items-center justify-between gap-3"
      >
        {rowContent}
      </div>
    );
  };

  const renderPracticeTalkingRow = (talk) => (
    <div
      key={talk.id}
      className="px-4 py-3.5 sm:px-5 sm:py-4 bg-amber-50/40 dark:bg-amber-950/15 flex items-start gap-3"
    >
      <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0 mt-0.5">
        <Mic className="w-4 h-4" />
      </div>
      <div className="min-w-0 flex-1">
        {talk.nextSongTitle && (
          <p className="text-xs font-bold uppercase tracking-wide text-amber-700 dark:text-amber-400 mb-1">
            Before #{talk.nextSongNumber} {talk.nextSongTitle}
          </p>
        )}
        <p className="text-sm sm:text-base font-medium text-slate-800 dark:text-slate-100 leading-snug">
          {talk.speaker && talk.speaker !== activePerson && (
            <span className="inline-flex items-center px-2 py-0.5 mr-2 rounded-md bg-amber-100 dark:bg-amber-500/20 text-amber-900 dark:text-amber-200 font-bold text-xs sm:text-sm align-baseline">
              {talk.speaker}
            </span>
          )}
          <span>{talk.text}</span>
        </p>
      </div>
    </div>
  );

  const modalSongKey = infoModalSong ? getSongKey(infoModalSong) : '';
  const modalLineup = infoModalSong ? parseLineup(infoModalSong.lineup) : [];
  const modalNotes = infoModalSong?.notes
    ? Array.isArray(infoModalSong.notes)
      ? infoModalSong.notes.filter((n) => typeof n === 'string' && n.trim().length > 0)
      : typeof infoModalSong.notes === 'string' && infoModalSong.notes.trim().length > 0
      ? [infoModalSong.notes.trim()]
      : []
    : [];

  return (
    <div className="max-w-4xl mx-auto px-4 py-4 sm:py-6 sm:px-6">
      {/* Per-Person Practice Filter Bar */}
      {rosterMembers.length > 0 && (
        <div
          className={`mb-4 sm:mb-5 ${
            activePerson
              ? 'flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between md:gap-3'
              : 'flex items-center'
          }`}
        >
          <div
            className={
              activePerson
                ? 'grid grid-cols-2 gap-2.5 md:flex md:items-center md:gap-2.5 min-w-0'
                : 'w-full sm:w-auto'
            }
          >
            {/* Person Dropdown */}
            <div className="relative flex items-center min-w-0">
              <User
                className={`w-4 h-4 absolute left-3 pointer-events-none shrink-0 ${
                  activePerson ? 'text-white/90' : 'text-slate-500 dark:text-slate-400'
                }`}
              />
              <select
                aria-label="Select your name to view your practice list"
                value={activePerson}
                onChange={(e) => handleSelectPerson(e.target.value)}
                className={`w-full md:w-auto min-w-0 appearance-none truncate font-bold text-sm rounded-xl py-2.5 pl-9 pr-8 shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer transition-all border ${
                  activePerson
                    ? 'bg-blue-600 hover:bg-blue-500 border-blue-600 text-white'
                    : 'bg-white dark:bg-slate-900 border-slate-200/90 dark:border-slate-800 text-slate-800 dark:text-slate-100 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <option
                  value=""
                  className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-medium"
                >
                  Practice: Everyone
                </option>
                {rosterMembers.map((name) => (
                  <option
                    key={name}
                    value={name}
                    className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-medium"
                  >
                    {name}
                  </option>
                ))}
              </select>
              <ChevronDown
                className={`w-4 h-4 absolute right-2.5 pointer-events-none shrink-0 ${
                  activePerson ? 'text-white/90' : 'text-slate-500 dark:text-slate-400'
                }`}
              />
            </div>

            {/* Second Dropdown: Role Filter (only shown when a person is selected) */}
            {activePerson && practiceData.availableRoles.length > 0 && (
              <div className="relative flex items-center min-w-0">
                <Filter className="w-3.5 h-3.5 absolute left-3 pointer-events-none shrink-0 text-slate-500 dark:text-slate-400" />
                <select
                  aria-label="Filter items by role"
                  value={activeRoleFilter}
                  onChange={(e) => handleSelectRoleFilter(e.target.value)}
                  className="w-full md:w-auto min-w-0 appearance-none truncate font-semibold text-sm rounded-xl py-2.5 pl-8 pr-8 shadow-sm bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 text-slate-800 dark:text-slate-100 hover:border-slate-300 dark:hover:border-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer transition-all"
                >
                  <option
                    value="all"
                    className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-medium"
                  >
                    All ({practiceData.entries.length})
                  </option>
                  {practiceData.availableRoles.map(({ role, count }) => (
                    <option
                      key={role}
                      value={role}
                      className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-medium"
                    >
                      {role} ({count})
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 absolute right-2.5 pointer-events-none shrink-0 text-slate-500 dark:text-slate-400" />
              </div>
            )}
          </div>

          {/* Grouping Toggle: By Role vs Song Order (shown when a person is selected) */}
          {activePerson && (
            <div
              role="group"
              aria-label="Group practice items by"
              className="grid grid-cols-2 md:inline-flex items-center p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80 w-full md:w-auto shrink-0"
            >
              <button
                type="button"
                onClick={() => handleSelectGroupBy('role')}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  groupBy === 'role'
                    ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Layers className="w-3.5 h-3.5 shrink-0" />
                <span>By Role</span>
              </button>
              <button
                type="button"
                onClick={() => handleSelectGroupBy('order')}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  groupBy === 'order'
                    ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <ListOrdered className="w-3.5 h-3.5 shrink-0" />
                <span>Song Order</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Personal Practice View (when a name is selected) */}
      {activePerson ? (
        <div className="space-y-3.5 sm:space-y-4">
          {groupBy === 'order' ? (
            filteredOrderEntries.length === 0 ? (
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-sm px-4 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                Nothing to show for {activePerson}.
              </div>
            ) : activeRoleFilter === 'Talking' ? (
              <div className="space-y-3.5">
                {filteredOrderEntries.map((talk) => (
                  <div
                    key={talk.id}
                    className="ml-2 sm:ml-3 pl-3.5 sm:pl-4 py-1.5 border-l-[3px] border-amber-500 dark:border-amber-400"
                  >
                    {talk.nextSongTitle && (
                      <p className="text-xs font-bold uppercase tracking-wide text-amber-700 dark:text-amber-400 mb-1">
                        Before #{talk.nextSongNumber} {talk.nextSongTitle}
                      </p>
                    )}
                    <div className="flex items-start gap-2.5">
                      <Mic className="w-4 h-4 sm:w-[18px] sm:h-[18px] mt-1 text-amber-600 dark:text-amber-400 shrink-0" />
                      <p className="text-sm sm:text-base leading-snug text-slate-800 dark:text-slate-100 font-medium">
                        {talk.speaker && (
                          <span className="inline-flex items-center px-2 py-0.5 mr-2 rounded-md bg-amber-100 dark:bg-amber-500/20 text-amber-900 dark:text-amber-200 font-bold text-xs sm:text-sm align-baseline">
                            {talk.speaker}
                          </span>
                        )}
                        {talk.text && <span>{talk.text}</span>}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              orderPracticeBlocks.map((block) => {
                if (block.kind === 'talking') {
                  return (
                    <div
                      key={block.key}
                      className="ml-2 sm:ml-3 pl-3.5 sm:pl-4 py-1.5 border-l-[3px] border-amber-500 dark:border-amber-400 space-y-2.5"
                    >
                      {block.items.map((talk) => (
                        <div
                          key={talk.id}
                          className="flex items-start gap-2.5"
                        >
                          <Mic className="w-4 h-4 sm:w-[18px] sm:h-[18px] mt-1 text-amber-600 dark:text-amber-400 shrink-0" />
                          <p className="text-sm sm:text-base leading-snug text-slate-800 dark:text-slate-100 font-medium">
                            {talk.speaker && (
                              <span className="inline-flex items-center px-2 py-0.5 mr-2 rounded-md bg-amber-100 dark:bg-amber-500/20 text-amber-900 dark:text-amber-200 font-bold text-xs sm:text-sm align-baseline">
                                {talk.speaker}
                              </span>
                            )}
                            {talk.text && <span>{talk.text}</span>}
                          </p>
                        </div>
                      ))}
                    </div>
                  );
                }

                return (
                  <div
                    key={block.key}
                    className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-sm overflow-hidden divide-y divide-slate-200/60 dark:divide-slate-800/80"
                  >
                    {block.items.map((item) =>
                      renderPracticeSongRow(item, { showRoleBadges: true })
                    )}
                  </div>
                );
              })
            )
          ) : rolePracticeSections.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-sm px-4 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              Nothing to show for {activePerson}.
            </div>
          ) : (
            rolePracticeSections.map((section) => {
              const isTalkingSection = section.role === 'Talking';
              return (
                <div
                  key={section.role}
                  className={`rounded-2xl border shadow-sm overflow-hidden ${
                    isTalkingSection
                      ? 'bg-amber-50/30 dark:bg-slate-900 border-amber-200/90 dark:border-amber-800/50'
                      : 'bg-white dark:bg-slate-900 border-slate-200/90 dark:border-slate-800'
                  }`}
                >
                  <div
                    className={`px-4 py-2.5 sm:px-5 sm:py-3 flex items-center justify-between gap-3 ${
                      isTalkingSection
                        ? 'bg-amber-100/80 dark:bg-amber-950/40'
                        : 'bg-slate-200/70 dark:bg-slate-800/90'
                    }`}
                  >
                    <h2
                      className={`font-['Oswald',sans-serif] uppercase tracking-wider text-sm sm:text-base font-bold truncate ${
                        isTalkingSection
                          ? 'text-amber-950 dark:text-amber-200'
                          : 'text-slate-800 dark:text-slate-100'
                      }`}
                    >
                      {section.role}
                    </h2>
                    <span
                      className={`text-xs font-mono font-bold shrink-0 ${
                        isTalkingSection
                          ? 'text-amber-800 dark:text-amber-300'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {section.items.length}
                    </span>
                  </div>
                  <div
                    className={`divide-y border-t ${
                      isTalkingSection
                        ? 'divide-amber-200/60 dark:divide-amber-900/40 border-amber-200/80 dark:border-amber-800/50'
                        : 'divide-slate-200/60 dark:divide-slate-800/80 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    {section.items.map((item) =>
                      item.kind === 'talking'
                        ? renderPracticeTalkingRow(item)
                        : renderPracticeSongRow(item, {
                            showRoleBadges: false,
                            partBadges: item.matchedRoleParts,
                          })
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        /* Default Song List Blocks */
        <div className="space-y-3.5 sm:space-y-4">
          {songList.length === 0 ? (
            <div className="text-center py-16 bg-white dark:bg-slate-900/50 rounded-2xl border border-slate-200 dark:border-slate-800/80 shadow-sm">
              <Disc className="w-12 h-12 text-slate-400 dark:text-slate-600 mx-auto mb-3 animate-pulse" />
              <p className="text-slate-800 dark:text-slate-300 font-semibold">No songs available</p>
              <p className="text-slate-500 dark:text-slate-500 text-sm mt-1">
                Check your <code className="text-blue-600 dark:text-blue-400">songs.json</code> file to add songs.
              </p>
            </div>
          ) : (
            displayBlocks.map((block) => {
              if (block.type === 'order') {
                const item = block.song;
                const displayName = item.title || item.name || 'Song Order';
                const orderItems = getOrderItems(item);
                return (
                  <div
                    key={block.key}
                    onClick={() => onSelectSong(item)}
                    className="group rounded-2xl bg-white dark:bg-slate-900 hover:bg-blue-50/40 dark:hover:bg-slate-800/80 border border-slate-200/90 dark:border-slate-800 shadow-sm overflow-hidden px-4 py-3 sm:px-5 sm:py-3.5 transition-colors cursor-pointer flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 group-hover:bg-blue-600 group-hover:text-white transition-colors flex items-center justify-center shrink-0">
                        <ListOrdered className="w-4 h-4" />
                      </div>
                      <span className="text-base sm:text-lg font-bold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors truncate">
                        {displayName}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      {orderItems.length > 0 && (
                        <span className="text-xs font-mono font-bold text-slate-500 dark:text-slate-400">
                          {orderItems.length}
                        </span>
                      )}
                      <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 group-hover:bg-blue-600 group-hover:text-white transition-colors flex items-center justify-center shrink-0">
                        <ArrowRight className="w-4 h-4" />
                      </div>
                    </div>
                  </div>
                );
              }

              if (block.type === 'category') {
                const isOpen = !!openCategories[block.key];
                return (
                  <div
                    key={`cat-${block.key}`}
                    className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-sm overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => toggleCategory(block.key)}
                      aria-expanded={isOpen}
                      className="w-full text-left px-4 py-2.5 sm:px-5 sm:py-3 bg-slate-200/70 dark:bg-slate-800/90 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer flex items-center justify-between gap-3"
                    >
                      <h2 className="font-['Oswald',sans-serif] uppercase tracking-wider text-base sm:text-lg font-bold text-slate-800 dark:text-slate-100 truncate">
                        {block.name}
                      </h2>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-mono font-bold text-slate-500 dark:text-slate-400">
                          {block.songs.length}
                        </span>
                        <ChevronDown
                          className={`w-5 h-5 text-slate-600 dark:text-slate-300 transition-transform duration-300 ease-in-out ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </div>
                    </button>

                    <div
                      className={`grid transition-[grid-template-rows,opacity] duration-300 ease-in-out ${
                        isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0 pointer-events-none'
                      }`}
                    >
                      <div className="overflow-hidden">
                        <div className="divide-y divide-slate-200/60 dark:divide-slate-800/80 border-t border-slate-200 dark:border-slate-800">
                          {block.songs.map(({ song, idx }) => renderSongRow(song, idx))}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={block.key}
                  className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-sm overflow-hidden divide-y divide-slate-200/60 dark:divide-slate-800/80"
                >
                  {block.songs.map(({ song, idx }) => renderSongRow(song, idx))}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Song Info Modal */}
      {infoModalSong && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          onClick={() => setInfoModalSong(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="song-info-modal-title"
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-5 py-4 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                {infoModalSong.category && (
                  <span className="inline-block font-['Oswald',sans-serif] uppercase tracking-wider text-xs font-bold text-blue-600 dark:text-blue-400 mb-0.5">
                    {infoModalSong.category}
                  </span>
                )}
                <h3
                  id="song-info-modal-title"
                  className="text-lg font-bold text-slate-900 dark:text-white truncate"
                >
                  {infoModalSong.name || infoModalSong.title}
                </h3>
              </div>

              <button
                type="button"
                onClick={() => setInfoModalSong(null)}
                aria-label="Close modal"
                className="w-8 h-8 rounded-xl bg-slate-200/70 dark:bg-slate-800 hover:bg-slate-300/70 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
              {modalSongKey && (
                <div className="flex items-center gap-2.5">
                  <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-600 dark:text-slate-400">
                    <Music className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span>Key:</span>
                  </div>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg text-sm font-bold bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-200/60 dark:border-blue-500/30">
                    {modalSongKey}
                  </span>
                </div>
              )}

              {modalLineup.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-600 dark:text-slate-400">
                    <Users className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span>Vocal / Instrument Lineup:</span>
                  </div>
                  <ul className="space-y-1.5 pl-1">
                    {modalLineup.map((item, idx) => {
                      const colonIdx = item.indexOf(':');
                      if (colonIdx > 0) {
                        const role = item.slice(0, colonIdx).trim();
                        const rest = item.slice(colonIdx + 1).trim();
                        return (
                          <li
                            key={idx}
                            className="text-sm sm:text-base text-slate-800 dark:text-slate-200 flex flex-wrap items-baseline gap-1.5"
                          >
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {role}:
                            </span>
                            <span className="text-slate-700 dark:text-slate-300">{rest}</span>
                          </li>
                        );
                      }
                      return (
                        <li
                          key={idx}
                          className="text-sm sm:text-base text-slate-700 dark:text-slate-300"
                        >
                          {item}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {modalNotes.length > 0 && (
                <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-800/40 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-sm font-bold text-amber-900 dark:text-amber-300">
                    <StickyNote className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span>Notes</span>
                  </div>
                  {modalNotes.map((note, idx) => (
                    <p
                      key={idx}
                      className="text-sm text-amber-950/80 dark:text-amber-200/80 whitespace-pre-line leading-relaxed"
                    >
                      {note}
                    </p>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
