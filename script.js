// =====================================================
// THE MYSTERY ESCAPE ROOM - ENHANCED GAME ENGINE
// Pure Vanilla JavaScript (no external dependencies)
// =====================================================

// ---------- 1. DIFFICULTY & PUZZLE DATA ----------

const DIFFICULTIES = {
  relaxed: {
    key: "relaxed",
    name: "Explorer",
    label: "EXPLORER",
    time: 8 * 60,
    hintCost: 5,
    multiplier: 1
  },
  normal: {
    key: "normal",
    name: "Detective",
    label: "DETECTIVE",
    time: 5 * 60,
    hintCost: 10,
    multiplier: 1
  },
  hard: {
    key: "hard",
    name: "Speedrunner",
    label: "SPEEDRUNNER",
    time: 3 * 60,
    hintCost: 15,
    multiplier: 1.5
  }
};

const puzzles = [
  {
    id: 0,
    title: "The Silent Clock",
    description: "Inspect the wall clock and enter the frozen hour it displays.",
    accepts: ["7", "07", "seven"],
    canonical: "7",
    placeholder: "Enter the clock hour (1 digit)",
    hint: "Inspect the Wall Clock. The dark hour hand points to 7 while the red minute hand points to 12."
  },
  {
    id: 1,
    title: "The Candlelight Ledger",
    description: "Read the old leather tome on the desk and solve its riddle using clues in the room.",
    accepts: ["17", "seventeen"],
    canonical: "17",
    placeholder: "Enter the tome's answer",
    hint: "Double the frozen clock hour (7 × 2 = 14) and add the 3 lit candles on the wall sconce."
  },
  {
    id: 2,
    title: "The Ultraviolet Safe",
    description: "Discover the hidden color order behind the painting, then switch on the UV Lamp to read the bookshelf.",
    accepts: ["249"],
    canonical: "249",
    placeholder: "Enter the 3-digit safe code",
    hint: "Click the Painting to see Teal → Blue → Gold. Turn ON the UV Lamp to read the bookshelf digits: Teal=2, Blue=4, Gold=9."
  },
  {
    id: 3,
    title: "The Master Exit Lock",
    description: "Combine all three solved codes in order (Puzzle 1 + Puzzle 2 + Puzzle 3) to unlock the exit door.",
    accepts: ["717249"],
    canonical: "717249",
    placeholder: "Enter the 6-digit master code",
    hint: "Join your three solved codes without spaces: 7, then 17, then 249 → 717249."
  }
];

const objectClues = {
  clock: {
    label: "Wall Clock",
    inventory: "Clock: 7",
    getMessage: () =>
      "The brass wall clock is frozen at 7:00. Scratched on the rim: 'First digit of the study lock.'"
  },
  book: {
    label: "Old Tome",
    inventory: "Tome Riddle",
    getMessage: () =>
      "Inside the leather tome, a handwritten note reads: 'Double the frozen hour, then add the number of lit candles in this room.'"
  },
  candles: {
    label: "Wall Candles",
    inventory: "3 Lit Candles",
    getMessage: () =>
      "Three wax candles burn steadily on the wall sconce. Keep that count of 3 in mind."
  },
  lamp: {
    label: "UV Desk Lamp",
    inventory: "UV Lamp",
    getMessage: (state) =>
      state.uvActive
        ? "UV Blacklight switched ON! Hidden ink now glows on the bookshelf spines."
        : "UV Blacklight switched OFF. Warm study lighting restored."
  },
  painting: {
    label: "Framed Painting",
    inventory: "Order: Teal → Blue → Gold",
    getMessage: () =>
      "You slide the painting aside and find a hidden color sequence engraved in the wall: TEAL → BLUE → GOLD."
  },
  bookshelf: {
    label: "Bookshelf",
    inventory: "Bookshelf Spines",
    getMessage: (state) =>
      state.uvActive
        ? "Under UV light, glowing digits appear on the book spines: Blue = 4, Gold = 9, Teal = 2!"
        : "Three colored books stand on the shelf: Blue, Gold, and Teal. Faint ink shimmers on their spines — try turning on the UV Lamp."
  },
  box: {
    label: "Brass Safe",
    inventory: "Brass Safe",
    getMessage: (state) =>
      state.currentPuzzle >= 3
        ? "The brass safe clicks open! Inside is a note: 'Master Exit Code = Puzzle 1 + Puzzle 2 + Puzzle 3 in order.'"
        : "The heavy brass safe sits locked on the desk. Its 3-digit dial awaits the Painting + Bookshelf code."
  },
  door: {
    label: "Exit Door",
    inventory: "Exit Keypad",
    getMessage: (state) =>
      state.gameWon
        ? "The lock glows emerald green and the heavy oak door swings open!"
        : `The exit door is deadbolted. ${puzzles.length - state.currentPuzzle} lock(s) remaining.`
  }
};

