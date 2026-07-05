/* Kids on Bikes character sheets — plain JS, no build step.
   Data lives in localStorage; the player rolls real dice, the app does the bookkeeping. */
"use strict";

const STORAGE_KEY = "kob.characters.v1";

const STATS = [
  { key: "brains", label: "Brains" },
  { key: "brawn",  label: "Brawn"  },
  { key: "fight",  label: "Fight"  },
  { key: "flight", label: "Flight" },
  { key: "charm",  label: "Charm"  },
  { key: "grit",   label: "Grit"   },
];
const DICE = [4, 6, 8, 10, 12, 20];

// Suggestions only — you can always type your own.
const STRENGTH_SUGGESTIONS = [
  "Cool Under Pressure", "Easygoing", "Gross", "Heroic", "Intuitive",
  "Loyal", "Lucky", "Prepared", "Protective", "Quick Healing",
  "Rebellious", "Skilled at…", "Tough", "Treasure Hunter", "Unassuming", "Wealthy",
];
const FLAW_SUGGESTIONS = [
  "Cocky", "Cowardly", "Curious to a Fault", "Gullible", "Hot-headed",
  "Know-it-all", "Reckless", "Secretive", "Stubborn", "Superstitious",
];

/* ---------- state ---------- */

let state = loadState();
let currentView = "sheet";
let editingId = null;   // null = creating
let editDraft = null;   // working copy while on the edit screen
let roll = null;        // active roll-helper state

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (s && Array.isArray(s.characters)) return s;
    }
  } catch (e) { /* corrupted storage — start fresh */ }
  return { characters: [], activeId: null };
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function uid() {
  return (crypto.randomUUID && crypto.randomUUID()) ||
    ("id-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8));
}

// Fair 1..sides roll. Uses crypto with rejection sampling to avoid modulo bias.
function rollDie(sides) {
  if (crypto && crypto.getRandomValues) {
    const max = Math.floor(0x100000000 / sides) * sides; // largest unbiased cutoff
    const buf = new Uint32Array(1);
    let x;
    do { crypto.getRandomValues(buf); x = buf[0]; } while (x >= max);
    return (x % sides) + 1;
  }
  return Math.floor(Math.random() * sides) + 1;
}

function activeChar() {
  return state.characters.find(c => c.id === state.activeId) || null;
}

function blankCharacter() {
  return {
    id: uid(),
    name: "", game: "", pronouns: "", age: "", trope: "",
    stats: { brains: null, brawn: null, fight: null, flight: null, charm: null, grit: null },
    strengths: [], flaws: [],
    motivation: "", fear: "", description: "", notes: "",
    tokens: 0,
    createdAt: Date.now(), updatedAt: Date.now(),
  };
}

/* ---------- tiny DOM helpers ---------- */

const $ = sel => document.querySelector(sel);

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") node.className = v;
    else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
    else if (v !== null && v !== undefined) node.setAttribute(k, v);
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined) continue;
    node.append(child.nodeType ? child : document.createTextNode(child));
  }
  return node;
}

let toastTimer = null;
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2200);
}

/* ---------- navigation ---------- */

function show(view) {
  currentView = view;
  for (const v of ["sheet", "list", "edit"]) $("#view-" + v).hidden = v !== view;
  $("#navSheet").classList.toggle("on", view === "sheet");
  $("#navList").classList.toggle("on", view === "list");
  if (view === "sheet") renderSheet();
  if (view === "list") renderList();
  window.scrollTo(0, 0);
}

function renderSwitcher() {
  const sel = $("#charSwitcher");
  sel.innerHTML = "";
  if (state.characters.length === 0) {
    sel.append(el("option", { value: "" }, "Kids on Bikes"));
    sel.disabled = true;
    return;
  }
  sel.disabled = false;
  const byGame = groupByGame();
  for (const [game, chars] of byGame) {
    const parent = game ? el("optgroup", { label: game }) : sel;
    for (const c of chars) parent.append(el("option", { value: c.id }, c.name || "Unnamed"));
    if (game) sel.append(parent);
  }
  sel.value = state.activeId || "";
}

