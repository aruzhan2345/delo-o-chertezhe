"use strict";

const defaultLanguage = "ru";
const baseClues = translations[defaultLanguage].clues;
const clueTotal = Object.keys(baseClues).length;
const storageKey = "clockmaker-case-progress-v2";
const languageStorageKey = "clockmaker-case-language";
const solutionHour = 10;
const solutionMinute = 25;

const languageSelect = document.getElementById("language-select");
const hotspots = document.querySelectorAll(".hotspot[data-clue]");
const progressMarks = document.querySelectorAll(".progress-marks i");
const clueCount = document.getElementById("clue-count");
const emptyNotebook = document.getElementById("empty-notebook");
const entries = document.getElementById("entries");
const announcement = document.getElementById("announcement");

const dialog = document.getElementById("evidence");
const evidenceTitle = document.getElementById("evidence-title");
const evidenceDescription = document.getElementById("evidence-description");
const evidenceSketch = document.getElementById("evidence-sketch");
const evidenceAction = document.getElementById("evidence-action");
const closeEvidence = document.getElementById("close-evidence");

const inspectClock = document.getElementById("inspect-clock");
const clockDialog = document.getElementById("clock-dialog");
const closeClock = document.getElementById("close-clock");
const clockControls = document.getElementById("clock-controls");
const clockDial = clockDialog.querySelector(".clock-dial");
const clockHour = document.getElementById("clock-hour");
const clockMinute = document.getElementById("clock-minute");
const clockKey = document.getElementById("clock-key");
const clockHint = document.getElementById("clock-hint");
const clockStatus = document.getElementById("clock-status");
const clockReveal = document.getElementById("clock-reveal");
const clockToNotebook = document.getElementById("clock-to-notebook");
const clockDescription = document.getElementById("clock-description");

const theoryDetails = document.getElementById("theory-details");
const theorySummary = document.getElementById("theory-summary");
const theoryForm = document.getElementById("theory-form");
const theoryEvidence = document.getElementById("theory-evidence");
const theoryFeedback = document.getElementById("theory-feedback");
const theoryResult = document.getElementById("theory-result");

const savedLanguage = readStoredValue(languageStorageKey);
let language = Object.hasOwn(translations, savedLanguage) ? savedLanguage : defaultLanguage;
const renderedMessages = new Map();
const progress = loadProgress();
const found = progress.found;
let activeClue = null;
let opener = null;
let pendingAnnouncement = null;
let hintLevel = 0;
let returnToNotebook = false;

