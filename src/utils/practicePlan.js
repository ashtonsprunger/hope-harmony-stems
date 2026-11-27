export function isOrderItem(song) {
  const t = typeof song?.type === 'string' ? song.type.trim().toLowerCase() : '';
  return t === 'order' || t === 'setlist' || t === 'song-order' || t === 'program';
}

export function isTalkingOrderEntry(entry) {
  if (!entry || typeof entry !== 'object') return false;
  const t = typeof entry.type === 'string' ? entry.type.trim().toLowerCase() : '';
  return (
    t === 'talking' ||
    t === 'talk' ||
    t === 'speaking' ||
    t === 'speech' ||
    t === 'mc' ||
    t === 'transition'
  );
}

const ROLE_ORDER = [
  'Acoustic Guitar',
  'Electric Guitar',
  'Piano',
  'Ukulele',
  'Electric Bass',
  'Upright Bass',
  'Bass (TBD)',
  'Solo',
  'Small Group',
  'Choir',
  'Talking',
];

function getRoleRank(role) {
  const idx = ROLE_ORDER.indexOf(role);
  return idx === -1 ? ROLE_ORDER.length : idx;
}

function normalizeTitle(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function parseLineup(raw) {
  if (!raw) return [];
  if (typeof raw === 'string') {
    return raw
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (Array.isArray(raw)) {
    return raw
      .map((item) => {
        if (typeof item === 'string') return item.trim();
        if (item && typeof item === 'object') {
          const label = item.role || item.part || item.instrument || item.name || '';
          const val =
            item.people || item.person || item.player || item.vocalist || item.value || '';
          if (label && val) return `${label}: ${val}`;
          return label || val || '';
        }
        return '';
      })
      .filter(Boolean);
  }
  if (typeof raw === 'object') {
    return Object.entries(raw)
      .filter(([_, val]) => Boolean(val && String(val).trim().length > 0))
      .map(([k, val]) => `${k}: ${Array.isArray(val) ? val.join(', ') : String(val).trim()}`);
  }
  return [];
}

function getRosterSets(orderSong) {
  const roster = orderSong?.roster || {};
  const girls = Array.isArray(roster.girls)
    ? roster.girls.map((n) => String(n).trim()).filter(Boolean)
    : [];
  const guys = Array.isArray(roster.guys)
    ? roster.guys.map((n) => String(n).trim()).filter(Boolean)
    : [];
  const choir = Array.isArray(roster.choir)
    ? roster.choir.map((n) => String(n).trim()).filter(Boolean)
    : Array.from(new Set([...girls, ...guys]));

  return {
    girls: new Set(girls),
    guys: new Set(guys),
    choir: new Set(choir),
  };
}

export function getRosterMembers(orderSong) {
  if (!orderSong) return [];
  const { girls, guys, choir } = getRosterSets(orderSong);
  const all = new Set([...girls, ...guys, ...choir]);

  const rawItems = orderSong.items || orderSong.order || orderSong.songs || [];
  if (Array.isArray(rawItems)) {
    for (const entry of rawItems) {
      if (!entry || typeof entry !== 'object') continue;
      if (Array.isArray(entry.roles)) {
        for (const r of entry.roles) {
          if (r && typeof r.person === 'string' && r.person.trim()) {
            all.add(r.person.trim());
          }
        }
      }
      if (Array.isArray(entry.speakers)) {
        for (const sp of entry.speakers) {
          if (typeof sp === 'string' && sp.trim()) {
            all.add(sp.trim());
          }
        }
      }
    }
  }

  return Array.from(all).sort((a, b) => a.localeCompare(b));
}

function matchesTalkingPerson(entry, personName) {
  if (!personName) return false;
  if (Array.isArray(entry.speakers) && entry.speakers.length > 0) {
    return entry.speakers.some(
      (s) => typeof s === 'string' && s.trim().toLowerCase() === personName.toLowerCase()
    );
  }
  const speaker = typeof entry.speaker === 'string' ? entry.speaker.trim() : '';
  if (!speaker) return false;
  if (speaker.toLowerCase() === personName.toLowerCase()) return true;
  // Match whole name boundary (handles e.g. "Sophie (optional)" or "Luke or Brooke")
  const escaped = personName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`(^|[^a-zA-Z0-9])${escaped}($|[^a-zA-Z0-9])`, 'i');
  return pattern.test(speaker);
}

function getPersonSongRoles(entry, personName, rosterSets) {
  if (!entry || typeof entry !== 'object' || !Array.isArray(entry.roles)) {
    return [];
  }

  const matchedRoles = [];
  const lowerPerson = personName.toLowerCase();

  for (const r of entry.roles) {
    if (!r || typeof r !== 'object' || !r.role) continue;
    const excludes = Array.isArray(r.exclude)
      ? r.exclude.map((n) => String(n).trim().toLowerCase())
      : [];
    if (excludes.includes(lowerPerson)) continue;

    let applies = false;
    if (typeof r.person === 'string' && r.person.trim().toLowerCase() === lowerPerson) {
      applies = true;
    } else if (typeof r.group === 'string') {
      const grp = r.group.trim().toLowerCase();
      if (grp === 'choir' && rosterSets.choir.has(personName)) applies = true;
      else if (grp === 'girls' && rosterSets.girls.has(personName)) applies = true;
      else if (grp === 'guys' && rosterSets.guys.has(personName)) applies = true;
    }

    if (applies) {
      const role = String(r.role).trim();
      const part = typeof r.part === 'string' ? r.part.trim() : '';
      const already = matchedRoles.some((x) => x.role === role && x.part === part);
      if (!already) {
        matchedRoles.push({ role, part });
      }
    }
  }

  return matchedRoles;
}

export function buildPersonPracticeData(orderSong, songs = [], personName = '') {
  if (!orderSong || !personName) {
    return { entries: [], availableRoles: [], songCount: 0, talkCount: 0 };
  }

  const rawItems = orderSong.items || orderSong.order || orderSong.songs || [];
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { entries: [], availableRoles: [], songCount: 0, talkCount: 0 };
  }

  const rosterSets = getRosterSets(orderSong);
  const catalogue = (songs || []).filter((s) => {
    if (isOrderItem(s)) return false;
    if (s.hidden === true || s.hidden === 'true') return false;
    return true;
  });

  // Pre-compute song numbers & next song cues for talking items
  let runningSongNumber = 0;
  const indexedItems = rawItems.map((entry, idx) => {
    if (isTalkingOrderEntry(entry)) {
      return { kind: 'talking', entry, idx, songNumber: null };
    }
    runningSongNumber += 1;
    const isObj = entry && typeof entry === 'object';
    const cleanTitle = (isObj ? entry.title || entry.name || '' : String(entry || '')).trim();
    return { kind: 'song', entry, idx, songNumber: runningSongNumber, cleanTitle };
  });

  const entries = [];
  const roleCounts = new Map();
  let songCount = 0;
  let talkCount = 0;

  for (let i = 0; i < indexedItems.length; i++) {
    const item = indexedItems[i];

    if (item.kind === 'talking') {
      if (!matchesTalkingPerson(item.entry, personName)) continue;

      // Find next song in the concert for helpful context
      let nextSong = null;
      for (let j = i + 1; j < indexedItems.length; j++) {
        if (indexedItems[j].kind === 'song') {
          nextSong = indexedItems[j];
          break;
        }
      }

      const speaker = typeof item.entry.speaker === 'string' ? item.entry.speaker.trim() : personName;
      const text =
        (typeof item.entry.text === 'string' && item.entry.text.trim()) ||
        (typeof item.entry.title === 'string' && item.entry.title.trim()) ||
        (typeof item.entry.note === 'string' && item.entry.note.trim()) ||
        '';

      entries.push({
        kind: 'talking',
        id: `practice-talk-${item.idx}`,
        speaker,
        text,
        nextSongNumber: nextSong?.songNumber || null,
        nextSongTitle: nextSong?.cleanTitle || '',
        personRoles: [{ role: 'Talking', part: '' }],
      });
      talkCount += 1;
      roleCounts.set('Talking', (roleCounts.get('Talking') || 0) + 1);
      continue;
    }

    const personRoles = getPersonSongRoles(item.entry, personName, rosterSets);
    if (personRoles.length === 0) continue;

    const isObj = item.entry && typeof item.entry === 'object';
    const cleanTitle = item.cleanTitle;
    const normCleanTitle = normalizeTitle(cleanTitle);
    const rawId = isObj && item.entry.id ? String(item.entry.id).trim() : '';

    const matched =
      catalogue.find((s) => {
        if (rawId && s.id === rawId) return true;
        const sTitle = String(s.title || s.name || '').trim().toLowerCase();
        return cleanTitle && sTitle === cleanTitle.toLowerCase();
      }) ||
      catalogue.find((s) => {
        const sNorm = normalizeTitle(s.title || s.name || '');
        return normCleanTitle && sNorm === normCleanTitle;
      });

    const title = cleanTitle || matched?.title || matched?.name || `Song ${item.songNumber}`;
    const key =
      (isObj && typeof item.entry.key === 'string' && item.entry.key.trim()) ||
      (typeof matched?.key === 'string' ? matched.key.trim() : '');
    const category =
      (isObj && typeof item.entry.category === 'string' && item.entry.category.trim()) ||
      (typeof matched?.category === 'string' ? matched.category.trim() : '');
    const lineup =
      isObj && parseLineup(item.entry.lineup).length > 0
        ? parseLineup(item.entry.lineup)
        : parseLineup(matched?.lineup);
    const rawNotes = (isObj && item.entry.notes) || matched?.notes;
    const notes = Array.isArray(rawNotes)
      ? rawNotes.filter((n) => typeof n === 'string' && n.trim().length > 0)
      : typeof rawNotes === 'string' && rawNotes.trim().length > 0
      ? [rawNotes.trim()]
      : [];

    const explicitDetails =
      isObj && typeof (item.entry.details || item.entry.subtitle) === 'string'
        ? (item.entry.details || item.entry.subtitle).trim()
        : '';
    const details = explicitDetails || (lineup.length > 0 ? lineup.join(' • ') : category);

    const isLink = Boolean(matched && (matched.type === 'link' || matched.url));
    const isPlayable = Boolean(
      matched && !isLink && matched.disabled !== true && matched.disabled !== 'true'
    );
    const hasInfo = Boolean(
      key.length > 0 || lineup.length > 0 || (!isPlayable && notes.length > 0)
    );

    entries.push({
      kind: 'song',
      id: `practice-song-${item.songNumber}`,
      number: item.songNumber,
      title,
      details,
      key,
      category,
      lineup,
      notes,
      hasInfo,
      isLink,
      isPlayable,
      matched,
      personRoles,
      infoTarget: {
        title,
        category,
        key,
        lineup,
        notes,
      },
    });
    songCount += 1;

    const seenRolesOnSong = new Set();
    for (const pr of personRoles) {
      if (!seenRolesOnSong.has(pr.role)) {
        seenRolesOnSong.add(pr.role);
        roleCounts.set(pr.role, (roleCounts.get(pr.role) || 0) + 1);
      }
    }
  }

  const availableRoles = Array.from(roleCounts.entries())
    .sort(([a], [b]) => {
      const rankDiff = getRoleRank(a) - getRoleRank(b);
      if (rankDiff !== 0) return rankDiff;
      return a.localeCompare(b);
    })
    .map(([role, count]) => ({ role, count }));

  return {
    entries,
    availableRoles,
    songCount,
    talkCount,
  };
}
