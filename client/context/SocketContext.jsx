import { createContext, useContext, useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { io } from "socket.io-client";
import { useAuthInitialization } from "../src/hooks/useAuthInitialization";

const SocketContext = createContext();

const rawApiURL = import.meta.env.VITE_ENV !== 'production' 
  ? import.meta.env.VITE_LOCAL_SERVER_URL 
  : import.meta.env.VITE_PRODUCTION_SERVER_URL;

const apiURL = rawApiURL.replace(/\/server\/?$/, '');

export const useSocket = () => {
  const context = useContext(SocketContext);

  if (!context) {
    throw new Error('useSocket must be used within a SocketProvider');
  }

  return context;
}

export const SocketProvider = ({ children }) => {
  const [socket, setSocket] = useState(null);
  const [isConnected, setIsConnected] = useState(false);
  const { user, accessToken } = useSelector(state => state.auth);
  
  useAuthInitialization();

  useEffect(() => {
    if (!accessToken || !user) {
      console.log('Waiting for authentication...');
      return;
    }

    console.log('Connecting to Socket.IO server at:', apiURL);

    const newSocket = io(apiURL, {
      auth: {
        userId: user._id,
        token: accessToken,
        user: {
          id: user._id,
          username: user.username,
          firstName: user.firstName
        }
      },
      transports: ['websocket'],
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
      debug: true
    });

    newSocket.on('connect', () => {
      setIsConnected(true);
      console.log('Socket connected successfully:', newSocket.id);
    });

    newSocket.on('disconnect', (reason) => {
      setIsConnected(false);
      console.log('Socket disconnected:', reason);
    });

    newSocket.on('connect_error', (error) => {
      console.error('Socket connection error details:', {
        message: error.message,
        description: error.description,
        context: error.context
      });
      setIsConnected(false);
    });

    newSocket.on('error', (error) => {
      console.error('Socket error:', error);
    });

    setSocket(newSocket);

    return () => {
      console.log('Cleaning up socket connection...');
      if (newSocket) {
        newSocket.removeAllListeners();
        newSocket.disconnect();
      }
      setSocket(null);
      setIsConnected(false);
    };
  }, [accessToken, user]);

  const value = {
    socket,
    isConnected,
    emit: (event, data) => {
      if (socket && isConnected) {
        console.log(`Emitting ${event}:`, data);
        socket.emit(event, data);
      } else {
        console.warn(`Cannot emit ${event}: socket not connected`);
      }
    },
    on: (event, callback) => {
      if (socket) {
        socket.on(event, callback);
      }
    },
    off: (event, callback) => {
      if (socket) {
        socket.off(event, callback);
      }
    }
  };

  return (
    <SocketContext.Provider value={value}>
      {children}
    </SocketContext.Provider>
  );
};