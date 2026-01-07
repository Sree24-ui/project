import { getHFKey } from './config.js';

// --- 1. PDF EXTRACTION ---
export async function extractTextFromPDF(file) {
    try {
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        let fullText = "";
        for (let i = 1; i <= Math.min(pdf.numPages, 5); i++) {
            const page = await pdf.getPage(i);
            const textContent = await page.getTextContent();
            fullText += textContent.items.map(item => item.str).join(" ") + " ";
        }
        return fullText || "Demo content loaded.";
    } catch (e) {
        console.warn("PDF Read Error (using demo text):", e);
        return "Demo content loaded.";
    }
}

// --- 2. THE SILENT AI BRAIN (PYTHON PROXY VERSION) ---
async function callHuggingFace(prompt) {
    const API_KEY = getHFKey();
    if (!API_KEY) throw new Error("API Key Missing");

    // We send the request to our OWN local server (/generate)
    // The Python server then forwards it to Hugging Face.
    // This solves 100% of CORS and Network Errors.
    const url = "/generate";

    const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            prompt: prompt,
            apiKey: API_KEY
        })
    });

    const data = await response.json();

    // Error Handling
    if (data.error) {
        let msg = data.error;
        if (typeof data.error === 'object' && data.error.message) {
            msg = data.error.message;
        }
        if (typeof msg === 'string' && msg.includes("loading")) throw new Error("Model is loading (HF Cold Start). Try again in 20s.");
        throw new Error(JSON.stringify(msg));
    }

    // Parsing response: OpenRouter returns OpenAI-compatible JSON
    // { "choices": [ { "message": { "content": "..." } } ] }
    let text = data.choices && data.choices[0] && data.choices[0].message ? data.choices[0].message.content : "";
    if (!text) {
        // Fallback or error if structure is unexpected
        console.warn("Unexpected OpenRouter response structure:", data);
        if (data[0] && data[0].generated_text) text = data[0].generated_text; // Legacy fallback just in case
    }

    // Clean up markdown code blocks if present
    text = text.replace(/```json/g, '').replace(/```/g, '').trim();

    // Find the first '{' and last '}' to ensure valid JSON extraction
    const firstOpen = text.indexOf('{');
    const lastClose = text.lastIndexOf('}');
    if (firstOpen !== -1 && lastClose !== -1) {
        text = text.substring(firstOpen, lastClose + 1);
    }

    return JSON.parse(text);
}

// --- 3. QUIZ GENERATOR (With Silent Fallback) ---
export async function generateQuizAI(text, difficulty = "Medium", numQuestions = 5) {
    let countInstruction = `${numQuestions} multiple choice questions`;
    if (numQuestions === 'Auto') {
        countInstruction = "between 5 to 15 multiple choice questions depending on the content depth";
    }

    const prompt = `[INST] You are an expert teacher. Generate a valid JSON object containing ${countInstruction} based on the text below.
    The JSON structure MUST be:
    { 
      "title": "Quiz Topic", 
      "questions": [ 
        { 
          "q": "Question text...", 
          "options": ["Option A", "Option B", "Option C", "Option D"], 
          "answer": "Correct Option Text", 
          "explanation": "Why it is correct" 
        } 
      ] 
    }
    
    DIFFICULTY: ${difficulty}
    CONTEXT: ${text.substring(0, 4000)}
    
    Only return the JSON object. Do not add any explanation before or after.
    [/INST]`;

    try {
        return await callHuggingFace(prompt);
    } catch (err) {
        console.error("AI Generation Failed:", err);
        throw err; // Re-throw so UI knows it failed!
    }
}

// --- 4. FLASHCARD GENERATOR (With Silent Fallback) ---
export async function generateFlashcardsAI(text) {
    const prompt = `[INST] Generate a valid JSON object containing 6 flashcards based on the text below.
    JSON Structure:
    { "flashcards": [ { "front": "Term", "back": "Definition" } ] }
    
    CONTEXT: ${text.substring(0, 3000)}
    
    Only return the JSON.
    [/INST]`;

    try {
        return await callHuggingFace(prompt);
    } catch (error) {
        console.error("AI Flashcard Generation Failed:", error);
        throw error;
    }
}