(() => {
  const appRoot = document.getElementById('app');
  const talkBtn = document.getElementById('talkBtn');
  const quotaBadge = document.getElementById('quotaBadge');
  const quotaText = document.getElementById('quotaText');
  const settingsBtn = document.getElementById('settingsBtn');
  const settingsModal = document.getElementById('settingsModal');
  const dailyLimitInput = document.getElementById('dailyLimit');
  const saveSettingsBtn = document.getElementById('saveSettings');

  const presetModal = document.getElementById('presetModal');
  const countdownScreen = document.getElementById('countdownScreen');
  const finishOverlay = document.getElementById('finishOverlay');
  const timeInside = document.getElementById('timeInside');
  const backBtn = document.getElementById('backBtn');
  const pauseBtn = document.getElementById('pauseBtn');
  const resumeBtn = document.getElementById('resumeBtn');
  const resetBtn = document.getElementById('resetBtn');
  const okBtn = document.getElementById('okBtn');
  const soundToggle = document.getElementById('soundToggle');
  const vibrateToggle = document.getElementById('vibrateToggle');
  const closeBtns = document.querySelectorAll('.close');
  const chips = document.querySelectorAll('.chip'); // SINGLE declaration
  const toast = document.getElementById('toast');

  // SVG circle math
  const fg = document.querySelector('.dial .fg');
  const R = 52;
  const CIRC = 2 * Math.PI * R;
  fg.style.strokeDasharray = String(CIRC);
  fg.style.strokeDashoffset = String(CIRC);
  fg.style.transition = 'none';

  // Storage keys
  const K_LIMIT = 'TR_daily_limit';
  const K_USED = 'TR_used';
  const K_DATE = 'TR_date';

  function todayStr(){
    const d = new Date();
    return d.toISOString().slice(0,10);
  }
  function loadLimit(){
    const v = localStorage.getItem(K_LIMIT);
    return v !== null ? Math.max(0, parseInt(v, 10)) : 5;
  }
  function loadUsageEnsureDate(){
    const d = localStorage.getItem(K_DATE);
    const t = todayStr();
    if (d !== t){
      localStorage.setItem(K_DATE, t);
      localStorage.setItem(K_USED, '0');
      return 0;
    }
    const used = parseInt(localStorage.getItem(K_USED) || '0', 10);
    return Math.max(0, used);
  }
  function saveLimit(n){
    localStorage.setItem(K_LIMIT, String(Math.max(0, Math.floor(n))));
  }
  function setUsed(n){
    localStorage.setItem(K_USED, String(Math.max(0, Math.floor(n))));
    localStorage.setItem(K_DATE, todayStr());
  }

  let dailyLimit = loadLimit();
  let usedToday = loadUsageEnsureDate();
  updateQuotaUI();

  function showQuotaToast(msg){
    toast.textContent = msg;
    toast.classList.remove('hidden');
    setTimeout(()=> toast.classList.add('hidden'), 1800);
  }

  function updateQuotaUI(){
    const remaining = Math.max(0, dailyLimit - usedToday);
    quotaBadge.textContent = `${remaining}/${dailyLimit}`;
    quotaText.textContent = `Requests left today: ${remaining} of ${dailyLimit}`;
    talkBtn.disabled = (remaining <= 0);
    talkBtn.classList.toggle('disabled', remaining <= 0);
  }

  // Settings modal
  settingsBtn.addEventListener('click', () => {
    dailyLimitInput.value = dailyLimit;
    show(settingsModal);
  });
  saveSettingsBtn.addEventListener('click', () => {
    const val = parseInt(dailyLimitInput.value || '0', 10);
    dailyLimit = Math.max(0, val);
    saveLimit(dailyLimit);
    updateQuotaUI();
    hide(settingsModal);
  });

  // Modal helpers
  function show(el){ el.classList.remove('hidden'); el.setAttribute('aria-hidden','false'); }
  function hide(el){ el.classList.add('hidden'); el.setAttribute('aria-hidden','true'); }

  talkBtn.addEventListener('click', () => {
    const remaining = Math.max(0, dailyLimit - usedToday);
    if (remaining <= 0){
      showQuotaToast('No requests left today.');
      talkBtn.style.transform = 'translateY(0) scale(1.02)';
      setTimeout(()=> talkBtn.style.transform = '', 180);
      return;
    }
    show(presetModal);
  });

  closeBtns.forEach(btn => btn.addEventListener('click', () => hide(presetModal)));

  // Audio beep
  let audioCtx = null;
  function beep() {
    if (!soundToggle.checked) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = 'sine';
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.25, audioCtx.currentTime + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.35);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(); o.stop(audioCtx.currentTime + 0.4);
    } catch {}
  }
  function vibrate() {
    if (!vibrateToggle.checked) return;
    if (navigator.vibrate) navigator.vibrate([120, 80, 120, 80, 200]);
  }

  let total = 0;
  let startTime = 0;
  let paused = false;
  let pauseStartedAt = 0;
  let pausedAccum = 0;
  let rafId = 0;

  function fmt(sec){
    const m = Math.floor(sec / 60);
    const s = Math.ceil(sec % 60);
    return `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
  }
  function getElapsedMs(nowMs){
    const currentPause = paused ? (nowMs - pauseStartedAt) : 0;
    return Math.max(0, nowMs - startTime - pausedAccum - currentPause);
  }
  function updateVisual(now){
    const elapsedMs = getElapsedMs(now);
    const totalMs = total*1000;
    const remaining = Math.max(0, totalMs - elapsedMs);
    const remainingSec = remaining/1000;
    timeInside.textContent = fmt(remainingSec);
    const progress = Math.min(1, elapsedMs/totalMs);
    fg.style.strokeDashoffset = String(CIRC * (1 - progress));

    const ratio = remainingSec / total;
    appRoot.classList.remove('state-normal','state-warn','state-danger');
    if (ratio <= 0.10) appRoot.classList.add('state-danger');
    else if (ratio <= 0.25) appRoot.classList.add('state-warn');
    else appRoot.classList.add('state-normal');
    return remaining <= 0;
  }
  function loop(now){
    const done = updateVisual(now);
    if (done){
      cancelAnimationFrame(rafId);
      fg.style.strokeDashoffset = '0';
      beep(); setTimeout(beep, 220);
      vibrate(); show(finishOverlay); return;
    }
    rafId = requestAnimationFrame(loop);
  }
  function startCountdown(seconds){
    total = seconds;
    startTime = performance.now();
    paused = false; pausedAccum = 0;
    timeInside.textContent = fmt(total);
    fg.style.strokeDashoffset = String(CIRC);
    hide(presetModal); show(countdownScreen);
    if (rafId) cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(loop);
  }

  // Consume a use when a preset is chosen and countdown starts
  chips.forEach(chip => chip.addEventListener('click', () => {
    const seconds = Number(chip.dataset.seconds||0);
    const remaining = Math.max(0, dailyLimit - usedToday);
    if (remaining <= 0){
      hide(presetModal);
      showQuotaToast('No requests left today.');
      return;
    }
    if (seconds>0){
      usedToday += 1; setUsed(usedToday); updateQuotaUI();
      startCountdown(seconds);
    }
  }));

  // Controls
  pauseBtn.addEventListener('click', () => {
    if (paused) return;
    paused = true; pauseStartedAt = performance.now();
    pauseBtn.disabled = true; resumeBtn.disabled = false;
  });
  resumeBtn.addEventListener('click', () => {
    if (!paused) return;
    const now = performance.now(); pausedAccum += (now - pauseStartedAt);
    paused = false; pauseBtn.disabled = false; resumeBtn.disabled = true;
  });
  resetBtn.addEventListener('click', () => {
    cancelAnimationFrame(rafId);
    fg.style.strokeDashoffset = String(CIRC);
    hide(countdownScreen); show(presetModal);
    appRoot.classList.remove('state-warn','state-danger'); appRoot.classList.add('state-normal');
  });
  backBtn.addEventListener('click', () => {
    cancelAnimationFrame(rafId);
    fg.style.strokeDashoffset = String(CIRC);
    hide(countdownScreen); show(presetModal);
    appRoot.classList.remove('state-warn','state-danger'); appRoot.classList.add('state-normal');
  });
  okBtn.addEventListener('click', () => {
    hide(finishOverlay); hide(countdownScreen);
    appRoot.classList.remove('state-warn','state-danger'); appRoot.classList.add('state-normal');
  });

  // Keyboard Esc
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!settingsModal.classList.contains('hidden')) hide(settingsModal);
      else if (!presetModal.classList.contains('hidden')) hide(presetModal);
      else hide(countdownScreen);
    }
  });
})();