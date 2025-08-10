// server.js
// Simple WebSocket chat server with message history + ping/pong logs + message logging
const WebSocket = require('ws');
const { v4: uuidv4 } = require('uuid');

const PORT = process.env.PORT || 8080;
const wss = new WebSocket.Server({ port: PORT });

console.log(`WebSocket server starting on ws://localhost:${PORT}`);

// Keep a short message history in memory
const MAX_HISTORY = 200;
const messageHistory = []; // { id, user, text, ts }

function broadcast(payload, exceptSocket = null) {
  const raw = JSON.stringify(payload);
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN && client !== exceptSocket) {
      client.send(raw);
    }
  }
}

wss.on('connection', (ws, req) => {
  const clientIP = req.socket.remoteAddress;
  console.log(`Client connected from ${clientIP}. Total clients:`, wss.clients.size);

  // Send current history to the new connection
  ws.send(JSON.stringify({ type: 'history', data: messageHistory }));

  ws.on('message', (msg) => {
    try {
      const parsed = JSON.parse(msg);

      if (parsed.type === 'message') {
        const payload = {
          type: 'message',
          data: {
            id: uuidv4(),
            user: parsed.data.user || 'Anonymous',
            text: parsed.data.text || '',
            ts: Date.now()
          }
        };

        // Log the message to backend console
        console.log(
          `[${new Date(payload.data.ts).toLocaleTimeString()}] ${payload.data.user} (${clientIP}): ${payload.data.text}`
        );

        // Save message in history
        messageHistory.push(payload.data);
        if (messageHistory.length > MAX_HISTORY) {
          messageHistory.shift();
        }

        // Send message to all clients
        broadcast(payload);

      } else if (parsed.type === 'ping') {
        console.log(`Ping received from ${clientIP} at ${new Date().toLocaleTimeString()}`);
        ws.send(JSON.stringify({ type: 'pong', ts: Date.now() }));

      } else {
        console.warn('Unknown message type:', parsed.type);
      }

    } catch (err) {
      console.error('Error parsing message:', err);
    }
  });

  ws.on('close', () => {
    console.log(`Client from ${clientIP} disconnected. Total clients:`, wss.clients.size);
  });

  ws.on('error', (err) => {
    console.error(`Socket error from ${clientIP}:`, err);
  });
});
