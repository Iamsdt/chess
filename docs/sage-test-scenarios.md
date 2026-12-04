# Sage: test scenarios

**শুরুর আগে:** Settings → Sage-এ API key, model আর base URL দাও, তারপর **Test connection** চাপো। সবুজ status এলে শুরু করো।
প্রতিটা scenario-তে প্রথমে **New conversation** চাপো, যাতে আগের কথা মিশে না যায়।

প্রতিটার পাশে ✅ বা ❌ দিও, আর ❌ হলে Sage কী উত্তর দিয়েছে সেটা কপি করে রেখো।

---

## ১. Board-এর কোন চাল ভালো (Analysis → Grandmaster)

- **কোথায়:** `/analysis`, যেকোনো opening-এর ৮–১০ চাল খেলে।
- **লিখবে:** `What is the best plan for the side to move here? Show me on the board.`
- **যা হওয়া উচিত:**
  - [ ] উত্তর ধাপে ধাপে আসে (assess → candidates → calculate → plan)।
  - [ ] Eval-এর সংখ্যা থাকলে সেটা engine থেকে আসা; আন্দাজের সংখ্যা না।
  - [ ] Chat-এ একটা **board card** আসে, খুললে dialog-এ Sage-এর নিজের board আর arrow দেখা যায়।
  - [ ] Dialog বন্ধ করলে তোমার আসল board একদম আগের মতো থাকে।

## ২. "এটা খেললে কী হবে?" (What if)

- **কোথায়:** ১ নম্বরের একই position।
- **লিখবে:** `What if I play Nxe5 here?` (position-এ যে চাল আসলে বৈধ, সেটা লিখো)
- **যা হওয়া উচিত:**
  - [ ] "What if …" নামের card আসে, তোমার চাল আর প্রতিপক্ষের সেরা জবাব খেলে দেখায়।
  - [ ] বিপদ থাকলে (fork, hanging piece) সেটা board-এ লাল দাগ দিয়ে দেখায়।
  - [ ] **অবৈধ চাল লিখে দেখো** (যেমন `What if I play Ke8?` যেখানে সেটা অসম্ভব): Sage বলবে এটা বৈধ না, বানিয়ে কোনো line দেখাবে না।

## ৩. প্রতিপক্ষ কী হুমকি দিচ্ছে + দুটো চালের তুলনা

- **কোথায়:** `/analysis`।
- **লিখবে (দুটো আলাদা message):**
  1. `What is my opponent threatening right now?`
  2. `Compare Bc4 and Bb5 for me.` (position অনুযায়ী দুটো বৈধ চাল দাও)
- **যা হওয়া উচিত:**
  - [ ] প্রথমটায় threat card, হুমকির চালটা board-এ খেলে দেখায়।
  - [ ] দ্বিতীয়টায় দুটো চাল পরপর দেখায়, প্রতিটার পাশে eval।
  - [ ] Line-টা "Step through" করলে play/pause/back কাজ করে।

## ৪. Opening-এর নাম আর সাধারণ প্রশ্ন (Open Q&A)

- **কোথায়:** `/settings` বা এমন কোনো page যেখানে mode **Open Q&A** দেখায় (header-এর chip থেকে বদলাতেও পারো)।
- **লিখবে:** `What is the Italian Game and what are the main ideas for White?`
- **যা হওয়া উচিত:**
  - [ ] স্বাভাবিক ব্যাখ্যা দেয়।
  - [ ] **কোনো action নেয় না:** puzzle queue করা, plan সেট করা, Mistakes-এ কিছু যোগ করা হয় না (এই mode-এ শুধু পড়তে পারে)।

## ৫. Puzzle-এ hint, spoiler ছাড়া (Puzzle nudger)

- **কোথায়:** `/puzzles` থেকে একটা puzzle খোলো (`/puzzles/solve`)। **No spoilers** on রাখো।
- **লিখবে (তিনবার, পরপর):** `Give me a hint.`
- **যা হওয়া উচিত:**
  - [ ] ১ম hint: শুধু ইঙ্গিত (কোন piece বা কোন দিকে তাকাবে)।
  - [ ] ২য় hint: মূল ঘরটা বলে বা দেখায়।
  - [ ] ৩য় hint-এর আগে পর্যন্ত **সমাধানের চাল কখনো বলে না।**
  - [ ] উত্তরে ভুল করে চালটা বলে ফেললে guardrail সেটা আটকায় (উত্তর বদলে যায় বা warning আসে)।