// ---------- 2. GAME STATE ----------

const STORAGE_KEYS = {
  highScorePrefix: "escapeHighScore_",
  bestTimePrefix: "escapeBestTime_",
  soundMuted: "escapeSoundMuted"
};

function getHighScoreKey(diffKey = selectedDifficulty) {
  return STORAGE_KEYS.highScorePrefix + diffKey;
}

function getBestTimeKey(diffKey = selectedDifficulty) {
  return STORAGE_KEYS.bestTimePrefix + diffKey;
}

let selectedDifficulty = "normal";
let score = 0;
let timeLeft = DIFFICULTIES.normal.time;
let currentPuzzle = 0;
let solvedCodes = [];
let timerId = null;
let transitionTimeoutId = null;

let gameActive = false;
let gameOver = false;
let gameWon = false;
let isPaused = false;
let modalPaused = false;
let isTransitioning = false;
let uvActive = false;
let paintingRevealed = false;
let mistakes = 0;
let soundEnabled = true;

const collectedClues = new Set();
const hintsUsed = new Set();
let bookshelfSeenUnderUV = false;

let audioCtx = null;
let confirmCallback = null;

// ---------- 3. DOM REFERENCES ----------

const welcomeScreen = document.getElementById("welcomeScreen");
const gameScreen = document.getElementById("gameScreen");
const resultScreen = document.getElementById("resultScreen");

const timerElement = document.getElementById("timer");
const scoreElement = document.getElementById("score");
const puzzleNumberElement = document.getElementById("puzzleNumber");
const cluesFoundElement = document.getElementById("cluesFound");
const difficultyBadge = document.getElementById("difficultyBadge");
const progressBar = document.getElementById("progressBar");

const roomScene = document.getElementById("roomScene");
const uvToggleButton = document.getElementById("uvToggleButton");
const pauseButton = document.getElementById("pauseButton");
const pauseOverlay = document.getElementById("pauseOverlay");
const soundToggleButton = document.getElementById("soundToggleButton");

const puzzleTitle = document.getElementById("puzzleTitle");
const puzzleDescription = document.getElementById("puzzleDescription");
const levelLabel = document.getElementById("levelLabel");
const solvedCodesBadge = document.getElementById("solvedCodesBadge");
const clueSourceTag = document.getElementById("clueSourceTag");
const clueText = document.getElementById("clueText");
const inventoryList = document.getElementById("inventoryList");
const answerInput = document.getElementById("answerInput");
const submitButton = document.getElementById("submitButton");
const hintButton = document.getElementById("hintButton");
const feedback = document.getElementById("feedback");

const helpModal = document.getElementById("helpModal");
const confirmModal = document.getElementById("confirmModal");
const confirmTitle = document.getElementById("confirmTitle");
const confirmMessage = document.getElementById("confirmMessage");

const paintingButton = document.querySelector('.room-object[data-object="painting"]');
const boxButton = document.querySelector('.room-object[data-object="box"]');
const doorButton = document.querySelector('.room-object[data-object="door"]');
const keypadButtons = document.querySelectorAll(".key-btn");

