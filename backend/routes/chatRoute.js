const express = require("express");
const { askChatbot, askChatbotStream, semanticMenuSearch } = require("../controllers/chatController.js");

const chatRouter = express.Router();

chatRouter.post("/ask", askChatbot);
chatRouter.post("/stream", askChatbotStream);
chatRouter.get("/semantic-search", semanticMenuSearch);

module.exports = chatRouter;
