import { useEffect, useState } from 'react';
import { Client } from '@stomp/stompjs';
import { replaceEqualDeep, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@/store/useAuthStore';
import type { OnlineMember } from '@/types/trip';

const itineraryEvents = new Set([
  'PLACE_ADDED', 'ITEM_UPDATED', 'ITEM_DELETED', 'ITEM_MOVED',
  'ITINERARY_REORDERED', 'ITINERARY_OPTIMIZED',
]);
const EMPTY_MEMBERS: OnlineMember[] = [];

export function useTripEvents(tripId: string) {
  const queries = useQueryClient();
  const token = useAuthStore(s => s.token);
  const [presence, setPresence] = useState<{tripId: string; members: OnlineMember[]} | null>(null);

  useEffect(() => {
    const credential = token ?? localStorage.getItem('accessToken');
    const useMocks = process.env.NODE_ENV === 'development' && process.env.NEXT_PUBLIC_ENABLE_MSW === 'true';
    if (!credential || !tripId || useMocks) return;
    let active = true;
    const session = crypto.randomUUID();
    const endpoint = '/api/trips/' + tripId + '/presence';
    const headers = { Authorization: 'Bearer ' + credential, 'X-Trip-Session': session };
    let timer: ReturnType<typeof setTimeout>;
    let connected = false;
    let generation = 0;
    const renew = async () => {
      const run = generation;
      try {
        const response = await fetch(endpoint, { method: 'POST', headers });
        if (!response.ok) throw new Error('Presence unavailable');
        const members: OnlineMember[] = await response.json();
        if (active && connected && generation === run) {
          setPresence(previous => replaceEqualDeep(previous, { tripId, members }));
        }
      } catch {
        if (active && generation === run) setPresence(null);
      } finally {
        if (active && connected && generation === run) timer = setTimeout(renew, 8000);
      }
    };
    const leave = () => {
      generation++;
      clearTimeout(timer);
      connected = false;
      void fetch(endpoint, { method: 'DELETE', headers, keepalive: true }).catch(() => {});
    };
    const onPageHide = (event: PageTransitionEvent) => {
      if (!event.persisted && connected) leave();
    };
    window.addEventListener('pagehide', onPageHide);
    const url = new URL('/ws/websocket', process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080');
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    const client = new Client({
      brokerURL: url.href,
      connectHeaders: { Authorization: 'Bearer ' + credential },
      reconnectDelay: 3000,
      onConnect: () => {
        if (!active) return;
        connected = true;
        client.subscribe('/topic/trips/' + tripId, message => {
          if (!active) return;
          const event = JSON.parse(message.body);
          if (String(event.tripId) !== tripId) return;
          if (!itineraryEvents.has(event.eventType)) return;
          void queries.invalidateQueries({ queryKey: ['itinerary', tripId] });
        });
        void queries.invalidateQueries({ queryKey: ['itinerary', tripId] });
        void renew();
      },
      onWebSocketClose: () => {
        if (active && connected) {
          leave();
          setPresence(null);
        }
      },
    });
    client.activate();
    return () => {
      active = false;
      window.removeEventListener('pagehide', onPageHide);
      if (connected) leave();
      void client.deactivate();
    };
  }, [tripId, token, queries]);
  return presence?.tripId === tripId ? presence.members : EMPTY_MEMBERS;
}