function groupByGame() {
  const map = new Map();
  for (const c of state.characters) {
    const g = (c.game || "").trim();
    if (!map.has(g)) map.set(g, []);
    map.get(g).push(c);
  }
  return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
}

function setActive(id) {
  state.activeId = id;
  saveState();
  renderSwitcher();
  show("sheet");
}

/* ---------- sheet view ---------- */

function renderSheet() {
  const c = activeChar();
  $("#sheetEmpty").hidden = !!c;
  $("#sheetBody").hidden = !c;
  if (!c) return;

  $("#shName").textContent = c.name || "Unnamed";
  const subBits = [];
  if (c.trope) subBits.push(c.trope);
  if (c.age) subBits.push("age " + c.age);
  if (c.pronouns) subBits.push(c.pronouns);
  if (c.game) subBits.push("· " + c.game);
  $("#shSub").textContent = subBits.join("  ·  ").replace("·  ·", "·");

  $("#tokCount").textContent = c.tokens;
  $("#tokMinus").disabled = c.tokens <= 0;

  const grid = $("#statGrid");
  grid.innerHTML = "";
  for (const s of STATS) {
    const die = c.stats[s.key];
    grid.append(el("button", { class: "stat-tile", onclick: () => openRoll(s.key) },
      el("div", { class: "die" }, die ? "d" + die : "—"),
      el("div", { class: "name" }, s.label),
    ));
  }

  const info = $("#shInfo");
  info.innerHTML = "";
  if (c.strengths.length) {
    info.append(el("div", { class: "info-block" },
      el("h4", {}, "Strengths"),
      el("div", { class: "chips" }, c.strengths.map(s => el("span", { class: "chip" }, s))),
    ));
  }
  if (c.flaws.length) {
    info.append(el("div", { class: "info-block" },
      el("h4", {}, "Flaws"),
      el("div", { class: "chips" }, c.flaws.map(s => el("span", { class: "chip" }, s))),
    ));
  }
  for (const [label, key] of [["Motivation", "motivation"], ["Fear", "fear"], ["Description", "description"]]) {
    if (c[key]) info.append(el("div", { class: "info-block" }, el("h4", {}, label), el("p", {}, c[key])));
  }

  const notes = $("#shNotes");
  if (notes.value !== c.notes) notes.value = c.notes || "";
}

function bumpTokens(delta) {
  const c = activeChar();
  if (!c) return;
  c.tokens = Math.max(0, c.tokens + delta);
  c.updatedAt = Date.now();
  saveState();
  $("#tokCount").textContent = c.tokens;
  $("#tokMinus").disabled = c.tokens <= 0;
}

/* ---------- character list view ---------- */

function renderList() {
  const wrap = $("#charList");
  wrap.innerHTML = "";
  if (state.characters.length === 0) {
    wrap.append(el("p", { class: "muted" }, "No characters yet. Tap “＋ New” to make one."));
    return;
  }
  for (const [game, chars] of groupByGame()) {
    if (game) wrap.append(el("div", { class: "game-label" }, game));
    for (const c of chars) {
      wrap.append(el("div", {
        class: "char-card" + (c.id === state.activeId ? " active" : ""),
        onclick: () => setActive(c.id),
      },
        el("div", { class: "cc-main" },
          el("div", { class: "cc-name" }, c.name || "Unnamed"),
          el("div", { class: "cc-sub" }, [c.trope, c.age && "age " + c.age].filter(Boolean).join(" · ") || "—"),
        ),
        el("div", { class: "cc-tok" }, String(c.tokens), el("small", {}, "tokens")),
        el("button", { class: "btn ghost", onclick: e => { e.stopPropagation(); openEdit(c.id); } }, "Edit"),
      ));
    }
  }
}

/* ---------- edit / create view ---------- */

