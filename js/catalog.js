    const SPRITE_BASE_PATH = 'sprites';
    const BG_BASE_PATH = ''; // Files sit at the repo root alongside index.html

    // 'hud' draws each mode's picture (js/hud.js). 'pictures' brings back the image files below.
    const BACKGROUND_STYLE = 'hud';
    const MODE_BACKGROUNDS = {
      base: `${BG_BASE_PATH}IMG_2344.WEBP`,
      night: `${BG_BASE_PATH}IMG_2341.GIF`,
      planning: `${BG_BASE_PATH}IMG_2345.PNG`,
      engineering: `${BG_BASE_PATH}IMG_2342.GIF`,
      library: `${BG_BASE_PATH}IMG_2343.GIF`,
      martialArts: `${BG_BASE_PATH}IMG_2346.GIF`,
      index: `${BG_BASE_PATH}IMG_2342.GIF`
    };

    const bgStage = document.getElementById('bg-media-stage');
    const bgMediaImg = document.getElementById('bg-media-img');

    let wantedBackground = '';
    function updateModeBackground(mode) {
      if (!bgStage || !bgMediaImg) return;
      if (BACKGROUND_STYLE === 'hud') { CynHud.show(mode); return; }
      const src = MODE_BACKGROUNDS[mode] || MODE_BACKGROUNDS.base;
      const probe = new Image();
      wantedBackground = src;
      probe.onload = () => {
        if (wantedBackground !== src) return; // he switched again before this one arrived
        bgMediaImg.src = src;
        bgStage.classList.add('has-media');
      };
      probe.onerror = () => {
        if (wantedBackground !== src) return;
        bgStage.classList.remove('has-media');
      };
      probe.src = src;
    }

    const MODE_ORDER = ['base', 'night', 'planning', 'engineering', 'library', 'martialArts', 'index'];
    const MODE_TITLES = {
      base: 'Base Mode',
      night: 'Night Mode',
      planning: 'Planning Mode',
      engineering: 'Engineering Mode',
      library: 'Library Mode',
      martialArts: 'Martial Arts Mode',
      index: 'Offline Index'
    };

    const MODE_CUES = {
      base: ['Head tilt.', 'Small wave.', 'Happy tail wag.'],
      night: ['Slow blink.', 'Quiet giggle.', 'Soft purr.'],
      planning: ['Happy tail wag.', 'Head tilt.', 'Small wave.'],
      engineering: ['Curious tilt.', 'Excited wiggle.', 'Head tilt.'],
      library: ['Quiet giggle.', 'Curious tilt.', 'Light sip.'],
      martialArts: ['Excited wiggle.', 'Long stare.', 'Head tilt.'],
      index: ['Curious tilt.', 'Head tilt.', 'Slow blink.']
    };

    /* Searchable Offline Index & Natural Intent Matcher */
    const OFFLINE_INDEX_ITEMS = [
      { sec: 'Life', mode: 'base', tags: ['water', 'leak', 'valve', 'breaker', 'outlet', 'plumbing', 'fix', 'repair', 'home'], text: 'Shut off main water valve / reset tripped breaker', nextAction: 'Add "Check water valve / breaker panel" to Planning tasks' },
      { sec: 'Life', mode: 'base', tags: ['cook', 'food', 'temp', 'temperature', 'kitchen', 'convert', 'recipe', 'measurement'], text: 'Safe internal cooking temps & kitchen conversions', nextAction: 'Ask for specific meat/bake temps or cup-to-gram conversions' },
      { sec: 'Life', mode: 'base', tags: ['first aid', 'burn', 'cut', 'bleed', 'emergency', 'outage', 'blackout', 'storm', 'safety'], text: 'Basic first-aid response & emergency blackout checklist', nextAction: 'Add "Check flashlights & first-aid kit" to Planning tasks' },
      { sec: 'Life', mode: 'base', tags: ['stain', 'clean', 'tool', 'screw', 'drill', 'maintenance', 'chore', 'fix'], text: 'Home maintenance, stain removal & tool identification', nextAction: 'Add cleanup or repair step to your Planning list' },
      { sec: 'Life', mode: 'base', tags: ['car', 'tire', 'pressure', 'oil', 'fluid', 'drive', 'road', 'gps'], text: 'Car tire pressure, fluids & roadside readiness check', nextAction: 'Open Planning GPS or log tire/fluid check as a task' },
      { sec: 'Life', mode: 'night', tags: ['bleach', 'ammonia', 'cleaner', 'chemical', 'mix', 'fumes', 'safe'], text: 'Cleaning chemicals that must never be mixed', nextAction: 'Never mix bleach with ammonia, vinegar, or drain cleaners' },
      { sec: 'CAD/Lathe', mode: 'engineering', tags: ['fusion', 'cad', 'sketch', 'constrain', 'component', 'body', 'parameter', 'model'], text: 'Fusion 360 user parameters, Components vs Bodies & constraints', nextAction: 'Log needed CAD dimensions or parts in Engineering materials' },
      { sec: 'CAD/Lathe', mode: 'engineering', tags: ['3d print', 'print', 'filament', 'pla', 'petg', 'warping', 'bed', 'nozzle', 'z offset', 'flow', 'stringing'], text: '3D print temps, flow rate, Pressure Advance & Z-offset tuning', nextAction: 'Add filament/nozzle/calibration item to Engineering materials' },
      { sec: 'CAD/Lathe', mode: 'engineering', tags: ['lathe', 'rpm', 'sfm', 'speed', 'diameter', 'turning', 'chuck', 'boring', 'parting'], text: 'Lathe RPM formula: (SFM × 3.82) / Diameter (in)', nextAction: 'Plug in your SFM and stock diameter to get RPM' },
      { sec: 'CAD/Lathe', mode: 'engineering', tags: ['tap', 'drill', 'thread', 'pitch', 'hole', 'metric', 'imperial'], text: 'Tap drill formula: Metric (Major Dia - Pitch)', nextAction: 'Add tap/drill size to Engineering materials' },
      { sec: 'CAD/Lathe', mode: 'engineering', tags: ['4 jaw', 'chuck', 'centering', 'facing', 'parting', 'lathe'], text: '4-jaw chuck centering, facing, boring & parting-off', nextAction: 'Add lathe setup check to Engineering materials' },
      { sec: 'CAD/Lathe', mode: 'engineering', tags: ['jig', 'fixture', 'soft jaw', 'insert', 'boss', 'print'], text: 'Design printable jigs, soft jaws & heat-set insert bosses', nextAction: 'Add fixture/insert hardware to Engineering materials' },
      { sec: 'Capoeira', mode: 'martialArts', tags: ['ginga', 'esquiva', 'kick', 'compasso', 'martelo', 'rasteira', 'capoeira', 'flow', 'stiff', 'balance'], text: 'Ginga rhythm, weight shifts & esquiva transitions', nextAction: 'Start a 30s/60s timer or log a Ginga/Esquiva drill' },
      { sec: 'Capoeira', mode: 'martialArts', tags: ['warm up', 'stretch', 'wrist', 'hip', 'shoulder', 'ankle', 'mobility', 'tight'], text: 'Wrist, hip, shoulder & ankle warm-up progressions', nextAction: 'Run a 30s or 60s mobility interval on the timer' },
      { sec: 'Capoeira', mode: 'martialArts', tags: ['pain', 'sore', 'tired', 'rest', 'rpe', 'push', 'injury', 'overtrain'], text: 'DOMS vs sharp joint pain & RPE 1–10 effort calibration', nextAction: 'Log effort/notes in Training Log or take a rest timer' },
      { sec: 'Capoeira', mode: 'martialArts', tags: ['solo', 'mirror', 'practice', 'routine', 'session', 'drill'], text: 'Solo mirror-drill checklist & 30/60-min practice structure', nextAction: 'Log your drill sets and reps in Martial Arts' },
      { sec: 'Capoeira', mode: 'martialArts', tags: ['water', 'hydrate', 'eat', 'meal', 'protein', 'snack', 'recovery', 'sleep'], text: 'Hydration, electrolytes, pre/post-workout meal timing', nextAction: 'Log post-session recovery in Training Log' },
      { sec: 'Library', mode: 'library', tags: ['watch', 'movie', 'show', 'anime', 'watchlist', 'queue', 'seen'], text: 'Add to To Watch / Going to Watch / Have Watched queue', nextAction: 'Say "add [title] to watchlist" or save in Library' },
      { sec: 'Library', mode: 'library', tags: ['book', 'read', 'page', 'pages', 'chapter', 'left', 'percent', 'progress'], text: 'Track exact book page progress and reading %', nextAction: 'Say "page [number] of [book]" to update progress' },
      { sec: 'Library', mode: 'library', tags: ['outline', 'story', 'character', 'world', 'chapter', 'write', 'draft'], text: 'Book outline chapters, Character Bible & Worldbuilding Bible', nextAction: 'Save your chapter/character note in Library' },
      { sec: 'Library', mode: 'library', tags: ['idea', 'note', 'thought', 'brainstorm', 'inbox'], text: 'Quick-capture Idea Inbox & tagged note organization', nextAction: 'Type your idea or switch to Library to save it' },
      { sec: 'Planning', mode: 'planning', tags: ['priority', 'top 3', 'mit', 'important', 'today', 'plan', 'schedule', 'overwhelmed'], text: 'Top 3 Non-Negotiable Priorities (MITs) for today', nextAction: 'Click "Top 3 MITs" in Planning to structure your day' },
      { sec: 'Planning', mode: 'planning', tags: ['morning', 'start day', 'check in', 'wake', 'energy'], text: 'Morning Check-In & Evening Shutdown Review', nextAction: 'Click "Morning Check-In" or "Evening Review" in Planning' },
      { sec: 'Planning', mode: 'planning', tags: ['next 2 hours', 'focus', 'pomodoro', 'sprint', 'concentrate'], text: 'Next 2 Hours focus view & Pomodoro sprints (25/5)', nextAction: 'Click "Next 2 Hours" in Planning or start a timer' },
      { sec: 'Planning', mode: 'planning', tags: ['week', 'weekly', 'too much', 'busy', 'capacity', 'overbooked'], text: 'Weekly Capacity Check (keep planned tasks under 75%)', nextAction: 'Trim or defer tasks in Planning so your week stays realistic' },
      { sec: 'Planning', mode: 'planning', tags: ['markdown', 'export', 'checklist', 'copy', 'tasks'], text: 'Export daily/weekly plans as clean Markdown checklist', nextAction: 'Click "Copy Markdown" in Planning' }
    ];

    const SYNONYM_MAP = [
      ['fix', ['repair', 'troubleshoot', 'solve', 'broken', 'issue', 'problem', 'stuck', 'wont', "won't", 'help']],
      ['water', ['leak', 'drip', 'pipe', 'sink', 'toilet', 'drain', 'hydrate', 'drink']],
      ['print', ['3d', 'filament', 'pla', 'petg', 'abs', 'tpu', 'nozzle', 'bed', 'slicer', 'warping']],
      ['lathe', ['turn', 'turning', 'chuck', 'boring', 'parting', 'rpm', 'sfm', 'thread', 'metal']],
      ['capoeira', ['ginga', 'esquiva', 'kick', 'roda', 'drill', 'workout', 'stretch', 'martial']],
      ['book', ['read', 'reading', 'page', 'pages', 'chapter', 'novel', 'story', 'outline']],
      ['watch', ['movie', 'show', 'series', 'anime', 'film', 'watchlist', 'queue']],
      ['plan', ['schedule', 'today', 'week', 'task', 'tasks', 'todo', 'to-do', 'priority', 'focus', 'time']]
    ];

    function expandQueryTokens(lower) {
      const baseTokens = lower.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
      const expanded = new Set(baseTokens);
      baseTokens.forEach(tok => {
        SYNONYM_MAP.forEach(([root, syns]) => {
          if (tok === root || syns.includes(tok)) {
            expanded.add(root);
            syns.forEach(s => expanded.add(s));
          }
        });
      });
      return Array.from(expanded);
    }

    function findMatchingCapabilities(text) {
      const lower = text.toLowerCase();
      const tokens = expandQueryTokens(lower);
      return OFFLINE_INDEX_ITEMS
        .map(item => {
          let score = 0;
          const hay = (item.text + ' ' + item.sec + ' ' + (item.tags || []).join(' ')).toLowerCase();
          tokens.forEach(t => {
            if (t.length >= 2 && new RegExp('(?:^|[^a-z0-9])' + t + '(?:$|[^a-z0-9])').test(hay)) score += 1;
          });
          return { item, score };
        })
        .filter(x => x.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 3)
        .map(x => x.item);
    }