// ---------- 4. SAFE STORAGE & WEB AUDIO ----------

function safeGetStorage(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetStorage(key, value) {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // Ignore storage errors in restricted contexts.
  }
}

function safeRemoveStorage(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore storage errors in restricted contexts.
  }
}

function playTone(freq, duration, type = "sine", volume = 0.08, delay = 0) {
  if (!soundEnabled) {
    return;
  }
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) {
      return;
    }
    if (!audioCtx) {
      audioCtx = new AudioContextClass();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume();
    }

    const startAt = audioCtx.currentTime + delay;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startAt);

    gain.gain.setValueAtTime(volume, startAt);
    gain.gain.exponentialRampToValueAtTime(0.001, startAt + duration);

    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(startAt);
    osc.stop(startAt + duration);
  } catch {
    // Audio playback is optional; ignore browser restrictions.
  }
}

function playSound(effect) {
  if (effect === "key") {
    playTone(580, 0.06, "triangle", 0.05);
  } else if (effect === "inspect") {
    playTone(520, 0.09, "sine", 0.06);
    playTone(680, 0.11, "sine", 0.05, 0.06);
  } else if (effect === "uv") {
    playTone(340, 0.08, "sine", 0.06);
    playTone(760, 0.14, "sine", 0.05, 0.05);
  } else if (effect === "hint") {
    playTone(440, 0.12, "triangle", 0.06);
    playTone(392, 0.14, "triangle", 0.05, 0.09);
  } else if (effect === "error") {
    playTone(190, 0.16, "sawtooth", 0.06);
    playTone(150, 0.18, "sawtooth", 0.05, 0.11);
  } else if (effect === "success") {
    playTone(523.25, 0.1, "sine", 0.07);
    playTone(659.25, 0.1, "sine", 0.07, 0.08);
    playTone(783.99, 0.18, "sine", 0.08, 0.16);
  } else if (effect === "win") {
    playTone(523.25, 0.11, "triangle", 0.08, 0);
    playTone(659.25, 0.11, "triangle", 0.08, 0.1);
    playTone(783.99, 0.11, "triangle", 0.08, 0.2);
    playTone(1046.5, 0.35, "triangle", 0.09, 0.3);
  } else if (effect === "lose") {
    playTone(300, 0.18, "sawtooth", 0.06, 0);
    playTone(230, 0.22, "sawtooth", 0.06, 0.16);
    playTone(170, 0.35, "sawtooth", 0.06, 0.34);
  }
}

function toggleSound() {
  soundEnabled = !soundEnabled;
  safeSetStorage(STORAGE_KEYS.soundMuted, soundEnabled ? "false" : "true");
  updateSoundButton();
  if (soundEnabled) {
    playSound("key");
  }
}

function updateSoundButton() {
  soundToggleButton.textContent = soundEnabled ? "🔊 Sound On" : "🔇 Muted";
  soundToggleButton.setAttribute("aria-pressed", String(soundEnabled));
}

// ---------- 5. SCREEN & DISPLAY MANAGEMENT ----------

function formatTime(totalSeconds) {
  const safeSeconds = Math.max(0, totalSeconds);
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = safeSeconds % 60;
  return String(minutes).padStart(2, "0") + ":" + String(seconds).padStart(2, "0");
}

function showScreen(screenName) {
  welcomeScreen.classList.remove("active");
  gameScreen.classList.remove("active");
  resultScreen.classList.remove("active");

  if (screenName === "welcome") {
    welcomeScreen.classList.add("active");
  } else if (screenName === "game") {
    gameScreen.classList.add("active");
  } else if (screenName === "result") {
    resultScreen.classList.add("active");
  }
}

function setFeedback(message, type = "") {
  feedback.textContent = message;
  feedback.className = "";
  if (type) {
    feedback.classList.add("feedback-" + type);
  }
}

