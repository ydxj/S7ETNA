import { io, type Socket } from 'socket.io-client';
import { useEffect, useState } from 'react';
import { api, queryClient } from './api';

let socket: Socket | null = null;

/** Connects to change-signals only; data is always re-fetched through the authorised REST API. */
export function connectRealtime() {
  const c = api();
  const token = c.getAccessToken();
  if (!token || socket) return;
  socket = io(`${c.baseUrl}/realtime`, { auth: { token }, transports: ['websocket'], reconnectionDelayMax: 10000 });
  socket.on('patient:changed', ({ patientId }: { patientId: string }) => {
    queryClient.invalidateQueries({ queryKey: ['patient', patientId] });
  });
  socket.on('notification:new', () => queryClient.invalidateQueries({ queryKey: ['notifications'] }));
  socket.on('connect_error', () => {
    // Token may have rotated — reconnect with the current one.
    if (socket) socket.auth = { token: api().getAccessToken() };
  });
}

export function disconnectRealtime() {
  socket?.disconnect();
  socket = null;
}

export function usePatientRealtime(patientId: string | undefined) {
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

export function useOnline(): boolean {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}
