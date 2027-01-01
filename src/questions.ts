// Built-in question generator: age-appropriate, level-aware, and avoids repeating recent questions.
export type Question = { question: string; choices: string[]; correct_answer: string; visual?: string; noIcons?: boolean; icons?: Record<string, string> };

const LEVELS = ["Beginner", "Developing", "Independent"];
const rnd = (a: number, b: number) => a + Math.floor(Math.random() * (b - a + 1));
const pick = <T,>(a: T[]) => a[rnd(0, a.length - 1)];
const shuffle = <T,>(a: T[]) => [...a].sort(() => Math.random() - 0.5);
export const qkey = (q: Question) => q.question + (q.visual || "");

// [emoji, singular, plural, use]
const OBJ: [string, string, string, string][] = [
  ["🍎", "Apple", "apples", "eat as a fruit"], ["🍌", "Banana", "bananas", "eat as a fruit"], ["🐶", "Dog", "dogs", ""],
  ["🐱", "Cat", "cats", ""], ["⚽", "Ball", "balls", "play a game"], ["🚗", "Car", "cars", "travel on a road"],
  ["🌳", "Tree", "trees", ""], ["🌸", "Flower", "flowers", ""], ["⭐", "Star", "stars", ""], ["🐟", "Fish", "fish", ""],
  ["🐦", "Bird", "birds", ""], ["📖", "Book", "books", "read"], ["✏️", "Pencil", "pencils", "write"],
  ["🪑", "Chair", "chairs", "sit"], ["🥤", "Cup", "cups", "drink water"], ["🔑", "Key", "keys", "open a lock"],
  ["⏰", "Clock", "clocks", "see the time"], ["👟", "Shoe", "shoes", "protect our feet"], ["🪥", "Toothbrush", "toothbrushes", "clean our teeth"],
  ["🚌", "Bus", "buses", "travel with many people"], ["🐘", "Elephant", "elephants", ""], ["🏠", "House", "houses", "live in"],
  ["☂️", "Umbrella", "umbrellas", "stay dry in the rain"], ["🧼", "Soap", "soaps", "wash our hands"],
];
export const OBJECT_ICONS: Record<string, string> = Object.fromEntries(OBJ.map(o => [o[1].toLowerCase(), o[0]]));