function updateDisplay() {
  const diff = DIFFICULTIES[selectedDifficulty];
  scoreElement.textContent = score;
  timerElement.textContent = formatTime(timeLeft);

  if (timeLeft <= 60 && gameActive) {
    timerElement.classList.add("timer-warning");
  } else {
    timerElement.classList.remove("timer-warning");
  }

  puzzleNumberElement.textContent =
    Math.min(currentPuzzle + 1, puzzles.length) + " / " + puzzles.length;

  cluesFoundElement.textContent =
    collectedClues.size + " / " + Object.keys(objectClues).length;

  const progress = (currentPuzzle / puzzles.length) * 100;
  progressBar.style.width = progress + "%";

  solvedCodesBadge.textContent =
    solvedCodes.length > 0 ? "Codes: " + solvedCodes.join(" • ") : "Codes: —";

  hintButton.textContent = `Get Hint (-${diff.hintCost} pts)`;
  hintButton.disabled = hintsUsed.has(currentPuzzle) || isTransitioning;
}

function setInteractiveControlsDisabled(disabled) {
  submitButton.disabled = disabled;
  answerInput.disabled = disabled;
  keypadButtons.forEach((btn) => {
    btn.disabled = disabled;
  });
}

// ---------- 6. START, PAUSE & TIMER ----------

function startGame() {
  const diff = DIFFICULTIES[selectedDifficulty];

  clearInterval(timerId);
  clearTimeout(transitionTimeoutId);

  score = 0;
  timeLeft = diff.time;
  currentPuzzle = 0;
  solvedCodes = [];
  mistakes = 0;
  gameActive = true;
  gameOver = false;
  gameWon = false;
  isPaused = false;
  modalPaused = false;
  isTransitioning = false;
  uvActive = false;
  paintingRevealed = false;
  bookshelfSeenUnderUV = false;

  collectedClues.clear();
  hintsUsed.clear();

  // Reset room visuals
  roomScene.classList.remove("uv-active");
  uvToggleButton.classList.remove("active");
  uvToggleButton.textContent = "🟣 UV Lamp: OFF";
  uvToggleButton.setAttribute("aria-pressed", "false");

  paintingButton.classList.remove("revealed");
  boxButton.classList.remove("safe-unlocked");
  doorButton.classList.remove("door-unlocked");
  pauseOverlay.classList.add("hidden");
  pauseButton.textContent = "⏸ Pause";
  pauseButton.setAttribute("aria-pressed", "false");

  document.querySelectorAll(".room-object").forEach((el) => {
    el.classList.remove("inspected");
  });

  difficultyBadge.textContent = diff.label;
  setInteractiveControlsDisabled(false);

  showScreen("game");
  displayPuzzle();
  updateInventory();
  updateDisplay();
  startTimer();
  playSound("inspect");
}

function startTimer() {
  clearInterval(timerId);
  timerId = setInterval(() => {
    if (!gameActive || gameOver || isPaused || modalPaused || isTransitioning) {
      return;
    }

    timeLeft--;
    updateDisplay();

    if (timeLeft <= 0) {
      timeLeft = 0;
      endGame(false);
    }
  }, 1000);
}

function togglePause(forceState = null) {
  if (!gameActive || gameOver) {
    return;
  }
  isPaused = forceState !== null ? forceState : !isPaused;
  pauseOverlay.classList.toggle("hidden", !isPaused);
  pauseButton.textContent = isPaused ? "▶ Resume" : "⏸ Pause";
  pauseButton.setAttribute("aria-pressed", String(isPaused));
  setInteractiveControlsDisabled(isPaused || isTransitioning);
}

// ---------- 7. PUZZLE DISPLAY & UV MODE ----------

function displayPuzzle() {
  const puzzle = puzzles[currentPuzzle];

  puzzleTitle.textContent = puzzle.title;
  puzzleDescription.textContent = puzzle.description;
  levelLabel.textContent = `PUZZLE ${currentPuzzle + 1} OF ${puzzles.length}`;

  clueSourceTag.textContent = "Current Objective";
  clueText.textContent = "Click objects in the study to search for clues.";
  answerInput.value = "";
  answerInput.placeholder = puzzle.placeholder;

  setFeedback("");
  updateDisplay();
}