function readStoredValue(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

function loadProgress() {
  const current = readStoredValue(storageKey);
  const saved = Array.isArray(current?.found) ? current : null;
  const legacy = saved ? null : readStoredValue("clockmaker-case-progress-v1");
  const savedClues = saved?.found ?? legacy?.found;
  const foundClues = new Set();

  if (Array.isArray(savedClues)) {
    for (const id of savedClues) {
      if (typeof id === "string" && Object.hasOwn(baseClues, id)) {
        foundClues.add(id);
      }
    }
  }

  const hour = Number.isInteger(saved?.hour) && saved.hour >= 1 && saved.hour <= 12
    ? saved.hour : 12;
  const minute = Number.isInteger(saved?.minute) && saved.minute >= 0
    && saved.minute < 60 && saved.minute % 5 === 0 ? saved.minute : 0;

  return {
    found: foundClues,
    hour,
    minute,
    keySelected: foundClues.has("key") && saved?.keySelected === true,
    clockOpened: foundClues.has("key") && hour === solutionHour
      && minute === solutionMinute && saved?.clockOpened === true,
    theoryConfirmed: foundClues.has("letter") && saved?.theoryConfirmed === true,
  };
}

function saveProgress() {
  try {
    localStorage.setItem(storageKey, JSON.stringify({ ...progress, found: [...found] }));
  } catch {
    // The investigation stays playable when browser storage is unavailable.
  }
}

function translate(key, values) {
  const text = translations[language].strings[key];
  return values ? text.replace(/\{(\w+)\}/g, (_, name) => values[name]) : text;
}

function setMessage(element, key, values) {
  if (key) {
    renderedMessages.set(element, { key, values });
    element.textContent = translate(key, values);
  } else {
    renderedMessages.delete(element);
    element.textContent = "";
  }
}

function renderLanguage() {
  document.documentElement.lang = language;
  document.title = translate("siteTitle");
  document.querySelector('meta[name="description"]').content = translate("siteDescription");
  languageSelect.value = language;

  for (const element of document.querySelectorAll("[data-i18n]")) {
    element.textContent = translate(element.dataset.i18n);
  }
  for (const element of document.querySelectorAll("[data-i18n-aria]")) {
    element.setAttribute("aria-label", translate(element.dataset.i18nAria));
  }
  for (const element of document.querySelectorAll("[data-i18n-alt]")) {
    element.alt = translate(element.dataset.i18nAlt);
  }

  updateProgress();
  renderClock();
  if (activeClue) {
    renderClue(activeClue);
  }
  for (const [element, message] of renderedMessages) {
    element.textContent = translate(message.key, message.values);
  }
}

function updateTheory() {
  theoryDetails.hidden = found.size === 0;
  theoryForm.hidden = progress.theoryConfirmed;
  theoryResult.hidden = !progress.theoryConfirmed;

  if (progress.theoryConfirmed) {
    const complete = progress.clockOpened;
    theorySummary.textContent = translate(complete ? "solved" : "theoryConfirmed");
    theoryResult.textContent = translate(complete ? "theorySolvedResult" : "theoryConfirmedResult");
  } else {
    theorySummary.textContent = translate("theoryCheck");
  }
}

function updateProgress() {
  clueCount.textContent = found.size;
  progressMarks.forEach((mark, index) => {
    mark.classList.toggle("is-found", index < found.size);
  });
  const clues = translations[language].clues;
  for (const hotspot of hotspots) {
    const id = hotspot.dataset.clue;
    const isFound = found.has(id);
    hotspot.classList.toggle("is-found", isFound);
    hotspot.setAttribute("aria-label", isFound
      ? translate("inspectAgain", { title: clues[id].title })
      : clues[id].inspect);
  }
  emptyNotebook.hidden = found.size > 0;
  entries.hidden = found.size === 0;
  renderNotebook(clues);
  inspectClock.classList.toggle("is-opened", progress.clockOpened);
  updateTheory();
}

function renderNotebook(clues) {
  for (const entry of entries.children) {
    const id = entry.dataset.clue;
    const { title, note } = clues[id];
    const keyState = progress.clockOpened ? "keyUsedNote" : "keySelectedNote";
    entry.querySelector(".entry-title").textContent = title;
    entry.querySelector(".entry-note").textContent = id === "key" && (progress.keySelected || progress.clockOpened)
      ? `${note} ${translate(keyState)}`
      : note;
  }
  for (const option of theoryEvidence.options) {
    if (option.value) {
      option.textContent = clues[option.value].title;
    }
  }
}

function addEntry(id, animate = false) {
  const entry = document.createElement("li");
  entry.className = "entry";
  entry.dataset.clue = id;

  const button = document.createElement("button");
  button.className = "entry-button";
  button.type = "button";
  button.setAttribute("aria-haspopup", "dialog");
  button.addEventListener("click", () => openClue(id, button));

  const image = document.createElement("img");
  image.src = `assets/${id}.webp`;
  image.alt = "";

  const copy = document.createElement("span");
  copy.className = "entry-copy";
  const title = document.createElement("span");
  title.className = "entry-title";
  const note = document.createElement("span");
  note.className = "entry-note";
  copy.append(title, note);

  button.append(image, copy);
  entry.append(button);

  if (animate) {
    entries.querySelector(".is-new")?.classList.remove("is-new");
    entry.classList.add("is-new");
    entry.addEventListener("animationend", (event) => {
      if (event.target === entry) {
        entry.classList.remove("is-new");
      }
    });
  }

  entries.append(entry);

  const option = document.createElement("option");
  option.value = id;
  theoryEvidence.append(option);
}

function canTakeKey(id) {
  return id === "key" && !progress.keySelected && !progress.clockOpened;
}

function renderClue(id) {
  const clue = translations[language].clues[id];
  evidenceTitle.textContent = clue.title;
  evidenceDescription.textContent = clue.description;
  if (!found.has(id)) {
    evidenceAction.textContent = translate("recordClue");
  } else {
    evidenceAction.textContent = translate(canTakeKey(id) ? "takeKey" : "backToSearch");
  }
}

function openClue(id, trigger) {
  activeClue = id;
  opener = trigger;
  evidenceSketch.src = `assets/${id}.webp`;
  renderClue(id);
  dialog.showModal();
}

function registerDismissal(modal, closeButton, afterClose) {
  let pointerStartedOnBackdrop = false;

  function isBackdrop(event) {
    if (event.target !== modal) {
      return false;
    }
    const bounds = modal.getBoundingClientRect();
    return event.clientX < bounds.left || event.clientX >= bounds.right
      || event.clientY < bounds.top || event.clientY >= bounds.bottom;
  }

  closeButton.addEventListener("click", () => modal.close());
  modal.addEventListener("pointerdown", (event) => {
    pointerStartedOnBackdrop = isBackdrop(event);
  });
  modal.addEventListener("pointercancel", () => {
    pointerStartedOnBackdrop = false;
  });
  modal.addEventListener("click", (event) => {
    if (pointerStartedOnBackdrop && isBackdrop(event)) {
      modal.close();
    }
    pointerStartedOnBackdrop = false;
  });
  modal.addEventListener("close", () => {
    pointerStartedOnBackdrop = false;
    if (!modal.open) {
      afterClose();
    }
  });
}

function renderClockTime() {
  clockHour.textContent = String(progress.hour);
  clockMinute.textContent = String(progress.minute).padStart(2, "0");
  clockDial.style.setProperty("--hour-angle", `${progress.hour % 12 * 30 + progress.minute / 2}deg`);
  clockDial.style.setProperty("--minute-angle", `${progress.minute * 6}deg`);
}

function renderClockAction() {
  if (!found.has("key")) {
    clockKey.textContent = translate("inspectLock");
  } else {
    clockKey.textContent = translate(progress.keySelected ? "turnKey" : "takeKeyFromNotebook");
  }
}

function renderClock() {
  renderClockTime();
  renderClockAction();
  clockControls.hidden = progress.clockOpened;
  clockReveal.hidden = !progress.clockOpened;
  clockDialog.classList.toggle("is-opened", progress.clockOpened);
  clockDescription.textContent = translate(progress.clockOpened ? "clockOpenDescription" : "clockDescription");
}

function playLatchClick() {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) {
    return;
  }

  try {
    const audio = new AudioContext();
    audio.resume().then(() => {
      const tick = audio.createOscillator();
      const volume = audio.createGain();
      const start = audio.currentTime;
      tick.type = "triangle";
      tick.frequency.setValueAtTime(840, start);
      tick.frequency.exponentialRampToValueAtTime(240, start + 0.055);
      volume.gain.setValueAtTime(0.055, start);
      volume.gain.exponentialRampToValueAtTime(0.001, start + 0.065);
      tick.connect(volume).connect(audio.destination);
      tick.addEventListener("ended", () => audio.close().catch(() => {}), { once: true });
      tick.start(start);
      tick.stop(start + 0.07);
    }).catch(() => audio.close().catch(() => {}));
  } catch {
    // The visible reveal also communicates that the latch opened.
  }
}