function openEdit(id) {
  editingId = id;
  const src = id ? state.characters.find(c => c.id === id) : null;
  editDraft = src ? JSON.parse(JSON.stringify(src)) : blankCharacter();
  $("#editTitle").textContent = src ? "Edit character" : "New character";
  $("#editDeleteBtn").hidden = !src;

  $("#fName").value = editDraft.name;
  $("#fGame").value = editDraft.game;
  $("#fAge").value = editDraft.age;
  $("#fTrope").value = editDraft.trope;
  $("#fPronouns").value = editDraft.pronouns;
  $("#fMotivation").value = editDraft.motivation;
  $("#fFear").value = editDraft.fear;
  $("#fDescription").value = editDraft.description;
  $("#fStrengthCustom").value = "";
  $("#fFlawCustom").value = "";

  renderDicePicker();
  renderTraitChips("strengths", STRENGTH_SUGGESTIONS, $("#strengthChips"));
  renderTraitChips("flaws", FLAW_SUGGESTIONS, $("#flawChips"));
  show("edit");
}

function renderDicePicker() {
  const wrap = $("#dicePicker");
  wrap.innerHTML = "";
  for (const s of STATS) {
    const row = el("div", { class: "dice-row" }, el("div", { class: "ds-name" }, s.label));
    const opts = el("div", { class: "dice-opts" });
    for (const d of DICE) {
      opts.append(el("button", {
        class: "die-opt" + (editDraft.stats[s.key] === d ? " sel" : ""),
        onclick: () => pickDie(s.key, d),
      }, "d" + d));
    }
    row.append(opts);
    wrap.append(row);
  }
  renderDiceRemaining();
}

function pickDie(statKey, die) {
  const strict = $("#fStrict").checked;
  if (strict) {
    // If another stat already has this die, give it the die we're replacing (swap).
    const other = STATS.find(s => s.key !== statKey && editDraft.stats[s.key] === die);
    if (other) editDraft.stats[other.key] = editDraft.stats[statKey];
  }
  editDraft.stats[statKey] = die;
  renderDicePicker();
}

function renderDiceRemaining() {
  const used = Object.values(editDraft.stats).filter(Boolean);
  const remaining = DICE.filter(d => !used.includes(d));
  $("#diceRemaining").textContent = remaining.length
    ? "Still to assign: " + remaining.map(d => "d" + d).join(", ")
    : "All six dice assigned ✓";
}

function renderTraitChips(field, suggestions, container) {
  container.innerHTML = "";
  const shown = [...new Set([...suggestions, ...editDraft[field]])];
  for (const name of shown) {
    const on = editDraft[field].includes(name);
    container.append(el("button", {
      class: "chip toggle" + (on ? " on" : ""),
      onclick: () => {
        if (on) editDraft[field] = editDraft[field].filter(x => x !== name);
        else editDraft[field].push(name);
        renderTraitChips(field, suggestions, container);
      },
    }, name));
  }
}

function addCustomTrait(field, inputSel, suggestions, container) {
  const input = $(inputSel);
  const val = input.value.trim();
  if (!val) return;
  if (!editDraft[field].includes(val)) editDraft[field].push(val);
  input.value = "";
  renderTraitChips(field, suggestions, container);
}

function saveEdit() {
  editDraft.name = $("#fName").value.trim();
  editDraft.game = $("#fGame").value.trim();
  editDraft.age = $("#fAge").value.trim();
  editDraft.trope = $("#fTrope").value.trim();
  editDraft.pronouns = $("#fPronouns").value.trim();
  editDraft.motivation = $("#fMotivation").value.trim();
  editDraft.fear = $("#fFear").value.trim();
  editDraft.description = $("#fDescription").value.trim();

  if (!editDraft.name) { toast("Give your character a name"); $("#fName").focus(); return; }
  if (Object.values(editDraft.stats).some(v => !v)) { toast("Assign a die to every stat"); return; }

  editDraft.updatedAt = Date.now();
  if (editingId) {
    const i = state.characters.findIndex(c => c.id === editingId);
    state.characters[i] = editDraft;
  } else {
    state.characters.push(editDraft);
  }
  state.activeId = editDraft.id;
  saveState();
  renderSwitcher();
  toast("Saved " + editDraft.name);
  show("sheet");
}