function toggleUvLight(fromLampObject = false) {
  if (!gameActive || gameOver || isPaused) {
    return;
  }

  uvActive = !uvActive;
  roomScene.classList.toggle("uv-active", uvActive);
  uvToggleButton.classList.toggle("active", uvActive);
  uvToggleButton.textContent = uvActive ? "🟣 UV Lamp: ON" : "🟣 UV Lamp: OFF";
  uvToggleButton.setAttribute("aria-pressed", String(uvActive));

  const isNewLamp = !collectedClues.has("lamp");
  if (isNewLamp) {
    collectedClues.add("lamp");
    const lampBtn = document.querySelector('.room-object[data-object="lamp"]');
    if (lampBtn) {
      lampBtn.classList.add("inspected");
    }
    score += 5;
    updateInventory();
  }

  clueSourceTag.textContent = "UV Desk Lamp";
  clueText.textContent = objectClues.lamp.getMessage({ uvActive });
  const uvMsg = uvActive
    ? "UV blacklight enabled — inspect the bookshelf!"
    : "UV blacklight turned off.";
  setFeedback(isNewLamp ? `New clue discovered (+5 pts)! ${uvMsg}` : uvMsg, "info");

  if (!fromLampObject) {
    updateDisplay();
    playSound("uv");
  }
}

// ---------- 8. OBJECT INSPECTION & INVENTORY ----------

function inspectObject(objectName) {
  if (!gameActive || gameOver || isPaused) {
    return;
  }

  const clueData = objectClues[objectName];
  if (!clueData) {
    return;
  }

  if (objectName === "lamp") {
    toggleUvLight(true);
    updateDisplay();
    playSound("uv");
    return;
  }

  if (objectName === "painting" && !paintingRevealed) {
    paintingRevealed = true;
    paintingButton.classList.add("revealed");
  }

  if (objectName === "bookshelf" && uvActive) {
    bookshelfSeenUnderUV = true;
  }

  const isNew = !collectedClues.has(objectName);
  if (isNew) {
    collectedClues.add(objectName);
    const btn = document.querySelector(`.room-object[data-object="${objectName}"]`);
    if (btn) {
      btn.classList.add("inspected");
    }
    score += 5;
  }

  updateInventory();
  updateDisplay();

  clueSourceTag.textContent = clueData.label;
  clueText.textContent = clueData.getMessage({
    uvActive,
    currentPuzzle,
    gameWon
  });

  if (objectName !== "lamp") {
    setFeedback(
      isNew ? `New clue discovered (+5 pts): ${clueData.label}` : `Reviewed: ${clueData.label}`,
      "info"
    );
    playSound("inspect");
  }
}

function updateInventory() {
  inventoryList.innerHTML = "";

  if (collectedClues.size === 0) {
    const emptyItem = document.createElement("li");
    emptyItem.className = "empty-clue";
    emptyItem.textContent = "No clues collected yet.";
    inventoryList.appendChild(emptyItem);
    return;
  }

  for (const objectName of collectedClues) {
    const li = document.createElement("li");
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "clue-chip";

    let label = objectClues[objectName].inventory;
    if (objectName === "bookshelf" && bookshelfSeenUnderUV) {
      label = "UV Books: B=4, G=9, T=2";
    }

    chip.textContent = "✓ " + label;
    chip.title = "Click to re-read this clue";
    chip.addEventListener("click", () => {
      if (!gameActive || gameOver || isPaused) {
        return;
      }
      clueSourceTag.textContent = objectClues[objectName].label;
      clueText.textContent = objectClues[objectName].getMessage({
        uvActive,
        currentPuzzle,
        gameWon
      });
      setFeedback(`Reviewing clue: ${objectClues[objectName].label}`, "info");
      playSound("key");
    });

    li.appendChild(chip);
    inventoryList.appendChild(li);
  }
}

