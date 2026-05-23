import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { chatAPI } from '../../../lib/chatApi';

export const fetchUserChats = createAsyncThunk(
  'chat/fetchUserChats',
  async (_, { getState }) => {
    const { accessToken } = getState().auth;
    const response = await chatAPI.getUserChats(accessToken);
    return response.data;
  }
);

export const createChat = createAsyncThunk(
  'chat/createChat',
  async (receiverId, { getState }) => {
    const { accessToken } = getState().auth;
    const response = await chatAPI.createChat(receiverId, accessToken);
    return response.data;
  }
);

export const fetchChatMessages = createAsyncThunk(
  'chat/fetchChatMessages',
  async (chatId, { getState }) => {
    if (!chatId || chatId.toString().startsWith('temp_')) return null;
    const { accessToken } = getState().auth;
    const response = await chatAPI.getChatMessages(chatId, accessToken);
    return response.data;
  }
);

export const fetchChatHistory = createAsyncThunk(
  'chat/fetchChatHistory',
  async (otherParticipant) => {
    const res = await chatAPI.getChatHistory(otherParticipant);
    return res.data;
  }
)

const chatSlice = createSlice({
  name: 'chat',
  initialState: {
    chats: [],
    activeChat: null,
    messages: {},
    loading: false,
    error: null
  },
  reducers: {
    setActiveChat: (state, action) => {
      state.activeChat = action.payload;
    },
    addMessage: (state, action) => {
      const { chatId, message } = action.payload;
      if (!state.messages[chatId]) {
        state.messages[chatId] = [];
      }

      if (!message.isOptimistic) {
        const optimisticIndex = state.messages[chatId].findIndex(
          m => m.isOptimistic &&
            m.content === message.content &&
            m.senderId === message.senderId?.toString()
        );

        if (optimisticIndex !== -1) {
          state.messages[chatId][optimisticIndex] = message;
          return;
        }
      }

      state.messages[chatId].push(message);
    },
    updateChatLastMessage: (state, action) => {
      const { chatId, lastMessage } = action.payload;
      const chat = state.chats.find(c => c._id === chatId);
      if (chat) {
        chat.lastMessage = lastMessage;
        chat.lastActivity = new Date().toISOString();
      }
    },
    markMessagesAsRead: (state, action) => {
      const { chatId, messageIds } = action.payload;
      if (state.messages[chatId]) {
        state.messages[chatId] = state.messages[chatId].map(msg =>
          messageIds.includes(msg._id) ? { ...msg, read: true } : msg
        );
      }
    }
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchUserChats.fulfilled, (state, action) => {
        state.chats = action.payload;
      })
      .addCase(fetchChatMessages.fulfilled, (state, action) => {
        if (!action.payload) return;
        const { chatId, messages } = action.payload;
        state.messages[chatId] = messages;
      })
      .addCase(fetchChatHistory.fulfilled, (state, action) => {
        const { messages } = action.payload;
        state.messages[0] = messages;
      })
  }
});

export const { 
  setActiveChat, 
  addMessage, 
  updateChatLastMessage, 
  markMessagesAsRead 
} = chatSlice.actions;
export default chatSlice.reducer;