// Picture dictionary: any answer word found here gets a picture beside it (AI questions may also send their own).
const EXTRA = `circle ⭕|square ⬛|triangle 🔺|rectangle ▬|star ⭐|heart ❤️|diamond 🔶|red 🔴|blue 🔵|green 🟢|yellow 🟡|orange 🟠|purple 🟣|black ⚫|white ⚪|brown 🟤|
dog 🐕|cat 🐈|cow 🐄|horse 🐴|goat 🐐|sheep 🐑|hen 🐔|chicken 🐔|duck 🦆|bird 🐦|parrot 🦜|peacock 🦚|lion 🦁|tiger 🐯|monkey 🐒|rabbit 🐇|snake 🐍|frog 🐸|butterfly 🦋|bee 🐝|ant 🐜|camel 🐫|bear 🐻|deer 🦌|pig 🐖|fish 🐟|
mango 🥭|orange 🍊|grapes 🍇|watermelon 🍉|strawberry 🍓|pineapple 🍍|lemon 🍋|coconut 🥥|carrot 🥕|potato 🥔|tomato 🍅|onion 🧅|corn 🌽|brinjal 🍆|bread 🍞|rice 🍚|milk 🥛|egg 🥚|water 💧|juice 🧃|cake 🎂|
eye 👁️|ear 👂|nose 👃|mouth 👄|hand ✋|foot 🦶|leg 🦵|hair 💇|teeth 🦷|tongue 👅|bag 🎒|pen 🖊️|ruler 📏|scissors ✂️|eraser 🧽|bed 🛏️|table 🍽️|plate 🍽️|spoon 🥄|fork 🍴|knife 🔪|glass 🥛|bottle 🍼|fan 🌀|door 🚪|window 🪟|lamp 💡|bulb 💡|
shirt 👕|pants 👖|dress 👗|hat 🧢|cap 🧢|socks 🧦|sock 🧦|towel 🧺|comb 🪮|bucket 🪣|broom 🧹|bin 🗑️|dustbin 🗑️|bath 🛁|shower 🚿|tap 🚰|toothpaste 🪥|soap 🧼|phone 📱|
train 🚆|bike 🚲|bicycle 🚲|plane 🛩️|boat ⛵|truck 🚚|auto 🛺|rickshaw 🛺|sun ☀️|moon 🌙|cloud ☁️|rain 🌧️|mountain ⛰️|fire 🔥|flower 🌸|tree 🌳|drum 🥁|guitar 🎸|piano 🎹|bat 🏏|cricket 🏏|kite 🪁|doll 🪆|hammer 🔨|
happy 😊|sad 😢|angry 😠|scared 😨|tired 😴|sleep 😴|eat 🍽️|run 🏃|walk 🚶|hello 👋|bye 👋|goodbye 👋|"thank you" 🙏|sorry 😔|please 🙏|"good morning" 🌅|"good night" 🌙|coin 🪙|note 💵|money 💰|
red light 🔴|green light 🟢|stop 🛑|"zebra crossing" 🦓|doctor 🧑‍⚕️|teacher 🧑‍🏫|police 👮|"a friend" 🧑‍🤝‍🧑|friend 🧑‍🤝‍🧑`;
for (const part of EXTRA.replace(/\n/g, "").split("|")) {
  const m = part.trim().match(/^"?([^"]+?)"?\s+(\S+)$/);
  if (m) OBJECT_ICONS[m[1].toLowerCase()] = m[2];
}
export function iconFor(word: string): string {
  const w = word.trim().toLowerCase().replace(/^(a|an|the)\s+/, "");
  return OBJECT_ICONS[w] || OBJECT_ICONS[w.replace(/es$/, "")] || OBJECT_ICONS[w.replace(/s$/, "")] || "";
}

const nums = (ans: number, lo: number, hi: number) => {
  const s = new Set<number>([ans]); let t = 0;
  while (s.size < 3 && t++ < 60) { const v = ans + rnd(-3, 3); if (v >= lo && v <= hi + 3) s.add(v); }
  while (s.size < 3) s.add(ans + s.size);
  return [...s].map(String);
};

function mathQ(band: number, li: number): Question {
  const cap = [[5, 8, 10], [10, 15, 20], [20, 50, 100]][band][li];
  const types = band === 0 ? ["count", "count", "next", "compare", ...(li ? ["add"] : [])]
    : band === 1 ? ["count", "add", "sub", "next", "compare", "money"]
    : ["add", "sub", "money", "compare", "next", ...(li ? ["mult"] : [])];
  const t = pick(types);
  if (t === "count") {
    const n = rnd(1, Math.min(cap, 10)); const o = pick(OBJ);
    return { question: `How many ${o[2]} can you see?`, visual: o[0].repeat(n), choices: nums(n, 1, 10), correct_answer: String(n) };
  }
  if (t === "next") {
    const n = rnd(1, cap - 1);
    return Math.random() < 0.5
      ? { question: `Which number comes after ${n}?`, choices: nums(n + 1, 0, cap), correct_answer: String(n + 1) }
      : { question: `Which number comes before ${n + 1}?`, choices: nums(n, 0, cap), correct_answer: String(n) };
  }
  if (t === "compare") {
    const s = new Set<number>(); while (s.size < 3) s.add(rnd(1, cap));
    const a = [...s]; const big = Math.random() < 0.5;
    return { question: `Which number is ${big ? "bigger" : "smaller"}?`, choices: a.map(String), correct_answer: String(big ? Math.max(...a) : Math.min(...a)) };
  }
  if (t === "add") { const a = rnd(1, Math.max(1, cap - 1)), b = rnd(1, Math.max(1, cap - a)); return { question: `What is ${a} + ${b}?`, choices: nums(a + b, 0, cap), correct_answer: String(a + b) }; }
  if (t === "sub") { const a = rnd(2, cap), b = rnd(1, a - 1); return { question: `What is ${a} − ${b}?`, choices: nums(a - b, 0, cap), correct_answer: String(a - b) }; }
  if (t === "mult") { const a = pick([2, 5, 10]), b = rnd(2, 5); return { question: `What is ${a} × ${b}?`, choices: nums(a * b, 0, 50), correct_answer: String(a * b) }; }
  const total = rnd(5, Math.min(cap, 50)), spend = rnd(1, total - 1);
  return Math.random() < 0.5
    ? { question: `You have ₹${total} and spend ₹${spend}. How much is left?`, choices: nums(total - spend, 0, total).map(x => "₹" + x), correct_answer: "₹" + (total - spend) }
    : { question: `A pencil costs ₹${spend} and a rubber costs ₹${total}. How much for both?`, choices: nums(spend + total, 0, cap + 50).map(x => "₹" + x), correct_answer: "₹" + (spend + total) };
}