for (const hotspot of hotspots) {
  hotspot.addEventListener("click", () => openClue(hotspot.dataset.clue, hotspot));
}

evidenceAction.addEventListener("click", () => {
  if (activeClue && !found.has(activeClue)) {
    found.add(activeClue);
    addEntry(activeClue, true);
    updateProgress();
    saveProgress();
    pendingAnnouncement = found.size === clueTotal
      ? { key: "allClues" }
      : { key: "recordedClue", values: { found: found.size, total: clueTotal } };
  } else if (canTakeKey(activeClue)) {
    progress.keySelected = true;
    updateProgress();
    saveProgress();
    pendingAnnouncement = { key: "selectedKey" };
  }
  dialog.close();
});

registerDismissal(dialog, closeEvidence, () => {
  opener?.focus({ preventScroll: true });
  opener = null;
  activeClue = null;
  if (pendingAnnouncement) {
    setMessage(announcement, pendingAnnouncement.key, pendingAnnouncement.values);
    pendingAnnouncement = null;
  }
});

inspectClock.addEventListener("click", () => {
  renderClock();
  setMessage(clockStatus, progress.keySelected && !progress.clockOpened ? "keyAtHand" : null);
  clockDialog.showModal();
});

for (const control of clockControls.querySelectorAll("[data-clock-unit][data-step]")) {
  control.addEventListener("click", () => {
    const step = Number(control.dataset.step);
    if (control.dataset.clockUnit === "hour") {
      progress.hour = (progress.hour - 1 + step + 12) % 12 + 1;
    } else {
      progress.minute = (progress.minute + step * 5 + 60) % 60;
    }
    setMessage(clockStatus);
    renderClockTime();
    saveProgress();
  });
}

