# LearnAble

**AI-Powered Adaptive Learning Platform**

LearnAble is a web-based learning platform designed to support students with different learning abilities through personalised, interactive and accessible educational activities.

## Features

- **Student Profiles:** Personalised learning based on student details and learning levels.
- **Numbers & Maths:** Interactive basic mathematics activities.
- **Communication:** Activities to improve communication skills.
- **Daily Living Skills:** Practical everyday learning activities.
- **Object Recognition:** Learn to identify common objects.
- **AI-Powered Questions:** Age-aware questions with fallback questions.
- **Voice Assistance:** Spoken instructions, questions and feedback.
- **Progress Tracking:** Calendar-based learning history and performance.
- **Teacher Dashboard:** Monitor student learning progress.

## Technologies Used

- React
- TypeScript
- Vite
- Python
- FastAPI
- Ollama

## Project Structure

```text
LearnAble/
├── backend/
│   ├── main.py
│   └── requirements.txt
├── public/
├── src/
│   ├── assets/
│   ├── App.tsx
│   ├── App.css
│   ├── index.css
│   ├── main.tsx
│   └── questions.ts
├── package.json
└── README.md
```

## Installation and Setup

### 1. Clone the repository

```bash
git clone https://github.com/egoistsandy2007-prog/LearnAble-.git
cd LearnAble-
```

### 2. Install frontend dependencies

```bash
npm install
```

### 3. Start the frontend

```bash
npm run dev
```

### 4. Set up the backend

```bash
cd backend
pip install -r requirements.txt
```

Start the backend using:

```bash
uvicorn main:app --reload
```

Ensure Ollama is installed and the configured model is available if you want AI-generated questions.

## Project Goal

LearnAble aims to make learning more accessible, engaging and personalised by combining technology, voice assistance and adaptive educational activities.

---

**Project:** LearnAble  
**Repository:** [GitHub](https://github.com/egoistsandy2007-prog/LearnAble-)s