function deleteEditing() {
  const c = state.characters.find(x => x.id === editingId);
  if (!c) return;
  if (!confirm(`Delete ${c.name || "this character"}? This can't be undone.`)) return;
  state.characters = state.characters.filter(x => x.id !== editingId);
  if (state.activeId === editingId) state.activeId = state.characters[0]?.id || null;
  saveState();
  renderSwitcher();
  show("list");
}

/* ---------- roll helper ----------
   The player rolls their real die and taps the number they got.
   Rolling the die's max means it explodes: roll again and add. The app
   tracks the chain, then lets them spend adversity tokens (+1 each). */

function openRoll(statKey) {
  const c = activeChar();
  if (!c || !c.stats[statKey]) return;
  roll = { statKey, die: c.stats[statKey], rolls: [], spend: 0 };
  $("#rollModal").hidden = false;
  renderRoll();
}

function closeRoll() {
  roll = null;
  $("#rollModal").hidden = true;
}

function renderRoll() {
  if (!roll) return;
  const c = activeChar();
  const stat = STATS.find(s => s.key === roll.statKey);
  $("#rollTitle").textContent = `${stat.label} check`;
  const body = $("#rollBody");
  body.innerHTML = "";

  const sum = roll.rolls.reduce((a, b) => a + b, 0);
  const last = roll.rolls[roll.rolls.length - 1];
  const exploded = roll.rolls.length > 0 && last === roll.die;

  if (roll.rolls.length > 0) {
    body.append(el("div", { class: "roll-log" },
      el("div", { class: "pills" },
        roll.rolls.map(r => el("span", { class: "roll-pill" + (r === roll.die ? " boom" : "") },
          (r === roll.die ? "💥 " : "") + r)),
        el("span", { class: "muted" }, " = " + sum),
      ),
      el("button", { class: "undo-link", onclick: () => { roll.rolls.pop(); renderRoll(); } }, "undo last roll"),
    ));
  }

  if (roll.rolls.length === 0 || exploded) {
    if (exploded) {
      body.append(el("div", { class: "explode-banner" },
        `💥 You rolled a ${roll.die} — the die explodes! Roll your d${roll.die} again and add it.`));
    } else {
      body.append(el("p", { class: "roll-die-hint" },
        "Grab your ", el("b", {}, "d" + roll.die), " and roll it. Tap the number you got:"));
    }
    const pad = el("div", { class: "numpad" });
    for (let n = 1; n <= roll.die; n++) {
      pad.append(el("button", {
        class: n === roll.die ? "maxval" : null,
        onclick: () => { roll.rolls.push(n); renderRoll(); },
      }, String(n)));
    }
    body.append(pad);
    body.append(el("button", {
      class: "btn roll-for-me",
      onclick: () => { roll.rolls.push(rollDie(roll.die)); renderRoll(); },
    }, `🎲 No dice? Roll the d${roll.die} for me`));
    return;
  }

  // Chain finished — offer adversity tokens and outcome.
  const available = c.tokens;
  roll.spend = Math.min(roll.spend, available);
  body.append(el("div", { class: "spend-row" },
    el("div", {},
      el("div", { class: "sp-label" }, `Spend adversity tokens (+1 each) — you have ${available}`)),
    el("div", { class: "spend-btns" },
      el("button", { disabled: roll.spend <= 0 ? "" : null, onclick: () => { roll.spend--; renderRoll(); } }, "−"),
      el("span", { class: "sp-val" }, String(roll.spend)),
      el("button", { disabled: roll.spend >= available ? "" : null, onclick: () => { roll.spend++; renderRoll(); } }, "＋"),
    ),
  ));

  const total = sum + roll.spend;
  body.append(el("div", { class: "roll-total" },
    el("div", { class: "rt-num" }, String(total)),
    el("div", { class: "rt-label" }, "your total"),
    roll.spend > 0 ? el("div", { class: "rt-breakdown" }, `${sum} rolled + ${roll.spend} from tokens`) : null,
  ));

  body.append(el("div", { class: "outcome-row" },
    el("button", { class: "btn success", onclick: () => finishRoll(true) }, "Succeeded ✓"),
    el("button", { class: "btn fail", onclick: () => finishRoll(false) }, "Failed — take a token"),
  ));
  body.append(el("div", { class: "outcome-hint" },
    "Failing a check earns you an adversity token. Spent tokens are gone either way."));
}

