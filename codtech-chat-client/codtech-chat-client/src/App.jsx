import React, { useEffect, useRef, useState, useCallback } from 'react';
import dayjs from 'dayjs';

const WS_URL = import.meta.env.VITE_WS_URL || 'ws://localhost:8080';

function useWebSocket(url, onMessage) {
  const wsRef = useRef(null);
  const reconnectRef = useRef(true);

  useEffect(() => {
    let reconnectTimer = null;
    let pingInterval = null;

    function connect() {
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        console.log('WS connected');
        // Keep-alive ping every 30s
        pingInterval = setInterval(() => {
          ws.send(JSON.stringify({ type: 'ping' }));
        }, 30000);
      };

      ws.onmessage = (ev) => {
        try {
          const payload = JSON.parse(ev.data);
          onMessage && onMessage(payload);
        } catch (e) {
          console.error('Invalid JSON from ws', e);
        }
      };

      ws.onclose = () => {
        console.log('WS closed');
        clearInterval(pingInterval);
        if (reconnectRef.current) {
          reconnectTimer = setTimeout(connect, 1500);
        }
      };

      ws.onerror = (err) => {
        console.error('WS error', err);
        ws.close();
      };
    }

    connect();

    return () => {
      reconnectRef.current = false;
      if (wsRef.current) wsRef.current.close();
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (pingInterval) clearInterval(pingInterval);
    };
  }, [url, onMessage]);

  const send = (obj) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(obj));
      return true;
    }
    return false;
  };

  return { send };
}

function ChatMessage({ m }) {
  return (
    <div className="message">
      <div className="meta">
        <strong>{m.user}</strong>
        <span className="time">{dayjs(m.ts).format('HH:mm:ss')}</span>
      </div>
      <div className="text">{m.text}</div>
    </div>
  );
}

export default function App() {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [name, setName] = useState(() =>
    localStorage.getItem('chat_name') || 'User' + Math.floor(Math.random() * 900 + 100)
  );
  const bottomRef = useRef(null);

  // ✅ useCallback so the function identity doesn't change
  const handleIncoming = useCallback((payload) => {
    if (payload.type === 'history') {
      setMessages(payload.data || []);
    } else if (payload.type === 'message') {
      setMessages((prev) => [...prev, payload.data]);
    }
  }, []);

  const { send } = useWebSocket(WS_URL, handleIncoming);

  useEffect(() => {
    localStorage.setItem('chat_name', name);
  }, [name]);

  useEffect(() => {
    if (bottomRef.current) {
      bottomRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages]);

  const sendMessage = () => {
    const text = input.trim();
    if (!text) return;
    const ok = send({ type: 'message', data: { user: name, text } });
    if (!ok) {
      setMessages((prev) => [
        ...prev,
        { id: 'local-' + Date.now(), user: name, text, ts: Date.now() }
      ]);
    }
    setInput('');
  };

  const handleKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <div className="chat-app">
      <div className="chat-header">
        <h1>CodTech Chat</h1>
        <div className="name">
          <label>Display:</label>
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </div>
      </div>

      <div className="chat-window" role="log" aria-live="polite">
        {messages.map((m) => (
          <ChatMessage m={m} key={m.id} />
        ))}
        <div ref={bottomRef} />
      </div>

      <div className="composer">
        <textarea
          placeholder="Type a message and press Enter to send..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKey}
        />
        <div className="controls">
          <button onClick={sendMessage}>Send</button>
        </div>
      </div>
    </div>
  );
}
