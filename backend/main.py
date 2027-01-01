from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
import requests, json, re, random, os

app = FastAPI(title="LearnAble Local Ollama API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

OLLAMA_URL = "http://127.0.0.1:11434/api/generate"
# Tip: a bigger model (e.g. qwen2.5:3b) gives much better questions. Set env var OLLAMA_MODEL to switch.
MODEL = os.getenv("OLLAMA_MODEL", "qwen3:1.7b")

class QuestionRequest(BaseModel):
    area: str = Field(max_length=60)
    age: int = Field(ge=3, le=100)
    level: str = Field(max_length=30)
    language: str = Field(default="English", max_length=30)
    count: int = Field(default=5, ge=1, le=5)
    avoid: list[str] = Field(default_factory=list, max_length=60)  # questions already asked

FALLBACK = {
    "Numbers & Maths": [
        {"question":"How many apples are shown: 🍎 🍎 🍎 ?", "choices":["2","3","4"],"correct_answer":"3"},
        {"question":"What is 2 + 1?", "choices":["2","3","4"],"correct_answer":"3"},
        {"question":"Which number comes after 4?", "choices":["3","5","6"],"correct_answer":"5"},
        {"question":"You have 3 blocks and add 1. How many now?", "choices":["3","4","5"],"correct_answer":"4"},
        {"question":"Which is the smallest number?", "choices":["2","5","7"],"correct_answer":"2"},
    ],
    "Communication": [
        {"question":"Which word can you use to greet someone?", "choices":["Hello","Sleep","Run"],"correct_answer":"Hello"},
        {"question":"Which one is a feeling?", "choices":["Happy","Chair","Book"],"correct_answer":"Happy"},
        {"question":"What can you say when you need help?", "choices":["Help please","Goodbye","Nothing"],"correct_answer":"Help please"},
        {"question":"Which word names an object to read?", "choices":["Book","Cloud","Jump"],"correct_answer":"Book"},
        {"question":"Which is a polite way to ask for something?", "choices":["Please","Go away","No words"],"correct_answer":"Please"},
    ],
    "Daily Living Skills": [
        {"question":"What should you do before eating?", "choices":["Wash hands","Touch the floor","Run outside"],"correct_answer":"Wash hands"},
        {"question":"Where do dirty clothes go?", "choices":["Laundry basket","Food plate","Bookshelf"],"correct_answer":"Laundry basket"},
        {"question":"What helps keep teeth clean?", "choices":["Toothbrush","Spoon","Shoes"],"correct_answer":"Toothbrush"},
        {"question":"What should you do with rubbish?", "choices":["Use a bin","Leave it on the floor","Put it in food"],"correct_answer":"Use a bin"},
        {"question":"What do you use to dry your hands?", "choices":["Towel","Pillow","Toy"],"correct_answer":"Towel"},
    ],
    "Object Recognition": [
        {"question":"Which object is used for writing?", "choices":["Pencil","Cup","Shoe"],"correct_answer":"Pencil"},
        {"question":"Which object can hold water?", "choices":["Cup","Book","Sock"],"correct_answer":"Cup"},
        {"question":"Which one is a fruit?", "choices":["Apple","Chair","Pencil"],"correct_answer":"Apple"},
        {"question":"Which object helps you tell time?", "choices":["Clock","Plate","Ball"],"correct_answer":"Clock"},
        {"question":"Which one is used to open a lock?", "choices":["Key","Spoon","Brush"],"correct_answer":"Key"},
    ],
}

def extract_json(text):
    text = text.strip()
    text = re.sub(r"^```(?:json)?\s*", "", text, flags=re.I)
    text = re.sub(r"<think>.*?</think>", "", text, flags=re.S)
    text = re.sub(r"\s*```$", "", text)
    start, end = text.find("{"), text.rfind("}")
    if start >= 0 and end > start:
        return json.loads(text[start:end+1])
    raise ValueError("No JSON object found")

def safe_fallback(area, count):
    bank = list(FALLBACK.get(area, FALLBACK["Numbers & Maths"]))
    random.shuffle(bank)
    return bank[:count]

LEVEL_HINT = {
    "Beginner": "Use ONE very short sentence (max 8 words), single everyday words, concrete things a child can see or touch.",
    "Developing": "Use short, simple sentences (max 12 words) and familiar everyday ideas.",
    "Independent": "Use clear sentences (max 16 words) with slightly more steps, still concrete and practical.",
}

@app.get("/health")
def health():
    try:
        r = requests.get("http://127.0.0.1:11434/api/tags", timeout=3)
        return {"backend":"ok", "ollama":r.ok, "model":MODEL}
    except Exception:
        return {"backend":"ok", "ollama":False, "model":MODEL}

SUBJECTS = {
    "Numbers & Maths": ["counting 1 to 5 objects", "counting 6 to 10 objects", "the number that comes after", "the number that comes before", "which number is bigger", "which number is smaller",
        "adding two small numbers", "taking away a small number", "identify a circle shape", "identify a square shape", "identify a triangle shape", "identify a rectangle shape",
        "colours of common things", "coins and notes in rupees", "days of the week", "morning, afternoon or night", "tall or short", "heavy or light", "more or fewer",
        "missing number in a pattern", "how many fingers, hands or eyes", "putting 1, 2, 3 in order", "half and whole", "reading the hour on a clock"],
    "Communication": ["greeting someone", "saying thank you", "saying sorry", "asking for help politely", "naming a feeling (happy, sad, angry, scared)", "listening to a teacher",
        "saying goodbye", "asking for water or food politely", "what to say when you are lost", "answering the phone", "introducing yourself", "making a friend",
        "waiting for your turn", "saying no politely", "telling someone you are unwell", "sharing with others", "good morning and good night", "what to say at a birthday",
        "speaking kindly", "asking someone to repeat"],
    "Daily Living Skills": ["washing hands", "brushing teeth", "taking a bath", "getting dressed", "eating with a spoon", "using the toilet", "crossing the road safely", "traffic light colours",
        "keeping the room tidy", "putting rubbish in a bin", "helping in the kitchen safely", "staying safe near fire or hot things", "using a bus or auto", "shopping and paying",
        "packing a school bag", "sleeping on time", "drinking water", "combing hair", "washing clothes", "not talking to strangers", "using a phone for help", "healthy food"],
    "Object Recognition": ["a farm animal", "a pet animal", "a wild animal", "a bird", "a fruit", "a vegetable", "a body part", "a school item", "a kitchen item", "a piece of clothing",
        "a vehicle", "furniture at home", "a bathroom item", "something in the sky", "a flower or plant", "a sports item", "a musical instrument", "a tool", "a toy", "a food or drink",
        "what animals say (sound)", "what we use for a job"],
}

def is_emoji(x):
    return isinstance(x, str) and 0 < len(x.strip()) <= 16 and not re.search(r"[A-Za-z0-9]", x)

def ask_model(prompt):
    r = requests.post(OLLAMA_URL, json={
        "model": MODEL, "prompt": prompt, "stream": False, "format": "json",
        "think": False,  # qwen3: turn off thinking, otherwise the JSON never arrives
        "options": {"temperature": 0.8, "top_p": 0.95, "num_predict": 1800, "seed": random.randint(1, 10**9)},
    }, timeout=150)
    r.raise_for_status()
    return extract_json(r.json().get("response", "")).get("questions", [])

def clean(questions, avoid, seen_now):
    out = []
    for q in questions:
        if not isinstance(q, dict): continue
        question = str(q.get("question", "")).strip()
        raw = q.get("choices")
        choices = [str(c).strip() for c in raw if isinstance(c, str)] if isinstance(raw, list) else []
        answer = str(q.get("correct_answer", "")).strip()
        if not question or len(choices) != 3 or len(set(choices)) != 3 or answer not in choices: continue
        k = question.lower()
        if k in avoid or k in seen_now: continue
        seen_now.add(k)
        em = q.get("emojis")
        icons = {c: e.strip() for c, e in zip(choices, em) if is_emoji(e)} if isinstance(em, list) and len(em) == 3 else {}
        vis = q.get("visual")
        item = {"question": question, "choices": choices, "correct_answer": answer, "icons": icons}
        if is_emoji(vis): item["visual"] = vis.strip()
        random.shuffle(item["choices"])  # correct answer must not always be in the same place
        out.append(item)
    return out

@app.post("/questions")
def generate(req: QuestionRequest):
    avoid = {a.strip().lower() for a in req.avoid}
    pool = SUBJECTS.get(req.area, [req.area])
    valid, seen_now = [], set()
    try:
        for attempt in range(3):  # retry so we get a full set of NEW questions
            subjects = random.sample(pool, k=min(req.count, len(pool)))
            plan = "\n".join(f"{i+1}. {t}" for i, t in enumerate(subjects))
            prompt = f"""You write learning questions for a student aged {req.age} with an intellectual disability.
Learning area: {req.area}. Skill level: {req.level}. Language: {req.language}.
Write exactly {len(subjects)} questions, one for each subject below, in this order:
{plan}
{LEVEL_HINT.get(req.level, LEVEL_HINT['Beginner'])}
Match difficulty to age {req.age} (do not be babyish for older students). Use easy everyday words. No trick questions, no unsafe tasks.
Rules for every question:
- "choices": EXACTLY 3 different, short choices (one or two words each, simple nouns where possible).
- "correct_answer": copied exactly from the choices. Only one choice may be correct.
- "emojis": 3 emojis, one for each choice in the same order, that show what the choice is (emoji only, no words).
- "visual": ONLY for counting questions or "What is this?" questions, give the emoji(s) to look at (for example the right number of the same emoji for counting). Otherwise use "".
- Do NOT put emoji inside the question text. For maths, the arithmetic must be correct.
Do not repeat any of these earlier questions: {json.dumps(list(avoid)[:25])}
Return ONLY JSON like: {{"questions":[{{"question":"...","choices":["a","b","c"],"emojis":["x","y","z"],"correct_answer":"a","visual":""}}]}}
/no_think"""
            valid += clean(ask_model(prompt), avoid, seen_now)
            if len(valid) >= req.count: break
        if not valid:
            return {"questions": safe_fallback(req.area, req.count), "source": "fallback", "model": MODEL}
        # may return fewer than requested: the app tops up with its own age-based questions
        return {"questions": valid[:req.count], "source": "ollama", "model": MODEL}
    except Exception as e:
        return {"questions": safe_fallback(req.area, req.count), "source": "fallback", "model": MODEL,
                "note": f"Ollama unavailable or invalid response: {e}"}