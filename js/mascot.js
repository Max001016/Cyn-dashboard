    /* Cyn Sprite System */
    const sprite = document.getElementById('cyn-sprite');
    /* The sprites are drawn facing left. Climbing frames are already upright against a
       left wall, so they are mirrored for the right wall and never rotated. */
    const ACTION_GROUPS = {
      walk: ['1', '2', '2a', '1', '3', '3a'],
      sit: ['11', '11', '15', '16', '15', '17', '15', '15'],
      climb: ['14', '14_1', '12', '12a', '12b', '13', '13_1', '14a', '14a_1'],
      fall: ['4', '4a'],
      land: ['18', '18a', '19', '19a'],
      drag: ['5', '6', '7', '6'],
      // Standing with her cup, a sip that leaks straight out, then a pleased face.
      tea: ['91', '92', '91', '93', '91', '94', '95', '96', '97', '96', '97', '95', '98', '93', '99', '99'],
      // On her tummy, kicking her feet and playing with two little figures.
      lay: ['50', '51', '52', '53', '54', '55', '56', '57', '58', '59', '60', '61', '60', '61', '62', '63', '64', '64']
    };
    // These play through a fixed number of times; the others repeat until something happens.
    const PLAYS = { land: 1, sit: 2, tea: 1, lay: 3 };

    function getActionFrames(actionName) {
      return ACTION_GROUPS[actionName].map(name => `${SPRITE_BASE_PATH}/shime${name}.png`);
    }
    // Load every pose once, so a fall or a landing never waits for its first picture.
    const preloaded = [...new Set(Object.keys(ACTION_GROUPS).flatMap(getActionFrames))].map(src => {
      const image = new Image();
      image.src = src;
      return image;
    });

    const TICK_MS = 220, GROUND = 8;
    let posX = 20, posY = GROUND, vx = 5, vy = 0;
    let stateAction = 'walk', actionFrames = getActionFrames('walk');
    let subFrameIdx = 0, ticksInState = 0, globalErrors = 0, playsLeft = 0;
    let restAfterLanding = '', nextRest = 'tea', ticksUntilRest = restDelay();
    let isDragging = false, dragOffsetX = 0, dragOffsetY = 0;
    let downClientX = 0, downClientY = 0, movedDuringPress = false;
    let singleTapTimer = null;

    /* A quiet rest once every 40 to 80 seconds or so, at the next moment she is out on the floor. */
    function restDelay() { return 180 + Math.floor(Math.random() * 180); }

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
    }

    window.addEventListener('resize', () => { clampPosition(); applySpritePosition(); });

    function switchAction(nextAction) {
      stateAction = nextAction;
      ticksInState = 0;
      subFrameIdx = 0;
      playsLeft = PLAYS[nextAction] || 0;
      actionFrames = getActionFrames(isClimbing() ? 'climb' : nextAction);
      if (isClimbing()) posX = wallX();
      if (nextAction === 'fall') vy = 0;
      sprite.src = actionFrames[0];
    }
    /* Resting happens on the floor. In the air or on a wall she drops first. */
    function rest(action) {
      ticksUntilRest = restDelay();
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
        if (posX >= b.maxX) switchAction('climbRight');
        else if (posX <= b.minX) switchAction('climbLeft');
        else if (ticksUntilRest <= 0 && ticksInState > 10) {
          rest(nextRest);
          nextRest = nextRest === 'tea' ? 'lay' : 'tea';
        } else if (ticksInState > 28 && Math.random() < 0.04) switchAction('sit');
      } else if (isClimbing()) {
        posY += 5;
        if (posY >= b.maxY) {
          posY = b.maxY;
          vx = action === 'climbRight' ? -5 : 5;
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
    function finishAction() {
      const next = stateAction === 'land' && restAfterLanding ? restAfterLanding : 'walk';
      restAfterLanding = '';
      switchAction(next);
    }
    function tickSprite() {
      if (sprite.style.display === 'none') return;
      if (isDragging && !movedDuringPress) return;
      const before = stateAction;
      ticksInState++;
      ticksUntilRest--;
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