function finishRoll(success) {
  const c = activeChar();
  if (c) {
    c.tokens = Math.max(0, c.tokens - roll.spend);
    if (!success) c.tokens += 1;
    c.updatedAt = Date.now();
    saveState();
  }
  toast(success ? "Nice one! ✓" : "Tough break — +1 adversity token");
  closeRoll();
  renderSheet();
}

/* ---------- backup / restore ---------- */

function exportJSON() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const a = el("a", {
    href: URL.createObjectURL(blob),
    download: "kids-on-bikes-characters.json",
  });
  document.body.append(a);
  a.click();
  a.remove();
}

function importJSON(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      const incoming = Array.isArray(data) ? data : data.characters;
      if (!Array.isArray(incoming)) throw new Error("bad format");
      let added = 0, updated = 0;
      for (const raw of incoming) {
        if (!raw || typeof raw !== "object" || !raw.name) continue;
        const c = Object.assign(blankCharacter(), raw);
        const i = state.characters.findIndex(x => x.id === c.id);
        if (i >= 0) { state.characters[i] = c; updated++; }
        else { state.characters.push(c); added++; }
      }
      if (!state.activeId && state.characters.length) state.activeId = state.characters[0].id;
      saveState();
      renderSwitcher();
      renderList();
      toast(`Imported: ${added} new, ${updated} updated`);
    } catch (e) {
      toast("Couldn't read that file");
    }
  };
  reader.readAsText(file);
}

/* ---------- wire up ---------- */

$("#charSwitcher").addEventListener("change", e => setActive(e.target.value));
$("#navSheet").addEventListener("click", () => show("sheet"));
$("#navList").addEventListener("click", () => show("list"));
$("#emptyCreateBtn").addEventListener("click", () => openEdit(null));
$("#shEditBtn").addEventListener("click", () => activeChar() && openEdit(activeChar().id));
$("#tokPlus").addEventListener("click", () => bumpTokens(1));
$("#tokMinus").addEventListener("click", () => bumpTokens(-1));

let notesTimer = null;
$("#shNotes").addEventListener("input", e => {
  const c = activeChar();
  if (!c) return;
  c.notes = e.target.value;
  clearTimeout(notesTimer);
  notesTimer = setTimeout(saveState, 400);
});

$("#newCharBtn").addEventListener("click", () => openEdit(null));
$("#editCancelBtn").addEventListener("click", () => show(activeChar() ? "sheet" : "list"));
$("#editSaveBtn").addEventListener("click", saveEdit);
$("#editDeleteBtn").addEventListener("click", deleteEditing);
$("#fStrict").addEventListener("change", renderDicePicker);
$("#addStrengthBtn").addEventListener("click", () =>
  addCustomTrait("strengths", "#fStrengthCustom", STRENGTH_SUGGESTIONS, $("#strengthChips")));
$("#addFlawBtn").addEventListener("click", () =>
  addCustomTrait("flaws", "#fFlawCustom", FLAW_SUGGESTIONS, $("#flawChips")));

$("#rollCloseBtn").addEventListener("click", closeRoll);
$("#rollModal").addEventListener("click", e => { if (e.target === $("#rollModal")) closeRoll(); });

$("#exportBtn").addEventListener("click", exportJSON);
$("#importBtn").addEventListener("click", () => $("#importFile").click());
$("#importFile").addEventListener("change", e => {
  if (e.target.files[0]) importJSON(e.target.files[0]);
  e.target.value = "";
});

renderSwitcher();
show(state.characters.length ? "sheet" : "sheet");

/* ---------- PWA ---------- */

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  });
}
