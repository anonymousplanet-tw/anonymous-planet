(() => {
  const countEl = document.getElementById('count');
  const wood = document.getElementById('wood');
  const sound = document.getElementById('sound');
  const reset = document.getElementById('reset');
  const back = document.querySelector('.back');
  let key, count, midnightTimer, resetTimer, hitTimer;
  let awaitingReset = false;

  function cancelReset() {
    clearTimeout(resetTimer);
    awaitingReset = false;
    reset.textContent = '重設今日次數';
    reset.style.background = '';
  }

  function readCount() {
    try {
      const n = Number(localStorage.getItem(key));
      count = Number.isSafeInteger(n) && n >= 0 ? n : 0;
    } catch { /* Keep counting in memory when storage is unavailable. */ }
    countEl.textContent = count;
  }

  function syncDay() {
    const now = new Date();
    const today = 'muyu-count-' + now.toLocaleDateString('en-CA');
    if (today !== key) {
      key = today;
      count = 0;
      cancelReset();
      readCount();
    }
    const midnight = new Date(now);
    midnight.setHours(24, 0, 0, 0);
    clearTimeout(midnightTimer);
    midnightTimer = setTimeout(syncDay, midnight - now);
  }

  function saveCount(value) {
    count = value;
    countEl.textContent = value;
    try { localStorage.setItem(key, String(value)); } catch { /* Memory still works. */ }
  }

  // Decode once. Each tap gets its own source so its tail can overlap the next.
  let audio, output, sample, enabled = true;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (AudioCtx) {
    try {
      audio = new AudioCtx();
      output = audio.createGain();
      output.gain.value = 0.7;
      output.connect(audio.destination);
      fetch('./assets/muyu.mp3')
        .then(response => {
          if (!response.ok) throw new Error('Audio unavailable');
          return response.arrayBuffer();
        })
        .then(bytes => audio.decodeAudioData(bytes))
        .then(buffer => { sample = buffer; })
        .catch(() => { /* Use the original synthesized knock. */ });
    } catch { /* Counting is independent of sound support. */ }
  }

  function knock() {
    if (!enabled || !output) return;
    if (audio.state !== 'running') audio.resume().catch(() => {});
    if (sample) {
      const hit = audio.createBufferSource();
      hit.buffer = sample;
      hit.connect(output);
      hit.start();
      return;
    }
    const t = audio.currentTime;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.frequency.setValueAtTime(330, t);
    osc.frequency.exponentialRampToValueAtTime(165, t + 0.18);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.32, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
    osc.connect(gain);
    gain.connect(output);
    osc.start(t);
    osc.stop(t + 0.34);
  }

  wood.addEventListener('click', () => {
    syncDay();
    cancelReset();
    saveCount(count + 1);
    knock();
    clearTimeout(hitTimer);
    wood.classList.remove('hit');
    void wood.offsetWidth;
    wood.classList.add('hit');
    hitTimer = setTimeout(() => wood.classList.remove('hit'), 140);
    const label = document.createElement('span');
    label.className = 'float';
    label.textContent = '功德 +1';
    wood.append(label);
    setTimeout(() => label.remove(), 800);
  });

  sound.setAttribute('aria-pressed', 'true');
  sound.addEventListener('click', () => {
    enabled = !enabled;
    sound.textContent = enabled ? '🔊 音效開啟' : '🔇 音效關閉';
    sound.setAttribute('aria-pressed', String(enabled));
    if (output) output.gain.value = enabled ? 0.7 : 0;
  });

  reset.addEventListener('click', () => {
    syncDay();
    clearTimeout(resetTimer);
    if (awaitingReset) {
      saveCount(0);
      awaitingReset = false;
      reset.textContent = '已歸零 ✓';
      resetTimer = setTimeout(cancelReset, 1100);
    } else {
      awaitingReset = true;
      reset.textContent = '確認歸零？';
      reset.style.background = '#f2eafa';
      resetTimer = setTimeout(cancelReset, 5000);
    }
  });
  document.addEventListener('click', event => {
    if (!reset.contains(event.target)) cancelReset();
  });
  reset.addEventListener('blur', cancelReset);
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    if (awaitingReset) cancelReset();
    else if (window.parent !== window) back.click();
    else return;
    event.preventDefault();
  });

  if (window.parent !== window) {
    back.addEventListener('click', event => {
      event.preventDefault();
      cancelReset();
      parent.postMessage('muyu:return', location.origin === 'null' ? '*' : location.origin);
    });
    window.addEventListener('message', event => {
      if (event.source !== parent || event.origin !== location.origin) return;
      if (event.data === 'muyu:closed') cancelReset();
      if (event.data === 'muyu:opened') syncDay();
    });
  }
  window.addEventListener('storage', event => {
    syncDay();
    if (event.key === key || event.key === null) readCount();
  });
  window.addEventListener('pagehide', cancelReset);
  window.addEventListener('pageshow', syncDay);
  window.addEventListener('focus', syncDay);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) cancelReset();
    else syncDay();
  });
  syncDay();
})();
