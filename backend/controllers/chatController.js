const { GoogleGenerativeAI } = require("@google/generative-ai");
const foodModel = require("../models/foodModel.js");
const orderModel = require("../models/orderModel.js");
const jwt = require("jsonwebtoken");

// Initialize Gemini SDK
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

// Tool declarations for Gemini Function Calling (Agentic RAG)
const tools = [
    {
        functionDeclarations: [
            {
                name: "search_menu",
                description: "Search FOODZONE menu items by keyword, category, or maximum price.",
                parameters: {
                    type: "OBJECT",
                    properties: {
                        query: { type: "STRING", description: "Search keyword (e.g., pizza, salad, spicy)" },
                        category: { type: "STRING", description: "Food category (e.g., Salad, Rolls, Deserts, Pasta)" },
                        maxPrice: { type: "NUMBER", description: "Maximum price filter" }
                    }
                }
            },
            {
                name: "get_my_orders",
                description: "Fetch the authenticated user's recent order history and delivery status."
            },
            {
                name: "get_popular_items",
                description: "Get the most popular/recommended food items on FOODZONE."
            },
            {
                name: "add_to_cart",
                description: "Add a specific food item from the menu to the user's shopping cart.",
                parameters: {
                    type: "OBJECT",
                    properties: {
                        itemName: { type: "STRING", description: "Name of the food item to add" },
                        quantity: { type: "NUMBER", description: "Quantity to add (default 1)" }
                    },
                    required: ["itemName"]
                }
            },
            {
                name: "proceed_to_checkout",
                description: "Navigate the user to their shopping cart / checkout page whenever they express intent to finish ordering, pay, view their cart, or move forward (e.g., proceed, checkout, pay, buy, place order, done, go to cart, view cart, continue, next)."
            }
        ]
    }
];

function cosineSimilarity(a, b) {
    let dot = 0, normA = 0, normB = 0;
    for (let i = 0; i < a.length; i++) {
        dot += a[i] * b[i];
        normA += a[i] * a[i];
        normB += b[i] * b[i];
    }
    return normA && normB ? dot / (Math.sqrt(normA) * Math.sqrt(normB)) : 0;
}

async function executeTool(name, args, userId, cartActions) {
    if (name === "search_menu") {
        const filter = { available: true };
        if (args?.category) filter.category = new RegExp(args.category, "i");
        if (args?.maxPrice) filter.price = { $lte: Number(args.maxPrice) };
        if (args?.query) {
            filter.$or = [
                { name: new RegExp(args.query, "i") },
                { description: new RegExp(args.query, "i") }
            ];
        }
        const items = await foodModel.find(filter).select("name description price category -_id").limit(15);
        return { items };
    }

    if (name === "get_my_orders") {
        if (!userId) {
            return { error: "User is not logged in. Ask them to log in to view their orders." };
        }
        const orders = await orderModel.find({ userId }).sort({ date: -1 }).limit(5);
        return {
            orders: orders.map(o => ({
                items: o.items.map(i => `${i.quantity}x ${i.name}`).join(", "),
                amount: o.amount,
                status: o.status,
                city: o.address?.city || "N/A"
            }))
        };
    }

    if (name === "get_popular_items") {
        const popular = await orderModel.aggregate([
            { $unwind: "$items" },
            { $group: { _id: "$items.name", count: { $sum: "$items.quantity" } } },
            { $sort: { count: -1 } },
            { $limit: 6 }
        ]);
        if (popular.length > 0) return { popular };
        const fallback = await foodModel.find({ available: true }).select("name price category -_id").limit(6);
        return { popular: fallback };
    }

    if (name === "add_to_cart") {
        const item = await foodModel.findOne({
            name: new RegExp(args?.itemName || "", "i"),
            available: true
        });
        if (!item) {
            return { error: `Could not find "${args?.itemName}" on the menu.` };
        }
        const qty = Math.max(1, Number(args?.quantity) || 1);
        const action = { type: "ADD_TO_CART", itemId: item._id.toString(), name: item.name, price: item.price, quantity: qty };
        cartActions.push(action);
        return { added: true, item: item.name, quantity: qty, price: item.price };
    }

    if (name === "proceed_to_checkout") {
        cartActions.push({ type: "NAVIGATE_CART" });
        return { navigating: true, destination: "/cart" };
    }

    return { error: "Unknown tool" };
}

function extractUserId(token) {
    if (!token) return null;
    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET || "development_secret_key_123");
        return decoded.id;
    } catch {
        return null;
    }
}

