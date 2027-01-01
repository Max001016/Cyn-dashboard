    /* Cyn Sprite System */
    const sprite = document.getElementById('cyn-sprite');
    /* The sprites are drawn facing left. Climbing frames are already upright against a
       left wall, so they are mirrored for the right wall and never rotated. */
    /* Small things she does while she stops, so she never freezes. */
    const FIDGETS = {
      blink: ['78', '76', '77', '76', '78'],
      twitch: ['37', '38', '39', '38', '39', '37'], // one eye turns into a symbol
      claws: ['71', '72', '71', '73', '74', '73'],  // a happy wiggle with her little claws out
      tilt: ['1_1', '1_2', '1_3', '1_4', '1_5', '1_6', '1_5', '1_7', '1_8', '1_1'] // tips her head, then a small wave
    };
    const ACTION_GROUPS = {
      walk: ['1', '2', '2a', '1', '3', '3a'],
      stand: Object.values(FIDGETS).flat(), // each stop uses a few of these, see stopThen
      sit: ['11', '11', '15', '16', '15', '17', '15', '15'],
      climb: ['14', '14_1', '12', '12a', '12b', '13', '13_1', '14a', '14a_1'],
      fall: ['4', '4a'],
      land: ['18', '18a', '19', '19a'],
      drag: ['5', '6', '7', '6'],
      // Standing with her cup, a sip that leaks straight out, then a pleased face.
      tea: ['91', '92', '91', '93', '91', '94', '95', '96', '97', '96', '97', '95', '98', '93', '99', '99'],
      // On her tummy, kicking her feet and playing with two little figures.
      lay: ['50', '51', '52', '53', '54', '55', '56', '57', '58', '59', '60', '61', '60', '61', '62', '63', '64', '64'],
      // A little projector on her arm draws a hologram of somebody beside her.
      hologram: ['42', '42a', '43', '44', '45', '46', '46a', '46', '46a', '46', '46a', '46', '46a', '45', '44', '43', '42a', '42'],
      // She floats, spins a tiny planet, then crushes it.
      planet: ['30', '30a', '30b', '31', '32', '33', '33a', '33b', '33c', '33d', '33e', '33f', '33g', '33a', '33b', '33c', '33d', '33e', '33f', '33g', '33h', '33i', '33j', '33k', '33l', '31', '30b', '30a', '30']
    };
    // These play through a fixed number of times; the others repeat until something happens.
    const PLAYS = { land: 1, sit: 2, tea: 1, lay: 3, hologram: 1, planet: 1 };

    function getFrame(name) { return `${SPRITE_BASE_PATH}/shime${name}.png`; }
    function getActionFrames(actionName) { return ACTION_GROUPS[actionName].map(getFrame); }
    // Load every pose once, so a fall or a landing never waits for its first picture.
    const preloaded = [...new Set(Object.keys(ACTION_GROUPS).flatMap(getActionFrames))].map(src => {
      const image = new Image();
      image.src = src;
      return image;
    });

    const TICK_MS = 220, GROUND = 8, WALK_STEP = 7;
    let posX = 20, posY = GROUND, vx = WALK_STEP, vy = 0;
    let stateAction = 'walk', actionFrames = getActionFrames('walk');
    let subFrameIdx = 0, ticksInState = 0, globalErrors = 0, playsLeft = 0;
    let restAfterLanding = '', afterStop = '', plan = '', lastDone = '', stepsLeft = 20, climbTop = 0;
    let isDragging = false, dragOffsetX = 0, dragOffsetY = 0;
    let downClientX = 0, downClientY = 0, movedDuringPress = false;
    let singleTapTimer = null;

    /* What she does at the end of each walk. Higher numbers come up more often, and nothing comes
       up twice in a row. "turn" strolls back the other way; "climb" walks on to the wall ahead. */
    const PLANS = { turn: 2, climb: 3, tea: 3, lay: 2, hologram: 2, planet: 2, sit: 2 };
    function pickPlan() {
      PLANS.lay = CynMoods.isNight(new Date()) ? 5 : 2; // sleepier at night
      const names = Object.keys(PLANS).filter(name => name !== plan && name !== lastDone);
      let roll = Math.random() * names.reduce((sum, name) => sum + PLANS[name], 0);
      return names.find(name => (roll -= PLANS[name]) < 0) || names[0];
    }
    function planWalk() {
      plan = pickPlan();
      if (plan !== 'turn') lastDone = plan;
      stepsLeft = 10 + Math.floor(Math.random() * 35); // about 2 to 10 seconds
    }

    planWalk();

    /* After an action she often stops for 1 to 5 seconds before walking on, fidgeting all the while. */
    const STOP_SECONDS = { min: 1, max: 5 }, STOP_CHANCE = 0.6;
    function stopThen(action) {
      const { min, max } = STOP_SECONDS, seconds = min + Math.random() * (max - min);
      switchAction('stand');
      afterStop = action;
      playsLeft = 1;
      actionFrames = pickFidgets(Math.floor(seconds * 1000 / TICK_MS)).map(getFrame);
      sprite.src = actionFrames[0];
    }
    /* A nice word makes her wiggle her claws and wave, when she is on the floor and free. */
    function celebrate() {
      if (isDragging || posY > GROUND || ['fall', 'land'].includes(stateAction) || isClimbing()) return;
      switchAction('stand');
      afterStop = 'walk';
      playsLeft = 1;
      actionFrames = [...FIDGETS.claws, ...FIDGETS.claws, ...FIDGETS.tilt].map(getFrame);
      sprite.src = actionFrames[0];
    }
    /* Whole fidgets that fit in this many steps, never the same one twice in a row. */
    function pickFidgets(steps) {
      const shortest = Math.min(...Object.values(FIDGETS).map(names => names.length));
      const frames = [];
      let last = '';
      for (;;) {
        const room = Math.max(steps, shortest) - frames.length;
        const fits = Object.keys(FIDGETS).filter(name => name !== last && FIDGETS[name].length <= room);
        if (!fits.length) return frames;
        last = fits[Math.floor(Math.random() * fits.length)];
        frames.push(...FIDGETS[last]);
      }
    }

    function getBounds() {
      const w = sprite.offsetWidth || 80, h = sprite.offsetHeight || 96;
      return { minX: 4, maxX: Math.max(20, window.innerWidth - w - 4), minY: GROUND, maxY: Math.max(80, window.innerHeight - h - 12) };
    }

    function isClimbing() { return stateAction === 'climbLeft' || stateAction === 'climbRight'; }

    function clampPosition() {
      const b = getBounds();
      posX = Math.max(b.minX, Math.min(b.maxX, posX));
      posY = Math.max(b.minY, Math.min(b.maxY, posY));
      if (isClimbing()) posX = wallX();
    }
    /* The pictures have an empty margin in front of her. Tuck it past the edge so she touches the wall. */
    function wallX() {
      const w = sprite.offsetWidth || 96, margin = Math.round(w * 0.16);
      return stateAction === 'climbLeft' ? -margin : window.innerWidth - w + margin;
    }

    function applySpritePosition() {
      sprite.style.left = posX + 'px';
      sprite.style.bottom = posY + 'px';
      const facingRight = isClimbing() ? stateAction === 'climbRight' : vx > 0;
      sprite.style.transform = `scaleX(${facingRight ? -1 : 1})${stateAction === 'drag' ? ' scale(1.06)' : ''}`;
      placeBubble();
    }
    /* Her speech bubble floats over her head, and stays on the screen near a wall. */
    const bubble = document.getElementById('cyn-bubble');
    function placeBubble() {
      if (!bubble.classList.contains('shown')) return;
      const middle = posX + (sprite.offsetWidth || 96) / 2, width = bubble.offsetWidth;
      const left = Math.max(6, Math.min(window.innerWidth - width - 6, middle - width / 2));
      bubble.style.left = left + 'px';
      bubble.style.bottom = Math.min(posY + (sprite.offsetHeight || 96) + 10, window.innerHeight - bubble.offsetHeight - 6) + 'px';
      bubble.style.setProperty('--tail', Math.max(14, Math.min(width - 14, middle - left)) + 'px');
    }

    window.addEventListener('resize', () => { clampPosition(); applySpritePosition(); });

    function switchAction(nextAction) {
      stateAction = nextAction;
      ticksInState = 0;
      subFrameIdx = 0;
      playsLeft = PLAYS[nextAction] || 0;
      actionFrames = getActionFrames(isClimbing() ? 'climb' : nextAction);
      if (isClimbing()) {
        posX = wallX();
        const { minY, maxY } = getBounds();
        climbTop = minY + (maxY - minY) * (0.35 + Math.random() * 0.65); // not always to the top
      }
      if (nextAction === 'walk') planWalk();
      if (nextAction === 'fall') vy = 0;
      sprite.src = actionFrames[0];
    }
    /* Resting happens on the floor. In the air or on a wall she drops first. */
    function rest(action) {
      if (posY > GROUND) {
        restAfterLanding = action;
        if (stateAction !== 'fall') { clampToRoom(); switchAction('fall'); }
      } else switchAction(action);
    }
    function clampToRoom() {
      const b = getBounds();
      posX = Math.max(b.minX, Math.min(b.maxX, posX));
    }

    function handleSpriteTap() {
      if (singleTapTimer) {
        clearTimeout(singleTapTimer);
        singleTapTimer = null;
        rest('lay');
      } else {
        singleTapTimer = setTimeout(() => {
          singleTapTimer = null;
          if (!isDragging) rest('tea');
        }, 350);
      }
    }

    sprite.addEventListener('pointerdown', (e) => {
      if (sprite.style.display === 'none') return;
      e.preventDefault();
      isDragging = true;
      movedDuringPress = false;
      downClientX = e.clientX;
      downClientY = e.clientY;
      sprite.classList.add('dragging');
      if (sprite.setPointerCapture) { try { sprite.setPointerCapture(e.pointerId); } catch (_) {} }
      dragOffsetX = e.clientX - posX;
      dragOffsetY = (window.innerHeight - e.clientY) - posY;
    });

    sprite.addEventListener('pointermove', (e) => {
      if (!isDragging) return;
      e.preventDefault();
      if (Math.hypot(e.clientX - downClientX, e.clientY - downClientY) > 6 && !movedDuringPress) {
        movedDuringPress = true;
        switchAction('drag');
      }
      if (movedDuringPress) {
        posX = e.clientX - dragOffsetX;
        posY = (window.innerHeight - e.clientY) - dragOffsetY;
        clampPosition();
        applySpritePosition();
      }
    });

    function releaseDrag(e) {
      if (!isDragging) return;
      isDragging = false;
      sprite.classList.remove('dragging');
      if (e && e.pointerId !== undefined && sprite.releasePointerCapture) {
        try { sprite.releasePointerCapture(e.pointerId); } catch (_) {}
      }
      if (!movedDuringPress) { handleSpriteTap(); return; }
      clampPosition();
      if (posY > GROUND + 4) switchAction('fall');
      else { posY = GROUND; switchAction('walk'); }
      applySpritePosition();
    }

    sprite.addEventListener('pointerup', releaseDrag);
    sprite.addEventListener('pointercancel', releaseDrag);
    sprite.addEventListener('dragstart', (e) => e.preventDefault());

    sprite.onload = () => { globalErrors = 0; };
    sprite.onerror = () => {
      if (++globalErrors > 40) { sprite.style.display = 'none'; return; }
      if (actionFrames.length > 1) {
        actionFrames.splice(subFrameIdx, 1);
        subFrameIdx %= actionFrames.length;
        sprite.src = actionFrames[subFrameIdx];
      }
    };

    /* Moves her one step and may change what she is doing. */
    function moveSprite() {
      const b = getBounds(), action = stateAction;
      if (action === 'walk') {
        posX += vx; posY = b.minY;
        const atWall = vx > 0 ? posX >= b.maxX : posX <= b.minX;
        if (atWall && plan === 'climb') { clampToRoom(); switchAction(vx > 0 ? 'climbRight' : 'climbLeft'); }
        else if (atWall) { clampToRoom(); vx = -vx; }
        else if (--stepsLeft <= 0 && plan !== 'climb') startNext(plan);
      } else if (isClimbing()) {
        posY += 5;
        if (posY >= Math.min(climbTop, b.maxY)) {
          posY = Math.min(posY, b.maxY);
          vx = action === 'climbRight' ? -WALK_STEP : WALK_STEP;
          clampToRoom();
          switchAction('fall');
        }
      } else if (action === 'fall') {
        // She reached the floor on the last step, so the landing starts only now.
        if (posY <= b.minY) { switchAction('land'); return; }
        vy = Math.min(vy + 5, 45);
        posY = Math.max(b.minY, posY - vy);
        posX += Math.sign(vx) * 3;
        clampToRoom();
      }
    }
    function startNext(action) {
      if (action === 'turn') vx = -vx;
      switchAction(action === 'turn' ? 'walk' : action);
    }
    function finishAction() {
      if (stateAction === 'stand') startNext(afterStop);
      else if (stateAction === 'land' && restAfterLanding) {
        switchAction(restAfterLanding); // asked for by a tap, so no waiting
      } else {
        // After a rest she may wander off either way. After a climb she walks away from the wall.
        const next = stateAction !== 'land' && Math.random() < 0.5 ? 'turn' : 'walk';
        if (Math.random() < STOP_CHANCE) stopThen(next); else startNext(next);
      }
      restAfterLanding = '';
    }
    function tickSprite() {
      if (sprite.style.display === 'none') return;
      if (isDragging && !movedDuringPress) return;
      const before = stateAction;
      ticksInState++;
      if (!isDragging) moveSprite();
      // A new action shows its first picture for a full step before moving on.
      if (stateAction === before) {
        const last = subFrameIdx >= actionFrames.length - 1;
        if (last && playsLeft && --playsLeft === 0) finishAction();
        else {
          subFrameIdx = (subFrameIdx + 1) % actionFrames.length;
          sprite.src = actionFrames[subFrameIdx];
        }
      }
      applySpritePosition();
    }
    setInterval(tickSprite, TICK_MS);
