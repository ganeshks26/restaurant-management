import { createContext, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react';
import { io } from 'socket.io-client';

import { env } from '@/config/env';
import { useAuth } from '@/features/auth/context/AuthContext';
import type { RestaurantOrder } from '@/features/orders/api/ordersApi';

type OrderEvent = {
  type: string;
  order: RestaurantOrder;
  receivedAt: number;
};

type RealtimeContextValue = {
  isConnected: boolean;
  lastOrderEvent: OrderEvent | null;
  lastMenuEventAt: number | null;
  clearLastOrderEvent: () => void;
};

const RealtimeContext = createContext<RealtimeContextValue | undefined>(undefined);

function socketUrl() {
  return env.apiBaseUrl.replace('/api', '');
}

export function RealtimeProvider({ children }: PropsWithChildren) {
  const { token } = useAuth();
  const [isConnected, setIsConnected] = useState(false);
  const [lastOrderEvent, setLastOrderEvent] = useState<OrderEvent | null>(null);
  const [lastMenuEventAt, setLastMenuEventAt] = useState<number | null>(null);

  useEffect(() => {
    if (!token) {
      setIsConnected(false);
      return;
    }

    const socket = io(socketUrl(), {
      transports: ['websocket', 'polling'],
      auth: { token },
    });

    socket.on('connect', () => setIsConnected(true));
    socket.on('disconnect', () => setIsConnected(false));

    function handleOrderEvent(type: string) {
      return (payload: { order?: RestaurantOrder }) => {
        if (!payload.order) {
          return;
        }

        setLastOrderEvent({ type, order: payload.order, receivedAt: Date.now() });
      };
    }

    socket.on('order:created', handleOrderEvent('order:created'));
    socket.on('order:updated', handleOrderEvent('order:updated'));
    socket.on('order:status', handleOrderEvent('order:status'));
    socket.on('order:ready', handleOrderEvent('order:ready'));
    socket.on('menu:updated', () => setLastMenuEventAt(Date.now()));

    return () => {
      socket.disconnect();
    };
  }, [token]);

  const value = useMemo<RealtimeContextValue>(
    () => ({ isConnected, lastOrderEvent, lastMenuEventAt, clearLastOrderEvent: () => setLastOrderEvent(null) }),
    [isConnected, lastMenuEventAt, lastOrderEvent],
  );

  return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>;
}

export function useRealtime() {
  const context = useContext(RealtimeContext);
  if (!context) {
    throw new Error('useRealtime must be used inside RealtimeProvider');
  }
  return context;
}