const askChatbot = async (req, res) => {
    try {
        const { message, history } = req.body;
        if (!message) {
            return res.status(400).json({ success: false, message: "No message provided" });
        }

        const userId = extractUserId(req.headers.token);
        const model = genAI.getGenerativeModel({
            model: "gemini-2.5-flash",
            tools,
            systemInstruction:
                "You are a helpful, friendly AI assistant for FOODZONE, an online food delivery platform. " +
                "Use the provided tools (search_menu, get_my_orders, get_popular_items, add_to_cart, proceed_to_checkout) to retrieve real-time data, add items to the cart, or navigate to checkout. " +
                "Never hallucinate menu items, prices, or order statuses."
        });

        const priorContents = Array.isArray(history)
            ? history
                .filter(m => m && m.text && !m.isLoading)
                .slice(-8)
                .map(m => ({ role: m.isBot ? "model" : "user", parts: [{ text: m.text }] }))
            : [];

        const contents = [...priorContents, { role: "user", parts: [{ text: message }] }];
        let result = await model.generateContent({ contents });
        const toolsUsed = [];
        const cartActions = [];

        for (let step = 0; step < 3; step++) {
            const calls = result.response.functionCalls();
            if (!calls || calls.length === 0) break;

            // Append the model's functionCall turn
            contents.push(result.response.candidates[0].content);

            const responseParts = [];
            for (const call of calls) {
                toolsUsed.push(call.name);
                const toolResult = await executeTool(call.name, call.args, userId, cartActions);
                responseParts.push({ functionResponse: { name: call.name, response: toolResult } });
            }
            // Send functionResponse with role: 'user' (required by Gemini 2.5 Flash)
            contents.push({ role: "user", parts: responseParts });
            result = await model.generateContent({ contents });
        }

        res.json({ success: true, answer: result.response.text(), toolsUsed, cartActions });
    } catch (error) {
        console.error("Gemini AI Error:", error);
        res.status(500).json({ success: false, message: "Internal server error connecting to AI." });
    }
};

// Server-Sent Events (SSE) streaming endpoint for real-time token-by-token responses
const askChatbotStream = async (req, res) => {
    try {
        const { message } = req.body;
        if (!message) {
            return res.status(400).json({ success: false, message: "No message provided" });
        }

        res.setHeader("Content-Type", "text/event-stream");
        res.setHeader("Cache-Control", "no-cache");
        res.setHeader("Connection", "keep-alive");

        const userId = extractUserId(req.headers.token);
        const model = genAI.getGenerativeModel({
            model: "gemini-2.5-flash",
            tools,
            systemInstruction:
                "You are a helpful, friendly AI assistant for FOODZONE. " +
                "Use the provided tools to retrieve real-time data or add items to the cart."
        });

        const chat = model.startChat();
        const streamResult = await chat.sendMessageStream(message);

        for await (const chunk of streamResult.stream) {
            const text = chunk.text();
            if (text) {
                res.write(`data: ${JSON.stringify({ chunk: text })}\n\n`);
            }
        }

        res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
        res.end();
    } catch (error) {
        console.error("Gemini SSE Error:", error);
        res.write(`data: ${JSON.stringify({ error: "Streaming failed" })}\n\n`);
        res.end();
    }
};

// Semantic Menu Search using Gemini text-embedding-004 + Cosine Similarity
const semanticMenuSearch = async (req, res) => {
    try {
        const query = (req.query.q || req.body?.query || "").trim();
        if (!query) {
            return res.status(400).json({ success: false, message: "Query is required" });
        }

        const foods = await foodModel.find({ available: true }).limit(50);
        if (!foods.length) {
            return res.json({ success: true, data: [] });
        }

        const embedModel = genAI.getGenerativeModel({ model: "text-embedding-004" });
        const queryEmbed = await embedModel.embedContent(query);
        const qVec = queryEmbed.embedding.values;

        const scored = await Promise.all(
            foods.map(async (food) => {
                const text = `${food.name} (${food.category}): ${food.description || ""}`;
                const itemEmbed = await embedModel.embedContent(text);
                const score = cosineSimilarity(qVec, itemEmbed.embedding.values);
                return { ...food._doc, similarity: Number(score.toFixed(4)) };
            })
        );

        scored.sort((a, b) => b.similarity - a.similarity);
        res.json({ success: true, data: scored.slice(0, 6) });
    } catch (error) {
        console.error("Semantic Search Error:", error);
        res.status(500).json({ success: false, message: "Semantic search failed" });
    }
};

module.exports = { askChatbot, askChatbotStream, semanticMenuSearch };