// ---------- 9. ANSWER CHECKING & KEYPAD ----------

function checkAnswer() {
  if (!gameActive || gameOver || isPaused || isTransitioning) {
    return;
  }

  const rawValue = answerInput.value.trim().toLowerCase();
  if (rawValue === "") {
    setFeedback("Enter a code or answer first.", "error");
    triggerInputShake();
    playSound("error");
    return;
  }

  const puzzle = puzzles[currentPuzzle];
  const diff = DIFFICULTIES[selectedDifficulty];

  if (puzzle.accepts.includes(rawValue)) {
    const earned = Math.round(30 * diff.multiplier);
    score += earned;
    solvedCodes.push(puzzle.canonical);

    isTransitioning = true;
    setInteractiveControlsDisabled(true);

    if (currentPuzzle === 2) {
      boxButton.classList.add("safe-unlocked");
    }

    setFeedback(`Correct! Lock ${currentPuzzle + 1} opened (+${earned} pts)`, "success");
    updateDisplay();

    if (currentPuzzle === puzzles.length - 1) {
      doorButton.classList.add("door-unlocked");
      playSound("win");
    } else {
      playSound("success");
    }

    transitionTimeoutId = setTimeout(() => {
      isTransitioning = false;
      if (!gameActive || gameOver) {
        return;
      }

      if (currentPuzzle === puzzles.length - 1) {
        endGame(true);
      } else {
        currentPuzzle++;
        setInteractiveControlsDisabled(false);
        displayPuzzle();
        answerInput.focus();
      }
    }, 750);
  } else {
    mistakes++;
    score = Math.max(0, score - 5);
    setFeedback("Incorrect code. Try again! (-5 pts)", "error");
    updateDisplay();
    triggerInputShake();
    answerInput.select();
    playSound("error");
  }
}

function triggerInputShake() {
  answerInput.classList.remove("shake");
  void answerInput.offsetWidth;
  answerInput.classList.add("shake");
}

function handleKeypadPress(key) {
  if (!gameActive || gameOver || isPaused || isTransitioning) {
    return;
  }

  playSound("key");
  if (key === "clear") {
    answerInput.value = "";
  } else if (key === "back") {
    answerInput.value = answerInput.value.slice(0, -1);
  } else if (answerInput.value.length < 12) {
    answerInput.value += key;
  }
  answerInput.focus();
}

// ---------- 10. HINT SYSTEM ----------

function showHint() {
  if (!gameActive || gameOver || isPaused || isTransitioning) {
    return;
  }

  if (hintsUsed.has(currentPuzzle)) {
    setFeedback("Hint already revealed for this puzzle.", "info");
    return;
  }

  const diff = DIFFICULTIES[selectedDifficulty];
  score = Math.max(0, score - diff.hintCost);
  hintsUsed.add(currentPuzzle);

  clueSourceTag.textContent = "Detective Hint";
  clueText.textContent = "HINT: " + puzzles[currentPuzzle].hint;
  setFeedback(`Hint unlocked (-${diff.hintCost} pts)`, "info");
  updateDisplay();
  playSound("hint");
}

// ---------- 11. END GAME, RANKING & RECORDS ----------

function calculateRank(won, secondsLeft, totalTime) {
  if (!won) {
    return "Locked In • Keep Investigating";
  }
  const ratio = secondsLeft / totalTime;
  if (ratio >= 0.5 && hintsUsed.size === 0 && mistakes === 0) {
    return "Rank S • Master Detective";
  }
  if (ratio >= 0.3 && hintsUsed.size <= 1) {
    return "Rank A • Sharp Investigator";
  }
  if (ratio >= 0.12) {
    return "Rank B • Resourceful Sleuth";
  }
  return "Rank C • Narrow Escape";
}

