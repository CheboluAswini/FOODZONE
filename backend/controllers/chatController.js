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
            }
        ]
    }
];

async function executeTool(name, args, userId) {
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

    return { error: "Unknown tool" };
}

const askChatbot = async (req, res) => {
    try {
        const { message } = req.body;
        const token = req.headers.token;

        if (!message) {
            return res.status(400).json({ success: false, message: "No message provided" });
        }

        let userId = null;
        if (token) {
            try {
                const decoded = jwt.verify(token, process.env.JWT_SECRET || "development_secret_key_123");
                userId = decoded.id;
            } catch (err) {
                console.log("Token error in chat", err.message);
            }
        }

        const model = genAI.getGenerativeModel({
            model: "gemini-2.5-flash",
            tools,
            systemInstruction:
                "You are a helpful, friendly AI assistant for FOODZONE, an online food delivery platform. " +
                "Use the provided tools (search_menu, get_my_orders, get_popular_items) to retrieve real-time data before answering. " +
                "Never hallucinate menu items, prices, or order statuses."
        });

        const chat = model.startChat();
        let result = await chat.sendMessage(message);
        const toolsUsed = [];

        // Handle up to 3 rounds of function calling
        for (let step = 0; step < 3; step++) {
            const calls = result.response.functionCalls();
            if (!calls || calls.length === 0) break;

            const responses = [];
            for (const call of calls) {
                toolsUsed.push(call.name);
                const toolResult = await executeTool(call.name, call.args, userId);
                responses.push({
                    functionResponse: {
                        name: call.name,
                        response: toolResult
                    }
                });
            }
            result = await chat.sendMessage(responses);
        }

        const text = result.response.text();
        res.json({ success: true, answer: text, toolsUsed });
    } catch (error) {
        console.error("Gemini AI Error:", error);
        res.status(500).json({ success: false, message: "Internal server error connecting to AI." });
    }
};

module.exports = { askChatbot };