function objectQ(band: number): Question {
  const o = pick(OBJ); const others = shuffle(OBJ.filter(x => x !== o)).slice(0, 2);
  const useful = OBJ.filter(x => x[3]);
  const r = Math.random();
  if (band >= 1 && r < 0.4) {
    const u = pick(useful); const wr = shuffle(useful.filter(x => x !== u)).slice(0, 2);
    return { question: `What do we use to ${u[3]}?`, choices: [u[1], ...wr.map(x => x[1])], correct_answer: u[1] };
  }
  if (r < 0.7) return { question: "What is this?", visual: o[0], noIcons: true, choices: [o[1], ...others.map(x => x[1])], correct_answer: o[1] };
  return { question: `Touch the ${o[1].toLowerCase()}.`, noIcons: true, choices: [o[0], ...others.map(x => x[0])], correct_answer: o[0] };
}

// [question, correct, wrong choices, min age, max age]
type B = [string, string, string[], number, number];
const BANK: Record<string, B[]> = {
  "Daily Living Skills": [
    ["What do you do before eating?", "Wash hands", ["Touch the floor", "Throw the plate"], 3, 8],
    ["Where do dirty clothes go?", "Laundry basket", ["Plate", "Book"], 3, 8],
    ["What do you use to brush your teeth?", "Toothbrush", ["Spoon", "Shoe"], 3, 8],
    ["Where does rubbish go?", "Dustbin", ["Floor", "Bag of rice"], 3, 8],
    ["What do you do when you feel sleepy at night?", "Go to bed", ["Play loudly", "Run outside"], 3, 8],
    ["What do you wear on your feet?", "Shoes", ["Hat", "Gloves"], 3, 8],
    ["What can you use when it rains?", "Umbrella", ["Fan", "Spoon"], 3, 8],
    ["What do you do after using the toilet?", "Wash hands", ["Run away", "Go to sleep"], 3, 8],
    ["What should you do before crossing a road?", "Look both ways", ["Close your eyes", "Run fast"], 7, 13],
    ["What do you do when the traffic light is red?", "Stop", ["Go", "Dance"], 7, 13],
    ["Which food should be kept in the fridge?", "Milk", ["Shoes", "Pencil"], 7, 13],
    ["How often should you brush your teeth?", "Every day", ["Never", "Once a year"], 7, 13],
    ["What do you do if you cut your finger?", "Tell an adult", ["Hide it", "Ignore it"], 7, 13],
    ["Which is a healthy snack?", "Fruit", ["Soap", "Paper"], 7, 13],
    ["What do you say when someone gives you a gift?", "Thank you", ["Throw it", "Hide it"], 7, 13],
    ["Who can you ask for help?", "A trusted adult", ["A stranger", "Nobody"], 7, 13],
    ["Where is the safe place to cross a road?", "Zebra crossing", ["Between moving cars", "Behind a bus"], 11, 99],
    ["What should you do to save money?", "Keep some for later", ["Spend it all at once", "Lose it"], 11, 99],
    ["What should you do before cooking?", "Wash your hands", ["Watch TV", "Run around"], 11, 99],
    ["What should you do if you smell gas?", "Tell an adult at once", ["Light a match", "Ignore it"], 11, 99],
    ["Who should give you medicine?", "A parent or doctor", ["A friend", "Nobody"], 11, 99],
    ["Why do we wash clothes?", "To make them clean", ["To make them noisy", "To make them hot"], 11, 99],
    ["What do you need to travel by bus?", "A ticket", ["A pencil", "A pillow"], 11, 99],
    ["What should you do with a hot pan?", "Ask an adult to help", ["Touch it", "Throw it"], 11, 99],
  ],
  Communication: [
    ["What do you say when you meet someone?", "Hello", ["Sleep", "Jump"], 3, 8],
    ["What do you say when someone helps you?", "Thank you", ["Go away", "Give me"], 3, 8],
    ["What do you say when you ask for something?", "Please", ["Now", "Mine"], 3, 8],
    ["What do you say when you leave?", "Bye bye", ["Hello", "Good morning"], 3, 8],
    ["Which word shows a feeling?", "Happy", ["Table", "Pencil"], 3, 8],
    ["How does a person look when they are happy?", "Smiling", ["Sleeping", "Hiding"], 3, 8],
    ["What can you say if you want to play?", "Can I play with you?", ["Go away", "Give me that"], 3, 8],
    ["What do you say if you bump into someone?", "Sorry", ["Move", "Nothing"], 7, 13],
    ["What do you say when you need help?", "Can you help me, please?", ["Leave me alone", "Give it now"], 7, 13],
    ["How do you greet your teacher in the morning?", "Good morning, teacher", ["Hey you", "Bye"], 7, 13],
    ["What do you do when someone is talking to you?", "Listen and look at them", ["Walk away", "Shout"], 7, 13],
    ["If you feel sad, what can you do?", "Tell someone you trust", ["Hide", "Hit someone"], 7, 13],
    ["What can you say if you do not understand?", "Please say it again", ["Nothing", "Go away"], 7, 13],
    ["How do you politely ask someone to repeat?", "Could you repeat that, please?", ["What?!", "Be quiet"], 11, 99],
    ["What do you say when you answer a phone call?", "Hello, who is speaking?", ["Go away", "Nothing"], 11, 99],
    ["What should you say if you are lost?", "I need help, I am lost", ["Nothing", "I am fine"], 11, 99],
    ["Someone asks, 'How are you?' What can you say?", "I am fine, thank you", ["Go away", "Banana"], 11, 99],
    ["How do you say no politely?", "No, thank you", ["Shut up", "Nothing"], 11, 99],
    ["How do you end a phone call?", "Thank you, bye", ["Shout", "Say nothing"], 11, 99],
    ["What can you say to make a new friend?", "Hi, my name is...", ["Go away", "Give me that"], 11, 99],
  ],
};

export function buildQuestions(area: string, age: number, level: string, count: number, seen: string[]): Question[] {
  const li = Math.max(0, LEVELS.indexOf(level)); const band = age <= 6 ? 0 : age <= 10 ? 1 : 2;
  const gen = area === "Numbers & Maths" ? () => mathQ(band, li) : area === "Object Recognition" ? () => objectQ(band) : null;
  const out: Question[] = []; const used = new Set<string>();
  if (gen) {
    for (let t = 0; out.length < count && t < 300; t++) {
      const q = gen(), k = qkey(q);
      if (used.has(k) || (t < 150 && seen.includes(k))) continue;
      used.add(k); out.push(q);
    }
    return out;
  }
  const pool = shuffle((BANK[area] || []).filter(b => age >= b[3] && age <= b[4]));
  return [...pool.filter(b => !seen.includes(b[0])), ...pool.filter(b => seen.includes(b[0]))]
    .slice(0, count).map(b => ({ question: b[0], correct_answer: b[1], choices: [b[1], ...b[2]] }));
}