function endGame(playerWon) {
  if (gameOver) {
    return;
  }

  clearInterval(timerId);
  clearTimeout(transitionTimeoutId);

  gameOver = true;
  gameActive = false;
  gameWon = playerWon;
  isTransitioning = false;

  const diff = DIFFICULTIES[selectedDifficulty];
  const elapsedSeconds = diff.time - timeLeft;
  let timeBonus = 0;
  let noHintBonus = 0;

  if (playerWon) {
    timeBonus = Math.round((timeLeft / 5) * diff.multiplier);
    noHintBonus = hintsUsed.size === 0 ? 25 : 0;
    score += timeBonus + noHintBonus;
    progressBar.style.width = "100%";

    document.getElementById("resultIcon").textContent = "🏆";
    document.getElementById("resultEyebrow").textContent = "MISSION COMPLETE";
    document.getElementById("resultTitle").textContent = "You Escaped the Study!";
    document.getElementById("resultMessage").textContent =
      "Every lock gave way and the oak exit door swung open into the night air.";
    document.getElementById("resultTime").textContent = formatTime(elapsedSeconds);
    document.getElementById("resultPuzzles").textContent = `${puzzles.length} / ${puzzles.length}`;
  } else {
    document.getElementById("resultIcon").textContent = "⌛";
    document.getElementById("resultEyebrow").textContent = "TIME IS UP";
    document.getElementById("resultTitle").textContent = "Room Still Locked!";
    document.getElementById("resultMessage").textContent =
      "The midnight bell chimed before the final lock opened. Inspect closely and try again!";
    document.getElementById("resultTime").textContent = formatTime(diff.time);
    document.getElementById("resultPuzzles").textContent = `${currentPuzzle} / ${puzzles.length}`;
    playSound("lose");
  }

  const isNewRecord = saveRecords(playerWon, elapsedSeconds);
  const rankText = calculateRank(playerWon, timeLeft, diff.time);
  document.getElementById("resultBadge").textContent =
    isNewRecord ? `${rankText} • NEW HIGH SCORE!` : rankText;

  document.getElementById("finalScore").textContent = score;
  document.getElementById("resultBreakdown").textContent =
    `Clues: ${collectedClues.size}/${Object.keys(objectClues).length} • ` +
    `Hints: ${hintsUsed.size} • Mistakes: ${mistakes}` +
    (playerWon ? ` • Time Bonus: +${timeBonus} • No-Hint Bonus: +${noHintBonus}` : "");

  showScreen("result");
}

function saveRecords(playerWon, elapsedSeconds) {
  const highScoreKey = getHighScoreKey(selectedDifficulty);
  const bestTimeKey = getBestTimeKey(selectedDifficulty);
  const oldHighScore = Number(safeGetStorage(highScoreKey)) || 0;
  let newRecord = false;

  if (score > oldHighScore) {
    safeSetStorage(highScoreKey, score);
    newRecord = true;
  }

  if (playerWon) {
    const oldBestTime = Number(safeGetStorage(bestTimeKey));
    if (!oldBestTime || elapsedSeconds < oldBestTime) {
      safeSetStorage(bestTimeKey, elapsedSeconds);
    }
  }

  return newRecord;
}

function displayRecords() {
  const diff = DIFFICULTIES[selectedDifficulty];
  const bestScore = Number(safeGetStorage(getHighScoreKey(selectedDifficulty))) || 0;
  const bestTime = Number(safeGetStorage(getBestTimeKey(selectedDifficulty)));

  document.getElementById("recordDiffScore").textContent = diff.name;
  document.getElementById("recordDiffTime").textContent = diff.name;
  document.getElementById("bestScoreWelcome").textContent = bestScore;
  document.getElementById("bestTimeWelcome").textContent =
    bestTime > 0 ? formatTime(bestTime) : "--:--";
}

// ---------- 12. MODALS & CONFIRMATION ----------

function openHelpModal() {
  if (gameActive && !gameOver && !isPaused) {
    modalPaused = true;
  }
  helpModal.classList.remove("hidden");
  document.getElementById("closeModalButton").focus();
}

function closeHelpModal() {
  helpModal.classList.add("hidden");
  modalPaused = false;
}

