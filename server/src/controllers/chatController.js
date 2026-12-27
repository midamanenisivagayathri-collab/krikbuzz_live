const chatService = require('../services/chatService');

async function postMessage(req, res, next) {
  try {
    const message = await chatService.postChatMessage({
      userId: req.user.id,
      matchId: req.params.id,
      text: req.body.text,
    });
    res.status(201).json({ message });
  } catch (err) {
    next(err);
  }
}

async function getMessages(req, res, next) {
  try {
    const limit = req.query.limit !== undefined ? Number(req.query.limit) : 50;
    const messages = await chatService.getChatHistory(req.params.id, limit);
    res.status(200).json({ messages });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  postMessage,
  getMessages,
};
