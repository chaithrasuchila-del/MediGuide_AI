
const express = require("express");
const fs = require("fs");
const path = require("path");
const { GoogleGenAI } = require("@google/genai");
const authenticateToken = require("../middleware/auth");

const router = express.Router();

const CHATS_FILE = path.join(__dirname, "../data/chats.json");

// =====================================
// SUPPORTED LANGUAGES
// =====================================

const LANGUAGE_INSTRUCTIONS = {
    English: `
Respond entirely in clear, natural English.
Use English for explanations, headings and examples.
`,

    Kannada: `
Respond entirely in natural Kannada using Kannada script.
Do not respond in English or transliterated Kannada.
Use simple Kannada that is easy to understand.
Keep necessary medical and scientific terms in English
only when they are difficult to translate, and explain
their meaning in Kannada.
`,

    Hindi: `
Respond entirely in natural Hindi using Devanagari script.
Do not respond in English or transliterated Hindi.
Use simple Hindi that is easy to understand.
Keep necessary medical and scientific terms in English
only when they are difficult to translate, and explain
their meaning in Hindi.
`
};

// =====================================
// READ CHAT DATA
// =====================================

function readChats() {

    try {

        if (!fs.existsSync(CHATS_FILE)) {
            return [];
        }

        const data = fs.readFileSync(CHATS_FILE, "utf8");

        return JSON.parse(data);

    } catch (error) {

        console.error("Read chats error:", error.message);

        throw new Error("Unable to read chat history.");

    }
}

// =====================================
// SAVE CHAT DATA
// =====================================

function saveChats(chats) {

    fs.writeFileSync(
        CHATS_FILE,
        JSON.stringify(chats, null, 2),
        "utf8"
    );

}

// =====================================
// DELAY FUNCTION
// =====================================

function delay(ms) {

    return new Promise(resolve => setTimeout(resolve, ms));

}

// =====================================
// GEMINI AI WITH MODEL FALLBACK
// =====================================

async function generateAIResponse(ai, contents, language) {

    const models = [
        process.env.GEMINI_MODEL || "gemini-3.8-flash",
        "gemini-3.7-flash",
        "gemini-3.6-flash"
    ];

    const uniqueModels = [...new Set(models)];

    const systemInstruction = `
You are MediGuide AI, a friendly and helpful
general health information assistant.

IMPORTANT: THE USER'S SELECTED LANGUAGE IS ${language}.

${LANGUAGE_INSTRUCTIONS[language]}

LANGUAGE RULES:

1. Always follow the selected language.
2. Do not change language based on the language
   used in the user's question.
3. Keep the entire answer in the selected language.
4. Use the correct writing script.
5. Do not begin in one language and finish in another.
6. If the user asks for a translation, explain it in
   the selected language.
7. Medical terms may be retained in English when
   necessary, but explain them in the selected language.

HEALTH SAFETY RULES:

1. Provide clear and simple general health information.
2. Do not diagnose diseases.
3. Do not prescribe medicines or personalized dosages.
4. Encourage users to consult qualified healthcare professionals.
5. For emergencies, advise immediate medical attention.
6. Be friendly, kind and respectful.
7. Do not provide misleading medical information.
8. If unsure, clearly say so.

These language and safety instructions apply to every response.
`;

    let lastError;

    for (const model of uniqueModels) {

        console.log("--------------------------------");
        console.log("Trying Gemini model:", model);

        for (let attempt = 1; attempt <= 2; attempt++) {

            try {

                console.log(`Gemini attempt ${attempt}/2`);

                const response = await ai.models.generateContent({

                    model: model,

                    contents: contents,

                    config: {
                        systemInstruction: systemInstruction,
                        temperature: 0.4
                    }

                });

                if (!response.text) {

                    throw new Error(
                        "Gemini returned an empty response."
                    );

                }

                console.log(
                    "Gemini response successful:",
                    model
                );

                console.log(
                    "Response language:",
                    language
                );

                return response.text;

            } catch (error) {

                lastError = error;

                const status = Number(
                    error.status ||
                    error.code ||
                    error.error?.code ||
                    error.response?.status ||
                    0
                );

                console.error("Gemini error status:", status);
                console.error("Gemini error message:", error.message);

                // Try another model if model is unavailable.
                if (status === 404) {
                    break;
                }

                // Do not retry authentication or request errors.
                if (
                    status === 400 ||
                    status === 401 ||
                    status === 403
                ) {
                    throw error;
                }

                // Retry temporary errors.
                const retryable = [
                    408,
                    429,
                    500,
                    502,
                    503,
                    504
                ].includes(status);

                if (!retryable) {
                    throw error;
                }

                if (attempt < 2) {

                    console.log(
                        "Gemini busy. Waiting 3 seconds..."
                    );

                    await delay(3000);

                }

            }

        }

        console.log("Switching to another Gemini model...");

    }

    throw lastError || new Error("All Gemini models failed.");

}