function openConfirmModal(title, message, onConfirm) {
  if (gameActive && !gameOver && !isPaused) {
    modalPaused = true;
  }
  confirmTitle.textContent = title;
  confirmMessage.textContent = message;
  confirmCallback = onConfirm;
  confirmModal.classList.remove("hidden");
  document.getElementById("confirmCancelButton").focus();
}

function closeConfirmModal() {
  confirmModal.classList.add("hidden");
  confirmCallback = null;
  modalPaused = false;
}

function restartGame() {
  openConfirmModal(
    "Restart Investigation?",
    "Your current score and collected clues for this run will be reset.",
    () => startGame()
  );
}

function resetProgress() {
  openConfirmModal(
    "Reset Saved Records?",
    "This will erase your saved high scores and fastest escape times across all difficulties, and return to the home screen.",
    () => {
      clearInterval(timerId);
      clearTimeout(transitionTimeoutId);

      Object.keys(DIFFICULTIES).forEach((diffKey) => {
        safeRemoveStorage(getHighScoreKey(diffKey));
        safeRemoveStorage(getBestTimeKey(diffKey));
      });
      safeRemoveStorage("escapeHighScore");
      safeRemoveStorage("escapeBestTime");

      gameActive = false;
      gameOver = false;
      isPaused = false;
      modalPaused = false;
      isTransitioning = false;

      displayRecords();
      showScreen("welcome");
    }
  );
}

// ---------- 13. EVENT LISTENERS ----------

document.querySelectorAll(".difficulty-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".difficulty-btn").forEach((b) => b.classList.remove("selected"));
    btn.classList.add("selected");
    selectedDifficulty = btn.dataset.difficulty;
    displayRecords();
    playSound("key");
  });
});

document.getElementById("startButton").addEventListener("click", startGame);
document.getElementById("submitButton").addEventListener("click", checkAnswer);

answerInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    checkAnswer();
  }
});

keypadButtons.forEach((btn) => {
  btn.addEventListener("click", () => handleKeypadPress(btn.dataset.key));
});

document.querySelectorAll(".room-object").forEach((btn) => {
  btn.addEventListener("click", () => inspectObject(btn.dataset.object));
});

uvToggleButton.addEventListener("click", () => toggleUvLight(false));
pauseButton.addEventListener("click", () => togglePause());
document.getElementById("resumeButton").addEventListener("click", () => togglePause(false));

hintButton.addEventListener("click", showHint);
document.getElementById("restartButton").addEventListener("click", restartGame);
document.getElementById("resetButton").addEventListener("click", resetProgress);
document.getElementById("howToPlayButton").addEventListener("click", openHelpModal);
document.getElementById("instructionsButton").addEventListener("click", openHelpModal);
document.getElementById("closeModalButton").addEventListener("click", closeHelpModal);

document.getElementById("confirmCancelButton").addEventListener("click", closeConfirmModal);
document.getElementById("confirmOkButton").addEventListener("click", () => {
  const fn = confirmCallback;
  closeConfirmModal();
  if (typeof fn === "function") {
    fn();
  }
});

helpModal.addEventListener("click", (event) => {
  if (event.target === helpModal) {
    closeHelpModal();
  }
});

confirmModal.addEventListener("click", (event) => {
  if (event.target === confirmModal) {
    closeConfirmModal();
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    if (!helpModal.classList.contains("hidden")) {
      closeHelpModal();
    } else if (!confirmModal.classList.contains("hidden")) {
      closeConfirmModal();
    }
  }
});

document.getElementById("playAgainButton").addEventListener("click", startGame);
document.getElementById("homeButton").addEventListener("click", () => {
  clearInterval(timerId);
  clearTimeout(transitionTimeoutId);
  gameActive = false;
  displayRecords();
  showScreen("welcome");
});

soundToggleButton.addEventListener("click", toggleSound);

// ---------- 14. INITIALIZE ----------

soundEnabled = safeGetStorage(STORAGE_KEYS.soundMuted) !== "true";
updateSoundButton();
displayRecords();
