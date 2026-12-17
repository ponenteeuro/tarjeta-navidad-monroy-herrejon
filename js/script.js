(() => {
  const envelopeStage = document.getElementById("envelopeStage");
  const envelopeBtn = document.getElementById("envelopeBtn");
  const cardStage = document.getElementById("cardStage");
  const replayBtn = document.getElementById("replayBtn");
  const musicBtn = document.getElementById("musicBtn");

  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let isTransitioning = false;
  let timers = [];

  // === CAJA DE MÚSICA SUTIL ("Noche de Paz" en Fa mayor) ===
  // Ajusta este valor si la quieres aún más bajita (ej. 0.05) o un poco más presente (ej. 0.12)
  const MUSIC_VOLUME = 0.08;
  const EIGHTH_SEC = 0.34; // ritmo pausado y acogedor

  // Formato: [frecuencia melodía, frecuencia bajo opcional, duración en corcheas]
  const MELODY = [
    [523.25, 174.61, 3], [587.33, null, 1], [523.25, null, 2],
    [440.00, 261.63, 6],
    [523.25, 174.61, 3], [587.33, null, 1], [523.25, null, 2],
    [440.00, 261.63, 6],
    [783.99, 261.63, 4], [783.99, null, 2],
    [659.25, 196.00, 6],
    [698.46, 174.61, 4], [698.46, null, 2],
    [523.25, 220.00, 6],
    [587.33, 233.08, 4], [587.33, null, 2],
    [698.46, 293.66, 3], [659.25, null, 1], [587.33, null, 2],
    [523.25, 174.61, 3], [587.33, null, 1], [523.25, null, 2],
    [440.00, 261.63, 6],
    [587.33, 233.08, 4], [587.33, null, 2],
    [698.46, 293.66, 3], [659.25, null, 1], [587.33, null, 2],
    [523.25, 174.61, 3], [587.33, null, 1], [523.25, null, 2],
    [440.00, 261.63, 6],
    [783.99, 261.63, 4], [783.99, null, 2],
    [932.33, 196.00, 3], [783.99, null, 1], [659.25, null, 2],
    [698.46, 174.61, 6],
    [880.00, 261.63, 6],
    [698.46, 174.61, 2], [523.25, null, 2], [440.00, null, 2],
    [523.25, 261.63, 3], [466.16, null, 1], [392.00, null, 2],
    [349.23, 174.61, 6],
    [null, null, 4]
  ];

  let audioCtx = null;
  let masterGain = null;
  let filterNode = null;
  let schedulerId = null;
  let noteIndex = 0;
  let nextNoteTime = 0;
  let isMuted = false;
  let isPlaying = false;
  let userManuallyMuted = false;

  function updateMusicButton() {
    const active = isPlaying && !isMuted;
    musicBtn.classList.toggle("is-playing", active);
    musicBtn.setAttribute("aria-pressed", String(active));
    musicBtn.setAttribute("aria-label", active ? "Silenciar música de fondo" : "Activar música de fondo");
  }

  function initAudioContext() {
    if (audioCtx) return;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;

    audioCtx = new AudioContextClass();
    filterNode = audioCtx.createBiquadFilter();
    filterNode.type = "lowpass";
    filterNode.frequency.value = 2300;
    filterNode.Q.value = 0.7;

    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0;

    filterNode.connect(masterGain);
    masterGain.connect(audioCtx.destination);
  }

  function playChime(freq, startTime, durationSec, level, harmonicLevel) {
    if (!audioCtx || !filterNode || !freq) return;

    const decay = Math.min(2.6, Math.max(1.1, durationSec * 1.45));

    const osc = audioCtx.createOscillator();
    const env = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, startTime);

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(level, startTime + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + decay);

    osc.connect(env);
    env.connect(filterNode);
    osc.start(startTime);
    osc.stop(startTime + decay + 0.05);

    if (harmonicLevel > 0) {
      const overtone = audioCtx.createOscillator();
      const overEnv = audioCtx.createGain();
      const overDecay = decay * 0.45;
      overtone.type = "sine";
      overtone.frequency.setValueAtTime(freq * 2, startTime);

      overEnv.gain.setValueAtTime(0.0001, startTime);
      overEnv.gain.linearRampToValueAtTime(level * harmonicLevel, startTime + 0.006);
      overEnv.gain.exponentialRampToValueAtTime(0.0001, startTime + overDecay);

      overtone.connect(overEnv);
      overEnv.connect(filterNode);
      overtone.start(startTime);
      overtone.stop(startTime + overDecay + 0.05);
    }
  }

  function scheduleLoop() {
    if (!audioCtx || isMuted || audioCtx.state !== "running") return;

    const now = audioCtx.currentTime;
    if (nextNoteTime < now - 0.1) {
      nextNoteTime = now + 0.08;
    }

    while (nextNoteTime < now + 0.25) {
      const [melodyFreq, bassFreq, eighths] = MELODY[noteIndex];
      const dur = eighths * EIGHTH_SEC;

      if (melodyFreq) {
        playChime(melodyFreq, nextNoteTime, dur, 0.72, 0.18);
      }
      if (bassFreq) {
        playChime(bassFreq, nextNoteTime, dur * 1.4, 0.24, 0);
      }

      nextNoteTime += dur;
      noteIndex = (noteIndex + 1) % MELODY.length;
    }
  }

  function fadeGain(target, durationSec) {
    if (!audioCtx || !masterGain) return;
    const now = audioCtx.currentTime;
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setValueAtTime(masterGain.gain.value, now);
    masterGain.gain.linearRampToValueAtTime(target, now + durationSec);
  }

  function startMusic() {
    initAudioContext();
    if (!audioCtx) return;

    const activate = () => {
      if (isMuted) return;
      isPlaying = true;
      nextNoteTime = audioCtx.currentTime + 0.12;
      fadeGain(MUSIC_VOLUME, 2.2);
      if (!schedulerId) {
        schedulerId = window.setInterval(scheduleLoop, 60);
      }
      updateMusicButton();
    };

    if (audioCtx.state === "running") {
      activate();
    } else {
      audioCtx.resume().then(() => {
        if (audioCtx.state === "running") {
          activate();
        }
      }).catch(() => {});
    }
  }

  function toggleMusic() {
    if (!isPlaying || isMuted) {
      isMuted = false;
      userManuallyMuted = false;
      startMusic();
    } else {
      isMuted = true;
      userManuallyMuted = true;
      fadeGain(0, 0.45);
      updateMusicButton();
    }
  }

  // Intenta iniciar al abrir el link (funciona solo en navegadores que permiten autoplay)
  function tryAutoplay() {
    initAudioContext();
    if (audioCtx && audioCtx.state === "running") {
      startMusic();
    } else {
      updateMusicButton();
    }
  }

  // === ANIMACIÓN DEL SOBRE ===
  function schedule(fn, delay) {
    const id = window.setTimeout(fn, delay);
    timers.push(id);
  }

  function clearTimers() {
    timers.forEach((id) => window.clearTimeout(id));
    timers = [];
  }

  function openEnvelope() {
    if (isTransitioning) return;
    isTransitioning = true;
    envelopeBtn.setAttribute("aria-expanded", "true");
    envelopeBtn.disabled = true;

    // Desbloquea e inicia la caja de música con el toque del sobre (salvo si la silenciaron manualmente)
    if (!userManuallyMuted && (!isPlaying || isMuted)) {
      isMuted = false;
      startMusic();
    }

    if (prefersReducedMotion) {
      envelopeStage.hidden = true;
      cardStage.hidden = false;
      cardStage.classList.add("is-visible");
      cardStage.focus({ preventScroll: true });
      isTransitioning = false;
      return;
    }

    envelopeStage.classList.add("is-opening");

    schedule(() => {
      envelopeStage.classList.add("is-flap-open");
    }, 480);

    schedule(() => {
      envelopeStage.classList.add("is-card-peeking");
    }, 560);

    schedule(() => {
      envelopeStage.classList.add("is-fading");
    }, 1150);

    schedule(() => {
      envelopeStage.hidden = true;
      cardStage.hidden = false;

      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          cardStage.classList.add("is-visible");
          cardStage.focus({ preventScroll: true });
          isTransitioning = false;
        });
      });
    }, 1780);
  }

  function resetCard() {
    if (isTransitioning) return;
    isTransitioning = true;
    clearTimers();

    cardStage.classList.remove("is-visible");

    const fadeWait = prefersReducedMotion ? 50 : 650;
    schedule(() => {
      cardStage.hidden = true;
      envelopeStage.classList.remove("is-opening", "is-flap-open", "is-card-peeking", "is-fading");
      envelopeStage.hidden = false;
      envelopeBtn.disabled = false;
      envelopeBtn.setAttribute("aria-expanded", "false");
      isTransitioning = false;
    }, fadeWait);
  }

  envelopeBtn.addEventListener("click", openEnvelope);
  replayBtn.addEventListener("click", resetCard);
  musicBtn.addEventListener("click", toggleMusic);

  tryAutoplay();
})();