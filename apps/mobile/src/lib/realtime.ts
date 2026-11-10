import NetInfo from '@react-native-community/netinfo';
import { useEffect, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { api, queryClient } from './api';

let socket: Socket | null = null;

/** Change signals only (desktop ↔ mobile sync); data is re-fetched through the authorised API. */
export function connectRealtime() {
  if (socket) return;
  const c = api();
  socket = io(`${c.baseUrl}/realtime`, { auth: { token: c.getAccessToken() }, transports: ['websocket'] });
  socket.on('patient:changed', ({ patientId }: { patientId: string }) => queryClient.invalidateQueries({ queryKey: ['patient', patientId] }));
  socket.on('notification:new', () => queryClient.invalidateQueries({ queryKey: ['notifications'] }));
  socket.on('connect_error', () => {
    if (socket) socket.auth = { token: api().getAccessToken() };
  });
}

export function disconnectRealtime() {
  socket?.disconnect();
  socket = null;
}

export function usePatientRealtime(patientId?: string) {
  useEffect(() => {
    if (!patientId || !socket) return;
    const s = socket;
    const join = () => s.emit('patient:subscribe', { patientId });
    join();
    s.on('connect', join);
    return () => {
      s.off('connect', join);
      s.emit('patient:unsubscribe', { patientId });
    };
  }, [patientId]);
}

export function useOnline() {
  const [online, setOnline] = useState(true);
  useEffect(() => NetInfo.addEventListener((s) => setOnline(!!s.isConnected && s.isInternetReachable !== false)), []);
  return online;
}
