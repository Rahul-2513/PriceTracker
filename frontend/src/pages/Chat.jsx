import { useState, useRef, useEffect } from "react";
import DashboardLayout from "../layouts/DashboardLayout";

const INITIAL_CHATS = [
  { id: "ai-assistant", name: "AI Assistant", icon: "🤖", lastMessage: "I'm here to help!", unread: 0, online: true },
  { id: "deals-group", name: "Best Deals", icon: "💰", lastMessage: "New deals available!", unread: 3, online: false },
  { id: "electronics-group", name: "Electronics Chat", icon: "📱", lastMessage: "iPhone prices dropped", unread: 1, online: false },
  { id: "fashion-group", name: "Fashion Alerts", icon: "👗", lastMessage: "Sale starting soon", unread: 0, online: false },
  { id: "support", name: "Customer Support", icon: "💬", lastMessage: "How can we help?", unread: 0, online: true }
];

function Chat() {
  const [chats, setChats] = useState(INITIAL_CHATS);
  const [messages, setMessages] = useState([
    {
      id: 1,
      type: "bot",
      text: "Hello! I'm your Price Tracker Assistant. Ask me about product prices, deals, or tracking.",
      timestamp: new Date().toISOString()
    }
  ]);
  const [inputMessage, setInputMessage] = useState("");
  const [selectedChat, setSelectedChat] = useState("ai-assistant");
  const [chatCount, setChatCount] = useState(1);
  const [showNewMessageAlert, setShowNewMessageAlert] = useState(false);

  const messagesEndRef = useRef(null);
  const messagesContainerRef = useRef(null);
  const isAtBottomRef = useRef(true);

  const checkIfAtBottom = () => {
    const container = messagesContainerRef.current;
    if (!container) return true;
    const threshold = 100;
    const isAtBottom = container.scrollHeight - container.scrollTop - container.clientHeight < threshold;
    isAtBottomRef.current = isAtBottom;
    if (isAtBottom) {
      setShowNewMessageAlert(false);
    }
    return isAtBottom;
  };

  const scrollToBottom = (behavior = "smooth") => {
    messagesEndRef.current?.scrollIntoView({ behavior });
    isAtBottomRef.current = true;
    setShowNewMessageAlert(false);
  };

  useEffect(() => {
    if (isAtBottomRef.current) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "auto" });
  }, [selectedChat]);

  const handleSendMessage = () => {
    if (!inputMessage.trim()) return;

    isAtBottomRef.current = true;
    setShowNewMessageAlert(false);

    const userMessage = {
      id: Date.now(),
      type: "user",
      text: inputMessage,
      timestamp: new Date().toISOString()
    };

    setMessages(prev => [...prev, userMessage]);

    setTimeout(() => {
      const botMessage = {
        id: Date.now() + 1,
        type: "bot",
        text: "I'm here to help! This feature is coming soon. Stay tuned!",
        timestamp: new Date().toISOString()
      };
      setMessages(prev => [...prev, botMessage]);
      if (!isAtBottomRef.current) {
        setShowNewMessageAlert(true);
      }
    }, 1000);

    setInputMessage("");
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter') {
      handleSendMessage();
    }
  };

  const handleNewChat = () => {
    const nextCount = chatCount;
    setChatCount(prev => prev + 1);
    const newChatId = `new-chat-${nextCount}`;
    const newChat = {
      id: newChatId,
      name: `New Chat ${nextCount}`,
      icon: "💬",
      lastMessage: "Start a conversation...",
      unread: 0,
      online: true
    };
    setChats(prev => [...prev, newChat]);
    setSelectedChat(newChatId);
    setMessages([
      {
        id: Date.now(),
        type: "bot",
        text: "Hello! How can I help you today?",
        timestamp: new Date().toISOString()
      }
    ]);
    isAtBottomRef.current = true;
    setShowNewMessageAlert(false);
  };

  const currentChat = chats.find(chat => chat.id === selectedChat);

  return (
    <DashboardLayout>
      <div className="mb-4">
        <h1 className="text-2xl font-bold tracking-tight text-zinc-950">Chat</h1>
        <p className="text-sm text-zinc-500 mt-0.5">Assistant and community channels</p>
      </div>

      <div className="flex gap-4 h-[calc(100vh-220px)] md:h-[calc(100vh-200px)] min-h-[460px]">
        {/* Sidebar - Chat List */}
        <div className="hidden md:flex w-72 bg-white rounded-2xl border border-zinc-200/80 shadow-xs flex-col overflow-hidden">
          <div className="px-4 py-3.5 border-b border-zinc-100">
            <h3 className="text-sm font-semibold text-zinc-900">Conversations</h3>
          </div>

          <div className="p-3 border-b border-zinc-100">
            <input
              type="text"
              placeholder="Search chats..."
              className="w-full px-3 py-1.5 rounded-lg bg-zinc-50 border border-zinc-200 text-xs text-zinc-900 placeholder:text-zinc-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          <div className="flex-1 overflow-y-auto custom-scrollbar divide-y divide-zinc-100">
            {chats.map((chat) => (
              <button
                key={chat.id}
                onClick={() => setSelectedChat(chat.id)}
                className={`w-full p-3.5 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                  selectedChat === chat.id ? "bg-indigo-50/70" : "bg-white hover:bg-zinc-50"
                }`}
              >
                <div className="relative shrink-0">
                  <div className="w-9 h-9 rounded-full bg-zinc-100 border border-zinc-200/80 flex items-center justify-center text-base">
                    {chat.icon}
                  </div>
                  {chat.online && (
                    <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 border-2 border-white rounded-full"></span>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-semibold text-zinc-900 truncate">{chat.name}</h4>
                    {chat.unread > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-semibold">
                        {chat.unread}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-zinc-500 truncate mt-0.5">{chat.lastMessage}</p>
                </div>
              </button>
            ))}
          </div>

          <div className="p-3 border-t border-zinc-100">
            <button
              onClick={handleNewChat}
              className="w-full py-2 px-3 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-medium transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
              </svg>
              New chat
            </button>
          </div>
        </div>

        {/* Main Chat Panel */}
        <div className="flex-1 bg-white rounded-2xl border border-zinc-200/80 shadow-xs flex flex-col overflow-hidden">
          <div className="px-5 py-3.5 border-b border-zinc-100 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-zinc-100 border border-zinc-200/80 flex items-center justify-center text-base">
              {currentChat?.icon}
            </div>
            <div>
              <h3 className="text-sm font-semibold text-zinc-900">{currentChat?.name}</h3>
              <p className="text-xs text-zinc-500 flex items-center gap-1.5">
                <span className={`w-1.5 h-1.5 rounded-full ${currentChat?.online ? "bg-emerald-500" : "bg-zinc-300"}`} />
                {currentChat?.online ? "Online" : "Offline"}
              </p>
            </div>
          </div>

          <div
            ref={messagesContainerRef}
            onScroll={checkIfAtBottom}
            className="flex-1 overflow-y-auto p-5 space-y-4 bg-zinc-50/60 custom-scrollbar relative"
          >
            {messages.map((message) => (
              <div
                key={message.id}
                className={`flex ${message.type === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[80%] md:max-w-[65%] px-4 py-2.5 rounded-2xl text-sm ${
                    message.type === "user"
                      ? "bg-zinc-900 text-white rounded-br-sm"
                      : "bg-white text-zinc-800 border border-zinc-200/80 rounded-bl-sm shadow-xs"
                  }`}
                >
                  <p className="leading-relaxed">{message.text}</p>
                  <p className="text-[10px] mt-1 text-zinc-400">
                    {new Date(message.timestamp).toLocaleTimeString()}
                  </p>
                </div>
              </div>
            ))}
            <div ref={messagesEndRef} />

            {showNewMessageAlert && (
              <div className="sticky bottom-3 flex justify-center pointer-events-none">
                <button
                  onClick={() => scrollToBottom("smooth")}
                  className="pointer-events-auto px-3.5 py-1.5 rounded-full bg-indigo-600 text-white text-xs font-medium shadow-md hover:bg-indigo-700 transition-colors cursor-pointer"
                >
                  ↓ New message
                </button>
              </div>
            )}
          </div>

          <div className="border-t border-zinc-100 p-3.5 bg-white">
            <div className="flex gap-2">
              <input
                type="text"
                value={inputMessage}
                onChange={(e) => setInputMessage(e.target.value)}
                onKeyPress={handleKeyPress}
                placeholder="Type your message..."
                className="flex-1 px-3.5 py-2 rounded-lg bg-zinc-50 border border-zinc-200 text-sm text-zinc-900 placeholder:text-zinc-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
              <button
                onClick={handleSendMessage}
                className="px-4 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-medium transition-colors cursor-pointer"
              >
                Send
              </button>
            </div>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}

export default Chat;