// =====================================
// POST CHAT MESSAGE
// =====================================

router.post("/", authenticateToken, async (req, res) => {

    try {

        console.log("--------------------------------");
        console.log("Sending request to Gemini...");

        const { message, language } = req.body;

        // VALIDATE SELECTED LANGUAGE

        const allowedLanguages = [
            "English",
            "Kannada",
            "Hindi"
        ];

        const normalizedLanguage =
            String(language || "English").trim().toLowerCase();

        const languageMap = {
            english: "English",
            kannada: "Kannada",
            hindi: "Hindi"
        };

        const selectedLanguage =
            languageMap[normalizedLanguage] || "English";

        console.log(
            "Selected language:",
            selectedLanguage
        );

        // VALIDATE MESSAGE

        if (
            typeof message !== "string" ||
            !message.trim()
        ) {

            return res.status(400).json({
                message: "Please enter a message."
            });

        }

        if (message.length > 4000) {

            return res.status(400).json({
                message: "Message must be less than 4000 characters."
            });

        }

        // CHECK API KEY

        if (!process.env.GEMINI_API_KEY) {

            return res.status(500).json({
                message: "Gemini API key is missing. Check your .env file."
            });

        }

        // INITIALIZE GEMINI

        const ai = new GoogleGenAI({
            apiKey: process.env.GEMINI_API_KEY
        });

        // READ CHAT HISTORY

        const chats = readChats();

        // FIND CURRENT USER CHAT

        let userChat = chats.find(
            chat =>
                String(chat.userId) === String(req.user.id)
        );

        // CREATE NEW CHAT IF NOT FOUND

        if (!userChat) {

            userChat = {
                userId: req.user.id,
                messages: []
            };

            chats.push(userChat);

        }

        // PREPARE PREVIOUS CONVERSATION

        const history = userChat.messages
            .slice(-10)
            .map(item => ({

                role: item.role === "model"
                    ? "model"
                    : "user",

                parts: [
                    {
                        text: item.text
                    }
                ]

            }));

        // ADD CURRENT USER MESSAGE

        const contents = [
            ...history,
            {
                role: "user",
                parts: [
                    {
                        text: message.trim()
                    }
                ]
            }
        ];

        // GENERATE AI RESPONSE

        const reply = await generateAIResponse(
            ai,
            contents,
            selectedLanguage
        );

        // SAVE USER MESSAGE

        userChat.messages.push({

            role: "user",

            text: message.trim(),

            language: selectedLanguage,

            createdAt: new Date().toISOString()

        });

        // SAVE AI RESPONSE

        userChat.messages.push({

            role: "model",

            text: reply,

            language: selectedLanguage,

            createdAt: new Date().toISOString()

        });

        // KEEP LATEST 100 MESSAGES

        userChat.messages =
            userChat.messages.slice(-100);

        // SAVE TO JSON FILE

        saveChats(chats);

        console.log("Chat response sent successfully.");

        // SEND RESPONSE TO FRONTEND

        return res.status(200).json({

            success: true,

            reply: reply,

            message: reply,

            language: selectedLanguage

        });

    } catch (error) {

        console.error("Chat error:", error);

        const status = Number(
            error.status ||
            error.code ||
            error.error?.code ||
            error.response?.status ||
            0
        );

        // API KEY ERROR

        if (status === 401 || status === 403) {

            return res.status(500).json({

                message:
                    "Gemini API authentication failed. Check your API key."

            });

        }

        // RATE LIMIT

        if (status === 429) {

            return res.status(429).json({

                message:
                    "Gemini API usage limit reached. Please try again later."

            });

        }

        // MODEL OR REQUEST ERROR

        if (status === 400 || status === 404) {

            return res.status(502).json({

                message:
                    "Gemini model or request configuration error. Check your model settings."

            });

        }

        // TEMPORARY SERVICE ERROR

        if (
            status === 408 ||
            status === 500 ||
            status === 502 ||
            status === 503 ||
            status === 504
        ) {

            return res.status(503).json({

                message:
                    "Gemini AI is temporarily unavailable. Please try again later."

            });

        }

        // OTHER ERRORS

        return res.status(500).json({

            message:
                error.message || "Unable to contact MediGuide AI. Please try again."

        });

    }

});

// =====================================
// GET CHAT HISTORY
// =====================================

router.get("/history", authenticateToken, (req, res) => {

    try {

        const chats = readChats();

        const userChat = chats.find(
            chat =>
                String(chat.userId) === String(req.user.id)
        );

        return res.status(200).json({

            success: true,

            messages: userChat
                ? userChat.messages
                : []

        });

    } catch (error) {

        console.error(
            "Chat history error:",
            error.message
        );

        return res.status(500).json({

            message: "Unable to load chat history."

        });

    }

});

// =====================================
// EXPORT ROUTER
// =====================================

module.exports = router;
