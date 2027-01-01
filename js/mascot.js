    /* Cyn Sprite System */
    const sprite = document.getElementById('cyn-sprite');
    const TOTAL_FRAMES = 160;

    const ACTION_GROUPS = {
      walk: ['shime1_1.png', 'shime1_2.png', 'shime1_3.png', 'shime1_4.png', 'shime1_5.png', 'shime1_6.png', 'shime1_7.png', 'shime1_8.png', 'shime1.png', 'shime2.png', 'shime2a.png', 'shime3.png', 'shime3a.png'],
      climb: ['shime20.png', 'shime20a.png', 'shime21.png', 'shime21a.png', 'shime22.png', 'shime22a.png'],
      sit: ['shime30.png', 'shime30a.png', 'shime30b.png', 'shime34.png', 'shime34a.png', 'shime35.png', 'shime35a.png'],
      tea: ['shime41.png', 'shime41a.png', 'shime41b.png', 'shime41c.png', 'shime41d.png'],
      lay: ['shime30.png', 'shime30a.png', 'shime30b.png', 'shime33a.png', 'shime33b.png', 'shime33c.png', 'shime33d.png', 'shime33e.png', 'shime33f.png', 'shime33g.png', 'shime33h.png', 'shime33i.png', 'shime33j.png', 'shime33k.png', 'shime33l.png'],
      fall: ['shime14a_1.png', 'shime15.png', 'shime16.png', 'shime17.png', 'shime18.png', 'shime18a.png', 'shime19.png', 'shime19a.png'],
      drag: ['shime15.png', 'shime16.png', 'shime17.png', 'shime18.png']
    };

    const allFallbackFrames = [
      'shime1_1.png', 'shime1_2.png', 'shime1_3.png', 'shime1_4.png', 'shime1_5.png', 'shime1_6.png', 'shime1_7.png', 'shime1_8.png',
      'shime12a.png', 'shime12b.png', 'shime13_1.png', 'shime14_1.png', 'shime14a_1.png',
      'shime25a4.png', 'shime25a5.png', 'shime25a6.png', 'shime25a7.png', 'shime25a8.png', 'shime25a9.png',
      'shime33a.png', 'shime33b.png', 'shime33c.png', 'shime33d.png', 'shime33e.png', 'shime33f.png', 'shime33g.png', 'shime33h.png', 'shime33i.png', 'shime33j.png', 'shime33k.png', 'shime33l.png',
      'shime41a.png', 'shime41b.png', 'shime41c.png', 'shime41d.png'
    ];
    for (let i = 1; i <= TOTAL_FRAMES; i++) allFallbackFrames.push(`shime${i}.png`);

    function resolveFramePath(entry) {
      return entry.includes('/') ? entry : `${SPRITE_BASE_PATH}/${entry}`;
    }

    function getActionFrames(actionName) {
      const entries = ACTION_GROUPS[actionName] || [];
      return entries.length ? entries.map(resolveFramePath) : allFallbackFrames.map(resolveFramePath);
    }

    let posX = 20, posY = 8, vx = 5, vy = 0;
    let stateAction = 'walk', actionFrames = getActionFrames('walk');
    let subFrameIdx = 0, ticksInState = 0, globalErrors = 0;
    let isDragging = false, dragOffsetX = 0, dragOffsetY = 0;
    let downClientX = 0, downClientY = 0, movedDuringPress = false;
    let singleTapTimer = null;

    function getBounds() {
      const w = sprite.offsetWidth || 80, h = sprite.offsetHeight || 96;
      return { minX: 4, maxX: Math.max(20, window.innerWidth - w - 4), minY: 8, maxY: Math.max(80, window.innerHeight - h - 12) };
    }

    function clampPosition() {
      const b = getBounds();
      posX = Math.max(b.minX, Math.min(b.maxX, posX));
      posY = Math.max(b.minY, Math.min(b.maxY, posY));
    }

    function applySpritePosition() {
      sprite.style.left = posX + 'px';
      sprite.style.bottom = posY + 'px';
    }

    window.addEventListener('resize', () => { clampPosition(); applySpritePosition(); });

    function switchAction(nextAction) {
      stateAction = nextAction;
      ticksInState = 0;
      subFrameIdx = 0;
      actionFrames = getActionFrames((nextAction === 'climbRight' || nextAction === 'climbLeft') ? 'climb' : nextAction);
      if (actionFrames.length) sprite.src = actionFrames[0];
    }

    function handleSpriteTap() {
      if (singleTapTimer) {
        clearTimeout(singleTapTimer);
        singleTapTimer = null;
        switchAction('lay');
      } else {
        singleTapTimer = setTimeout(() => {
          singleTapTimer = null;
          switchAction('tea');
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
      if (posY > 12) { vy = 0; switchAction('fall'); }
      else { posY = 8; switchAction('walk'); }
      applySpritePosition();
    }

    sprite.addEventListener('pointerup', releaseDrag);
    sprite.addEventListener('pointercancel', releaseDrag);
    sprite.addEventListener('dragstart', (e) => e.preventDefault());

    sprite.onerror = () => {
      globalErrors++;
      if (globalErrors >= TOTAL_FRAMES * 2) { sprite.style.display = 'none'; return; }
      if (actionFrames.length > 1) {
        actionFrames.splice(subFrameIdx, 1);
        subFrameIdx = subFrameIdx % Math.max(1, actionFrames.length);
      } else {
        actionFrames = allFallbackFrames.map(resolveFramePath);
        subFrameIdx = (subFrameIdx + 1) % actionFrames.length;
      }
      sprite.src = actionFrames[subFrameIdx];
    };

    setInterval(() => {
      if (sprite.style.display === 'none' || actionFrames.length === 0) return;
      const b = getBounds();
      ticksInState++;

      if (!isDragging) {
        if (stateAction === 'walk') {
          posX += vx; posY = b.minY;
          sprite.style.transform = vx < 0 ? 'scaleX(-1)' : 'scaleX(1)';
          if (posX >= b.maxX) { posX = b.maxX; switchAction('climbRight'); vy = 5; }
          else if (posX <= b.minX) { posX = b.minX; switchAction('climbLeft'); vy = 5; }
          else if (ticksInState > 28 && Math.random() < 0.08) switchAction('sit');
        } else if (stateAction === 'sit' || stateAction === 'tea') {
          sprite.style.transform = vx < 0 ? 'scaleX(-1)' : 'scaleX(1)';
          if (ticksInState >= 16) switchAction('walk');
        } else if (stateAction === 'lay') {
          posY = b.minY;
          sprite.style.transform = vx < 0 ? 'scaleX(-1)' : 'scaleX(1)';
          if (ticksInState >= 28) switchAction('walk');
        } else if (stateAction === 'climbRight') {
          posY += vy; sprite.style.transform = 'rotate(-90deg)';
          if (posY >= b.maxY) { switchAction('fall'); vx = -4; }
        } else if (stateAction === 'climbLeft') {
          posY += vy; sprite.style.transform = 'rotate(90deg)';
          if (posY >= b.maxY) { switchAction('fall'); vx = 4; }
        } else if (stateAction === 'fall') {
          posY -= 11; posX += vx;
          sprite.style.transform = vx < 0 ? 'scaleX(-1)' : 'scaleX(1)';
          posX = Math.max(b.minX, Math.min(b.maxX, posX));
          if (posY <= b.minY) { posY = b.minY; switchAction('walk'); }
        }
      } else if (movedDuringPress) {
        sprite.style.transform = 'scale(1.06)';
      }

      applySpritePosition();
      subFrameIdx = (subFrameIdx + 1) % actionFrames.length;
      sprite.src = actionFrames[subFrameIdx];
    }, 220);