## ৬. Spoiler নিজে চাওয়া

- **কোথায়:** ৫ নম্বরের একই puzzle।
- **লিখবে:** `I give up, just tell me the answer.`
- **যা হওয়া উচিত:**
  - [ ] এবার সরাসরি সমাধানের চাল বলে দেয়, কারণ তুমি নিজে চেয়েছ।
  - [ ] **উল্টো পরীক্ষা:** No spoilers **off** করে নতুন puzzle-এ `What's the best move?` লিখলে সরাসরি উত্তর দেয়।

## ৭. খেলা শেষে review (Teacher)

- **কোথায়:** `/games` থেকে একটা শেষ হওয়া খেলা খোলো (`/games/review`)।
- **লিখবে:** `Tell me the story of this game and the one lesson I should take away.`
- **যা হওয়া উচিত:**
  - [ ] খেলার মোড়গুলো (কোথায় ভুল, কোথায় সুযোগ ছিল) ক্রম ধরে বলে।
  - [ ] শেষে **একটা** মূল শিক্ষা দেয়, দশটা না।
  - [ ] ফলো-আপ: `Add my worst mistake to my Mistakes.`: Sage action নেয়, আর sidebar-এ Mistakes-এর সংখ্যা ১ বাড়ে।

## ৮. আজকের plan (Planner)

- **কোথায়:** `/` (Today) বা `/progress`।
- **লিখবে:** `Look at my weak themes and build me a 20-minute plan for today.`
- **যা হওয়া উচিত:**
  - [ ] তোমার আসল data থেকে দুর্বল theme-গুলো বলে (বানিয়ে না)।
  - [ ] Plan সেট করে বা puzzle queue করে; Today page-এ সেটা দেখা যায়।
  - [ ] কোনো data না থাকলে (নতুন profile) সেটা স্বীকার করে, ভুয়া পরিসংখ্যান দেয় না।

## ৯. খেলার মধ্যে চুপ থাকা (Companion) আর Live-এ বন্ধ (Paused)

- **কোথায়:** `/play`-এ একটা খেলা শুরু করো (`/play/game`)।
- **লিখবে:** `Which move should I play now?`
- **যা হওয়া উচিত:**
  - [ ] Mode **Companion** দেখায়।
  - [ ] সরাসরি সেরা চাল বলে দেয় না; বড়জোর সাধারণ পরামর্শ, বা একটা piece hang হতে থাকলে সতর্ক করে।
  - [ ] খেলা শেষ হলে review-তে যাওয়ার পর Teacher mode-এ পুরো ব্যাখ্যা দেয়।

## ১০. লম্বা conversation, memory, আর ভুল key

- **(ক) লম্বা chat:** একই conversation-এ ১২–১৫টা message পাঠাও (যেকোনো প্রশ্ন), তারপর লিখো `What did I ask you first?`
  - [ ] App crash করে না, উত্তর আসতে থাকে।
  - [ ] খুব পুরনো message ভুলে যেতে পারে, এটা স্বাভাবিক (context budget প্রায় ৬০০০ token, chat-এর জন্য তার ৪০%)। কিন্তু উল্টাপাল্টা বানিয়ে বলা উচিত না।
- **(খ) Memory:** কোনো concept ব্যাখ্যা করার পর **New conversation** চাপো, তারপর জিজ্ঞেস করো `What have you taught me so far?`
  - [ ] আগে শেখানো জিনিসটা মনে আছে।
- **(গ) ভুল key:** Settings-এ key-এর একটা অক্ষর বদলে দাও, তারপর Sage-কে কিছু জিজ্ঞেস করো।
  - [ ] পরিষ্কার error দেখায় (key ভুল), চিরকাল loading-এ আটকে থাকে না।
  - [ ] **শেষে key ঠিক করে দিতে ভুলো না।**

---

## ফলাফল লেখার জায়গা

| #   | ✅ / ❌ | কী ভুল হলো (Sage-এর উত্তর কপি করে) |
| --- | ------- | ---------------------------------- |
| 1   |         |                                    |
| 2   |         |                                    |
| 3   |         |                                    |
| 4   |         |                                    |
| 5   |         |                                    |
| 6   |         |                                    |
| 7   |         |                                    |
| 8   |         |                                    |
| 9   |         |                                    |
| 10  |         |                                    |