clockKey.addEventListener("click", () => {
  if (!found.has("key")) {
    setMessage(clockStatus, "keyMissing");
    return;
  }
  if (!progress.keySelected) {
    progress.keySelected = true;
    updateProgress();
    saveProgress();
    renderClockAction();
    setMessage(clockStatus, "keyTaken");
    return;
  }
  if (progress.hour !== solutionHour || progress.minute !== solutionMinute) {
    setMessage(clockStatus, "wrongTime");
    return;
  }

  progress.clockOpened = true;
  saveProgress();
  updateProgress();
  setMessage(clockStatus);
  renderClock();
  playLatchClick();
  clockToNotebook.focus();
});

clockHint.addEventListener("click", () => {
  if (!found.has("watch") || !found.has("letter")) {
    setMessage(clockStatus, "hintWhere");
    return;
  }
  setMessage(clockStatus, hintLevel === 0 ? "hintCompare" : "hintCalculate");
  hintLevel += 1;
});

clockToNotebook.addEventListener("click", () => {
  returnToNotebook = true;
  clockDialog.close();
});

registerDismissal(clockDialog, closeClock, () => {
  if (returnToNotebook) {
    returnToNotebook = false;
    theoryDetails.open = true;
    if (progress.theoryConfirmed) {
      theoryResult.focus();
    } else {
      theorySummary.focus();
    }
  } else {
    inspectClock.focus({ preventScroll: true });
  }

  if (progress.clockOpened && progress.theoryConfirmed) {
    setMessage(announcement, "completionAnnouncement");
  } else if (progress.clockOpened) {
    setMessage(announcement, "revealAnnouncement");
  }
});

theoryForm.addEventListener("input", () => {
  setMessage(theoryFeedback);
});

theoryForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const theory = new FormData(theoryForm).get("theory");
  const evidence = theoryEvidence.value;
  if (!theory || !found.has(evidence)) {
    setMessage(theoryFeedback, "theoryIncomplete");
    return;
  }
  if (evidence !== "letter") {
    setMessage(theoryFeedback, "theoryWeakEvidence");
    return;
  }
  if (theory !== "hidden") {
    setMessage(theoryFeedback, "theoryIncorrect");
    return;
  }

  progress.theoryConfirmed = true;
  updateTheory();
  saveProgress();
  theoryResult.focus();
  if (progress.clockOpened) {
    setMessage(announcement, "completionAnnouncement");
  }
});

languageSelect.addEventListener("change", () => {
  if (!Object.hasOwn(translations, languageSelect.value)) {
    return;
  }
  language = languageSelect.value;
  try {
    localStorage.setItem(languageStorageKey, JSON.stringify(language));
  } catch {
    // Language switching still works for this visit.
  }
  renderLanguage();
});

for (const id of found) {
  addEntry(id);
}
renderLanguage();
