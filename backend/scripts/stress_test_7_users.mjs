#!/usr/bin/env node
/**
 * Live Production 7-Member Stress Test Runner for Travel Planner
 *
 * Tests:
 * 1. TLS + CORS + wss:// Origin guard (accepts Vercel origin, rejects evil origin)
 * 2. 7 simultaneous members joining the same trip
 * 3. 7 simultaneous wss:// STOMP sessions + PRESENCE_UPDATED (7 online)
 * 4. Concurrent wave:
 *    - Members 1, 2, 3: drag-and-drop reorders (batch PUT /reorder + single PATCH /items/{id}/reorder)
 *    - Member 4: OSRM optimize (POST /optimize?dayNumber=1) while drag-and-drop runs
 *    - Member 5: text chat messages + PNG image upload (POST /messages/image)
 *    - Member 6: creates a poll + all 7 vote & switch votes concurrently
 *    - Member 7 (+ 1..6): updates budget, adds EQUAL & CUSTOM expenses, records a settlement
 * 5. 15-second keepalive heartbeat stability check (0 unexpected drops)
 * 6. Convergence verification: itinerary order, LWW versions, chat, poll (7 unique voters), balances sum to 0
 * 7. Clean teardown: closes all wss:// sessions and deletes the test trip
 *
 * Usage:
 *   node backend/scripts/stress_test_7_users.mjs
 *   API_BASE_URL=https://... FRONTEND_ORIGIN=https://... node backend/scripts/stress_test_7_users.mjs
 */

import tls from 'node:tls';
import crypto from 'node:crypto';
import net from 'node:net';

const API_BASE = (
  process.env.API_BASE_URL || 'https://travel-planner-backend-staging-ngh2.onrender.com'
).replace(/\/+$/, '');
const FRONTEND_ORIGIN = (
  process.env.FRONTEND_ORIGIN || 'https://travel-planner-six-neon.vercel.app'
).replace(/\/+$/, '');
const EVIL_ORIGIN = 'https://attacker.evil.com';
const MEMBER_COUNT = 7;
const PASSWORD = process.env.STRESS_TEST_PASSWORD || 'StressTest@2026!';
const KEEP_ALIVE_MS = Number(process.env.STRESS_KEEPALIVE_MS || 15_000);
const RUN_TAG = `${Date.now().toString(36)}`;

// Valid 1x1 teal PNG (68 bytes)
const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkWPjfDwAEfQHz0qJ9/wAAAABJRU5ErkJggg==';

const report = {
  timestamp: new Date().toISOString(),
  apiBase: API_BASE,
  frontendOrigin: FRONTEND_ORIGIN,
  securityChecks: {},
  tripId: null,
  members: [],
  metrics: {
    httpRequests: 0,
    httpFailures: [],
    reordersOk: 0,
    reordersFailed: 0,
    optimizeStatus: null,
    optimizeRoutingSource: null,
    optimizeDurationMs: null,
    optimizeHasSyncVersionHeader: false,
    chatTextSent: 0,
    chatImageStatus: null,
    chatImageNote: null,
    pollCreated: false,
    pollVotesOk: 0,
    pollVotesFailed: 0,
    expensesCreated: 0,
    settlementStatus: null,
    wsConnectedCount: 0,
    wsUnexpectedDrops: 0,
    wsPresenceMax: 0,
    wsEventsPerMember: [],
    wsSawSyncVersionField: false,
  },
  verification: {},
  teardown: {},
};

function log(section, message, data) {
  const prefix = `[${new Date().toISOString().slice(11, 23)}] [${section}]`;
  if (data !== undefined) {
    console.log(`${prefix} ${message}`, typeof data === 'string' ? data : JSON.stringify(data));
  } else {
    console.log(`${prefix} ${message}`);
  }
}

async function apiRequest(path, { method = 'GET', token, body, origin = FRONTEND_ORIGIN, isFormData = false, timeoutMs = 45_000 } = {}) {
  const url = `${API_BASE}${path}`;
  const headers = { Origin: origin, Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined && !isFormData) {
    headers['Content-Type'] = 'application/json';
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  report.metrics.httpRequests += 1;
  const started = Date.now();
  try {
    const res = await fetch(url, {
      method,
      headers,
      body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body),
      signal: controller.signal,
    });
    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    return {
      ok: res.ok,
      status: res.status,
      headers: res.headers,
      json,
      text,
      ms: Date.now() - started,
    };
  } catch (err) {
    report.metrics.httpFailures.push({ method, path, error: String(err?.message || err) });
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

// ============================================================================
// Minimal RFC 6455 TLS/TCP WebSocket + STOMP 1.2 Client (zero dependencies)
// ============================================================================
function encodeWsFrame(payload, opcode = 0x1) {
  const data = Buffer.isBuffer(payload) ? payload : Buffer.from(payload, 'utf8');
  const len = data.length;
  const maskKey = crypto.randomBytes(4);
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | opcode;
    header[1] = 0x80 | len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 0x80 | 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 0x80 | 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  const masked = Buffer.alloc(len);
  for (let i = 0; i < len; i++) {
    masked[i] = data[i] ^ maskKey[i & 3];
  }
  return Buffer.concat([header, maskKey, masked]);
}

function connectRawWebSocket(wsUrl, { origin, timeoutMs = 15_000 } = {}) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(wsUrl);
    const isSecure = parsed.protocol === 'wss:';
    const port = Number(parsed.port || (isSecure ? 443 : 80));
    const host = parsed.hostname;
    const hostHeader = parsed.port ? `${host}:${parsed.port}` : host;
    const key = crypto.randomBytes(16).toString('base64');
    const path = `${parsed.pathname}${parsed.search}`;

    const socket = isSecure
      ? tls.connect({ host, port, servername: host, rejectUnauthorized: true })
      : net.connect({ host, port });

    let handshakeDone = false;
    let rawBuf = Buffer.alloc(0);
    let closedIntentionally = false;
    let fragChunks = [];
    let fragOpcode = null;

    const handlers = {
      message: [],
      close: [],
      error: [],
    };

    const timer = setTimeout(() => {
      if (!handshakeDone) {
        socket.destroy();
        reject(new Error(`WS handshake timeout after ${timeoutMs}ms`));
      }
    }, timeoutMs);

    const api = {
      statusCode: null,
      responseHeaders: '',
      isOpen: () => handshakeDone && !socket.destroyed,
      sendText: (text) => {
        if (!socket.destroyed) socket.write(encodeWsFrame(text, 0x1));
      },
      sendPing: () => {
        if (!socket.destroyed) socket.write(encodeWsFrame(Buffer.alloc(0), 0x9));
      },
      close: () => {
        closedIntentionally = true;
        if (!socket.destroyed) {
          try {
            socket.write(encodeWsFrame(Buffer.alloc(0), 0x8));
          } catch {}
          socket.end();
        }
      },
      on: (evt, fn) => {
        if (handlers[evt]) handlers[evt].push(fn);
      },
      wasIntentionalClose: () => closedIntentionally,
    };

    function parseFrames() {
      while (rawBuf.length >= 2) {
        const b0 = rawBuf[0];
        const b1 = rawBuf[1];
        const fin = (b0 & 0x80) !== 0;
        const opcode = b0 & 0x0f;
        const masked = (b1 & 0x80) !== 0;
        let len = b1 & 0x7f;
        let offset = 2;

        if (len === 126) {
          if (rawBuf.length < 4) return;
          len = rawBuf.readUInt16BE(2);
          offset = 4;
        } else if (len === 127) {
          if (rawBuf.length < 10) return;
          len = Number(rawBuf.readBigUInt64BE(2));
          offset = 10;
        }

        const maskLen = masked ? 4 : 0;
        if (rawBuf.length < offset + maskLen + len) return;

        let payload = rawBuf.subarray(offset + maskLen, offset + maskLen + len);
        if (masked) {
          const mask = rawBuf.subarray(offset, offset + 4);
          const unmasked = Buffer.alloc(len);
          for (let i = 0; i < len; i++) unmasked[i] = payload[i] ^ mask[i & 3];
          payload = unmasked;
        } else {
          payload = Buffer.from(payload);
        }
        rawBuf = rawBuf.subarray(offset + maskLen + len);

        if (opcode === 0x8) {
          // Close frame
          const code = payload.length >= 2 ? payload.readUInt16BE(0) : null;
          socket.destroy();
          handlers.close.forEach((fn) => fn({ code, intentional: closedIntentionally }));
          return;
        }
        if (opcode === 0x9) {
          // Ping -> Pong
          if (!socket.destroyed) socket.write(encodeWsFrame(payload, 0xa));
          continue;
        }
        if (opcode === 0xa) {
          // Pong
          continue;
        }
        if (opcode === 0x0) {
          fragChunks.push(payload);
          if (fin) {
            const full = Buffer.concat(fragChunks);
            fragChunks = [];
            if (fragOpcode === 0x1) {
              const text = full.toString('utf8');
              handlers.message.forEach((fn) => fn(text));
            }
            fragOpcode = null;
          }
          continue;
        }
        if (opcode === 0x1 || opcode === 0x2) {
          if (fin) {
            if (opcode === 0x1) {
              const text = payload.toString('utf8');
              handlers.message.forEach((fn) => fn(text));
            }
          } else {
            fragOpcode = opcode;
            fragChunks = [payload];
          }
        }
      }
    }

    socket.on('connect', () => {
      const reqLines = [
        `GET ${path} HTTP/1.1`,
        `Host: ${hostHeader}`,
        'Upgrade: websocket',
        'Connection: Upgrade',
        `Sec-WebSocket-Key: ${key}`,
        'Sec-WebSocket-Version: 13',
      ];
      if (origin) reqLines.push(`Origin: ${origin}`);
      reqLines.push('', '');
      socket.write(reqLines.join('\r\n'));
    });

    socket.on('data', (chunk) => {
      rawBuf = Buffer.concat([rawBuf, chunk]);
      if (!handshakeDone) {
        const sep = rawBuf.indexOf('\r\n\r\n');
        if (sep === -1) return;
        const headerText = rawBuf.subarray(0, sep).toString('utf8');
        rawBuf = rawBuf.subarray(sep + 4);
        const firstLine = headerText.split('\r\n')[0] || '';
        const match = firstLine.match(/HTTP\/1\.\d\s+(\d+)/);
        const statusCode = match ? Number(match[1]) : 0;
        api.statusCode = statusCode;
        api.responseHeaders = headerText;
        clearTimeout(timer);
        if (statusCode === 101) {
          handshakeDone = true;
          resolve(api);
          if (rawBuf.length > 0) parseFrames();
        } else {
          socket.destroy();
          const err = new Error(`WebSocket handshake rejected with HTTP ${statusCode}: ${firstLine}`);
          err.statusCode = statusCode;
          reject(err);
        }
        return;
      }
      parseFrames();
    });

    socket.on('error', (err) => {
      clearTimeout(timer);
      if (!handshakeDone) {
        reject(err);
      } else {
        handlers.error.forEach((fn) => fn(err));
      }
    });

    socket.on('close', () => {
      clearTimeout(timer);
      if (handshakeDone) {
        handlers.close.forEach((fn) => fn({ code: null, intentional: closedIntentionally }));
      }
    });
  });
}

function buildStompFrame(command, headers = {}, body = '') {
  let out = `${command}\n`;
  for (const [k, v] of Object.entries(headers)) {
    out += `${k}:${v}\n`;
  }
  out += `\n${body}\0`;
  return out;
}

function parseStompFrames(chunk, state) {
  state.buffer += chunk;
  const frames = [];
  while (true) {
    // Strip leading heartbeat newlines
    state.buffer = state.buffer.replace(/^\r?\n+/, '');
    if (!state.buffer) break;
    const nulIdx = state.buffer.indexOf('\0');
    if (nulIdx === -1) break;
    const rawFrame = state.buffer.slice(0, nulIdx);
    state.buffer = state.buffer.slice(nulIdx + 1);

    const lines = rawFrame.split(/\r?\n/);
    const command = lines[0]?.trim();
    if (!command) continue;
    const headers = {};
    let idx = 1;
    while (idx < lines.length && lines[idx] !== '') {
      const colon = lines[idx].indexOf(':');
      if (colon > 0) {
        headers[lines[idx].slice(0, colon)] = lines[idx].slice(colon + 1);
      }
      idx++;
    }
    const body = lines.slice(idx + 1).join('\n');
    frames.push({ command, headers, body });
  }
  return frames;
}

async function createStompSession({ wsUrl, origin, token, tripId, memberLabel }) {
  const ws = await connectRawWebSocket(wsUrl, { origin, timeoutMs: 20_000 });
  const parserState = { buffer: '' };
  const events = [];
  let dropped = false;
  let closeReason = null;
  let heartbeatTimer = null;

  const connected = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${memberLabel}: STOMP CONNECTED timeout`)), 15_000);
    ws.on('message', (text) => {
      const frames = parseStompFrames(text, parserState);
      for (const frame of frames) {
        if (frame.command === 'CONNECTED') {
          clearTimeout(timer);
          resolve(frame);
        } else if (frame.command === 'ERROR') {
          clearTimeout(timer);
          reject(new Error(`${memberLabel}: STOMP ERROR ${frame.headers.message || frame.body}`));
        } else if (frame.command === 'MESSAGE' && frame.body) {
          try {
            const parsed = JSON.parse(frame.body);
            events.push(parsed);
            if (parsed.version !== undefined && parsed.version !== null) {
              report.metrics.wsSawSyncVersionField = true;
            }
            if (parsed.eventType === 'PRESENCE_UPDATED' && Array.isArray(parsed.payload)) {
              report.metrics.wsPresenceMax = Math.max(report.metrics.wsPresenceMax, parsed.payload.length);
            }
          } catch {}
        }
      }
    });
    ws.on('close', (info) => {
      clearTimeout(timer);
      if (!info.intentional) {
        dropped = true;
        closeReason = `closed code=${info.code}`;
      }
    });
    ws.on('error', (err) => {
      clearTimeout(timer);
      dropped = true;
      closeReason = err.message;
    });

    ws.sendText(
      buildStompFrame('CONNECT', {
        'accept-version': '1.2,1.1,1.0',
        'heart-beat': '10000,10000',
        Authorization: `Bearer ${token}`,
      })
    );
  });

  // Send STOMP heartbeat newline every 10s
  heartbeatTimer = setInterval(() => {
    if (ws.isOpen()) ws.sendText('\n');
  }, 10_000);

  ws.sendText(
    buildStompFrame('SUBSCRIBE', {
      id: `sub-${memberLabel}`,
      destination: `/topic/trips/${tripId}`,
    })
  );

  return {
    memberLabel,
    connectedHeaders: connected.headers,
    events,
    isOpen: () => ws.isOpen(),
    wasDropped: () => dropped,
    closeReason: () => closeReason,
    close: () => {
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      try {
        if (ws.isOpen()) {
          ws.sendText(buildStompFrame('DISCONNECT', { receipt: 'bye' }));
        }
      } catch {}
      ws.close();
    },
  };
}

function toWssUrl(apiBase) {
  return apiBase.replace(/^https:\/\//i, 'wss://').replace(/^http:\/\//i, 'ws://') + '/ws/websocket';
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitFor(predicate, timeoutMs, label) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return true;
    await sleep(150);
  }
  log('WAIT', `Timed out waiting for: ${label}`);
  return false;
}

function dayOrderKey(items, dayNum) {
  return items
    .filter((i) => Number(i.dayNumber) === dayNum)
    .sort((a, b) => Number(a.orderIndex ?? a.positionIndex ?? 0) - Number(b.orderIndex ?? b.positionIndex ?? 0) || Number(a.itemId) - Number(b.itemId))
    .map((i) => Number(i.itemId));
}

function hasDuplicateOrder(items, dayNum) {
  const dayItems = items.filter((i) => Number(i.dayNumber) === dayNum);
  const positions = dayItems.map((i) => Number(i.orderIndex ?? i.positionIndex ?? 0));
  return new Set(positions).size !== positions.length;
}

function reconstructItineraryFromEvents(events, initialItems) {
  let state = [...initialItems];
  let maxVersion = 0;

  for (const evt of events) {
    if (!evt || !evt.eventType) continue;
    const isItinerary = [
      'PLACE_ADDED',
      'ITEM_UPDATED',
      'ITEM_MOVED',
      'ITEM_DELETED',
      'ITINERARY_REORDERED',
      'ITINERARY_OPTIMIZED',
    ].includes(evt.eventType);
    if (!isItinerary) continue;

    if (typeof evt.version === 'number' && evt.version > 0) {
      if (evt.version < maxVersion) continue;
      maxVersion = evt.version;
    }

    if (evt.eventType === 'ITINERARY_REORDERED' && Array.isArray(evt.payload)) {
      state = evt.payload.map((i) => ({ ...i }));
    } else if (evt.eventType === 'ITINERARY_OPTIMIZED' && evt.payload && Array.isArray(evt.payload.orderedItems)) {
      const targetDay = evt.payload.orderedItems[0]?.dayNumber ?? 1;
      const others = state.filter((i) => Number(i.dayNumber) !== Number(targetDay));
      const updated = evt.payload.orderedItems.map((i, idx) => ({
        ...i,
        dayNumber: targetDay,
        orderIndex: idx + 1,
        positionIndex: idx + 1,
      }));
      state = [...others, ...updated];
    } else if (evt.eventType === 'ITEM_MOVED' && evt.payload && evt.payload.itemId) {
      const moved = evt.payload;
      state = state.map((i) => (Number(i.itemId) === Number(moved.itemId) ? { ...i, ...moved } : i));
    } else if (evt.eventType === 'PLACE_ADDED' && evt.payload && evt.payload.itemId) {
      state = [...state.filter((i) => Number(i.itemId) !== Number(evt.payload.itemId)), evt.payload];
    } else if (evt.eventType === 'ITEM_DELETED') {
      const id = typeof evt.payload === 'number' ? evt.payload : evt.payload?.itemId;
      state = state.filter((i) => Number(i.itemId) !== Number(id));
    }
  }
  return state;
}

// ============================================================================
// Main stress test flow
// ============================================================================
async function main() {
  const wsUrl = toWssUrl(API_BASE);
  log('INIT', `API=${API_BASE} | WSS=${wsUrl} | ORIGIN=${FRONTEND_ORIGIN}`);

  // Phase 1: Warm-up & Security checks
  log('PHASE 1', 'Warming up Render & checking CORS + wss:// origin guard...');
  let warmedUp = false;
  for (let attempt = 1; attempt <= 6; attempt++) {
    try {
      const dest = await apiRequest('/api/v1/destinations', { timeoutMs: 25_000 });
      if (dest.status === 200) {
        warmedUp = true;
        report.securityChecks.warmUp = { status: 200, attempts: attempt, ms: dest.ms };
        log('PHASE 1', `Render ready in attempt ${attempt} (${dest.ms}ms)`);
        break;
      }
      log('PHASE 1', `Warm-up attempt ${attempt} returned ${dest.status}`);
    } catch (err) {
      log('PHASE 1', `Warm-up attempt ${attempt} failed: ${err.message}`);
    }
    await sleep(5000);
  }
  if (!warmedUp) throw new Error('Render did not respond 200 on /api/v1/destinations during warm-up');

  const wsInfo = await apiRequest('/ws/info', { origin: FRONTEND_ORIGIN });
  const wsInfoAcao = wsInfo.headers.get('access-control-allow-origin');
  const exposedHeaders = wsInfo.headers.get('access-control-expose-headers');
  report.securityChecks.wsInfo = {
    status: wsInfo.status,
    allowOrigin: wsInfoAcao,
    allowCredentials: wsInfo.headers.get('access-control-allow-credentials'),
    exposedHeaders,
  };
  log('PHASE 1', 'GET /ws/info', report.securityChecks.wsInfo);

  // Test unauthorized origin on wss:// handshake
  try {
    const evilWs = await connectRawWebSocket(wsUrl, { origin: EVIL_ORIGIN, timeoutMs: 10_000 });
    evilWs.close();
    report.securityChecks.evilOriginRejected = { pass: false, statusCode: 101 };
    log('SECURITY', 'FAIL: evil origin was accepted at wss:// handshake!');
  } catch (err) {
    report.securityChecks.evilOriginRejected = {
      pass: err.statusCode === 403 || err.statusCode === 401,
      statusCode: err.statusCode ?? null,
      message: err.message,
    };
    log('SECURITY', 'Evil origin wss:// check', report.securityChecks.evilOriginRejected);
  }

  // Test valid Vercel origin on wss:// handshake
  try {
    const goodWs = await connectRawWebSocket(wsUrl, { origin: FRONTEND_ORIGIN, timeoutMs: 10_000 });
    report.securityChecks.vercelOriginAccepted = { pass: true, statusCode: goodWs.statusCode };
    goodWs.close();
    log('SECURITY', 'Vercel origin wss:// handshake OK (101)');
  } catch (err) {
    report.securityChecks.vercelOriginAccepted = { pass: false, statusCode: err.statusCode ?? null, message: err.message };
    log('SECURITY', 'FAIL: Vercel origin rejected', report.securityChecks.vercelOriginAccepted);
    throw err;
  }

  // Phase 2: Provision 7 members & trip
  let tripId = null;
  let ownerToken = null;
  const sessions = [];

  try {
    log('PHASE 2', 'Provisioning 7 member accounts...');
    const users = [];
    for (let i = 1; i <= MEMBER_COUNT; i++) {
      const email = `stress7_u${i}_${RUN_TAG}@travelplanner.test`;
      const username = `StressUser${i}`;
      const reg = await apiRequest('/auth/register', {
        method: 'POST',
        body: { email, username, password: PASSWORD },
      });
      if (!reg.ok && reg.status !== 200 && reg.status !== 201) {
        throw new Error(`Register failed for ${email}: HTTP ${reg.status} ${reg.text}`);
      }
      let token = reg.json?.token || reg.json?.accessToken;
      let userId = reg.json?.userId ?? reg.json?.id ?? null;
      if (!token) {
        const login = await apiRequest('/auth/login', {
          method: 'POST',
          body: { email, password: PASSWORD },
        });
        if (!login.ok) throw new Error(`Login failed for ${email}: HTTP ${login.status} ${login.text}`);
        token = login.json?.token || login.json?.accessToken;
        userId = login.json?.userId ?? login.json?.id ?? null;
      }
      users.push({ index: i, email, username, token, userId });
    }
    ownerToken = users[0].token;
    report.members = users.map((u) => ({ index: u.index, email: u.email, userId: u.userId }));
    log('PHASE 2', `All ${users.length} accounts registered & authenticated`);

    // Pick a destination & 6 real places
    const destRes = await apiRequest('/api/v1/destinations');
    const dests = Array.isArray(destRes.json) ? destRes.json : destRes.json?.content || [];
    const provinceCode = dests.find((d) => d.provinceCode === '48')?.provinceCode || dests[0]?.provinceCode || '48';

    const placesRes = await apiRequest(`/api/v1/places?page=0&size=10&destinationId=${provinceCode}`);
    const places = Array.isArray(placesRes.json) ? placesRes.json : placesRes.json?.content || [];
    const validPlaces = places.filter((p) => p.latitude != null && p.longitude != null).slice(0, 6);
    if (validPlaces.length < 4) throw new Error(`Not enough places with coordinates (got ${validPlaces.length})`);

    // Create 3-day trip
    const tripRes = await apiRequest('/api/v1/trips', {
      method: 'POST',
      token: ownerToken,
      body: {
        name: `StressTest-7Users-${RUN_TAG}`,
        description: 'Automated 7-member concurrency & LWW verification trip',
        destinationId: provinceCode,
        startDate: '2026-12-25',
        endDate: '2026-12-27',
        budget: 5000000,
      },
    });
    if (!tripRes.ok) throw new Error(`Create trip failed: HTTP ${tripRes.status} ${tripRes.text}`);
    tripId = tripRes.json.tripId ?? tripRes.json.id;
    report.tripId = tripId;
    log('PHASE 2', `Created tripId=${tripId} (province=${provinceCode}, places=${validPlaces.length})`);

    // Add places (4 in Day 1, remaining in Day 2)
    const initialItems = [];
    for (let i = 0; i < validPlaces.length; i++) {
      const p = validPlaces[i];
      const dayNumber = i < 4 ? 1 : 2;
      const addRes = await apiRequest(`/api/v1/trips/${tripId}/itinerary/items`, {
        method: 'POST',
        token: ownerToken,
        body: { placeId: p.placeId ?? p.id, dayNumber },
      });
      if (!addRes.ok) throw new Error(`Add place failed: HTTP ${addRes.status} ${addRes.text}`);
      initialItems.push(addRes.json);
    }

    // Generate invite token and have Members 2..7 join simultaneously
    const inviteRes = await apiRequest(`/api/v1/trips/${tripId}/invite`, {
      method: 'POST',
      token: ownerToken,
    });
    if (!inviteRes.ok) throw new Error(`Create invite failed: HTTP ${inviteRes.status} ${inviteRes.text}`);
    const inviteToken = inviteRes.json?.token || inviteRes.json?.inviteToken || new URL(inviteRes.json?.inviteUrl || 'https://x?token=').searchParams.get('token');
    if (!inviteToken) throw new Error(`Missing invite token in response: ${inviteRes.text}`);

    const joinResults = await Promise.all(
      users.slice(1).map((u) =>
        apiRequest('/api/v1/trips/join', {
          method: 'POST',
          token: u.token,
          body: { token: inviteToken },
        })
      )
    );
    const failedJoins = joinResults.filter((r) => !r.ok);
    if (failedJoins.length > 0) {
      throw new Error(`Some members failed to join: ${JSON.stringify(failedJoins.map((r) => ({ s: r.status, b: r.text })))}`);
    }
    // Resolve userIds from collaborators list
    const collabRes = await apiRequest(`/api/v1/trips/${tripId}/collaborators`, { token: ownerToken });
    const collaborators = Array.isArray(collabRes.json) ? collabRes.json : [];
    for (const u of users) {
      const matched = collaborators.find((c) => c.email === u.email);
      if (matched) u.userId = matched.userId;
    }
    log('PHASE 2', `All 7 members active in trip ${tripId} (collaborators=${collaborators.length})`);

    // Phase 3: Open 7 simultaneous wss:// STOMP sessions
    log('PHASE 3', 'Opening 7 simultaneous wss:// STOMP sessions...');
    const createdSessions = await Promise.all(
      users.map((u) =>
        createStompSession({
          wsUrl,
          origin: FRONTEND_ORIGIN,
          token: u.token,
          tripId,
          memberLabel: `U${u.index}`,
        })
      )
    );
    sessions.push(...createdSessions);
    report.metrics.wsConnectedCount = sessions.filter((s) => s.isOpen()).length;

    await waitFor(() => report.metrics.wsPresenceMax >= MEMBER_COUNT, 10_000, 'PRESENCE_UPDATED == 7');
    log('PHASE 3', `Connected=${report.metrics.wsConnectedCount}/7, maxPresence=${report.metrics.wsPresenceMax}`);

    // Clear initial join/presence events to inspect stress wave cleanly
    const baselineItems = [...initialItems];
    sessions.forEach((s) => { s.events.length = 0; });

    // Phase 4: Simultaneous 7-member stress wave!
    log('PHASE 4', 'Launching simultaneous 7-member stress wave...');
    const day1Ids = baselineItems.filter((i) => i.dayNumber === 1).map((i) => i.itemId);
    const day2Ids = baselineItems.filter((i) => i.dayNumber === 2).map((i) => i.itemId);

    // Pre-create 1 poll by Member 6 so all 7 can vote concurrently during the wave
    const pollCreateRes = await apiRequest(`/api/v1/trips/${tripId}/polls`, {
      method: 'POST',
      token: users[5].token,
      body: { question: `Ăn tối ở đâu? (${RUN_TAG})`, options: ['Hải sản Mỹ Khê', 'Bánh tráng cuốn', 'Chợ đêm Sơn Trà'] },
    });
    if (!pollCreateRes.ok) throw new Error(`Create poll failed: HTTP ${pollCreateRes.status} ${pollCreateRes.text}`);
    report.metrics.pollCreated = true;
    const pollId = pollCreateRes.json.pollId;
    const optionIds = pollCreateRes.json.options.map((o) => o.optionId);

    const waveTasks = [];

    // Members 1, 2, 3: 3 waves of concurrent drag-and-drop reorders
    for (let mIdx = 0; mIdx < 3; mIdx++) {
      waveTasks.push((async () => {
        for (let w = 0; w < 3; w++) {
          const rotated = [...day1Ids.slice((mIdx + w) % day1Ids.length), ...day1Ids.slice(0, (mIdx + w) % day1Ids.length)];
          if (w === 1 && mIdx === 2) {
            // Mix in single-item PATCH reorder
            const singleRes = await apiRequest(`/api/v1/trips/${tripId}/itinerary/items/${rotated[0]}/reorder`, {
              method: 'PATCH',
              token: users[mIdx].token,
              body: {
                targetDayNumber: 1,
                prevItemId: rotated[1],
                nextItemId: rotated[2] ?? null,
                clientTimestamp: Date.now(),
              },
            });
            if (singleRes.ok) report.metrics.reordersOk++;
            else report.metrics.reordersFailed++;
          } else {
            const batchEntries = rotated.map((id, idx) => ({
              itemId: id,
              dayNumber: 1,
              orderIndex: idx + 1,
              clientTimestamp: Date.now(),
            }));
            const r = await apiRequest(`/api/v1/trips/${tripId}/itinerary/reorder`, {
              method: 'PUT',
              token: users[mIdx].token,
              body: { items: batchEntries },
            });
            if (r.ok) {
              report.metrics.reordersOk++;
              if (r.headers.get('x-trip-sync-version')) {
                report.metrics.optimizeHasSyncVersionHeader = true;
              }
            } else {
              report.metrics.reordersFailed++;
              log('REORDER_ERR', `U${mIdx + 1} w=${w}: HTTP ${r.status} ${r.text}`);
            }
          }
          await sleep(60);
        }
      })());
    }

    // Member 4: OSRM optimize Day 1 concurrently!
    waveTasks.push((async () => {
      const optStart = Date.now();
      const optRes = await apiRequest(`/api/v1/trips/${tripId}/optimize?dayNumber=1`, {
        method: 'POST',
        token: users[3].token,
      });
      report.metrics.optimizeStatus = optRes.status;
      report.metrics.optimizeDurationMs = Date.now() - optStart;
      report.metrics.optimizeRoutingSource = optRes.json?.routingSource ?? null;
      if (optRes.headers.get('x-trip-sync-version')) {
        report.metrics.optimizeHasSyncVersionHeader = true;
      }
      log('PHASE 4', `OSRM optimize returned HTTP ${optRes.status} (${report.metrics.optimizeDurationMs}ms, source=${report.metrics.optimizeRoutingSource})`);
    })());

    // Member 5: 3 text messages + 1 PNG image upload
    waveTasks.push((async () => {
      for (let t = 1; t <= 3; t++) {
        const msgRes = await apiRequest(`/api/v1/trips/${tripId}/messages`, {
          method: 'POST',
          token: users[4].token,
          body: { content: `Stress test tin nhắn #${t} (${RUN_TAG})`, messageType: 'TEXT' },
        });
        if (msgRes.ok) report.metrics.chatTextSent++;
        else log('CHAT_ERR', `Text #${t}: HTTP ${msgRes.status} ${msgRes.text}`);
      }
      const form = new FormData();
      const pngBytes = Buffer.from(TINY_PNG_BASE64, 'base64');
      form.append('file', new Blob([pngBytes], { type: 'image/png' }), 'stress-test.png');
      const imgRes = await apiRequest(`/api/v1/trips/${tripId}/messages/image`, {
        method: 'POST',
        token: users[4].token,
        body: form,
        isFormData: true,
        timeoutMs: 30_000,
      });
      report.metrics.chatImageStatus = imgRes.status;
      report.metrics.chatImageNote = imgRes.ok ? 'uploaded_ok' : (imgRes.json?.message || imgRes.text.slice(0, 200));
      log('PHASE 4', `Chat image upload: HTTP ${imgRes.status} (${report.metrics.chatImageNote})`);
    })());

    // All 7 members vote & switch votes concurrently
    for (let uIdx = 0; uIdx < MEMBER_COUNT; uIdx++) {
      waveTasks.push((async () => {
        const firstOpt = optionIds[uIdx % optionIds.length];
        const secondOpt = optionIds[(uIdx + 1) % optionIds.length];
        const v1 = await apiRequest(`/api/v1/trips/${tripId}/polls/${pollId}/vote`, {
          method: 'POST',
          token: users[uIdx].token,
          body: { optionId: firstOpt },
        });
        if (v1.ok) report.metrics.pollVotesOk++;
        else report.metrics.pollVotesFailed++;

        const v2 = await apiRequest(`/api/v1/trips/${tripId}/polls/${pollId}/vote`, {
          method: 'POST',
          token: users[uIdx].token,
          body: { optionId: secondOpt },
        });
        if (v2.ok) report.metrics.pollVotesOk++;
        else report.metrics.pollVotesFailed++;
      })());
    }

    // Budget + EQUAL & CUSTOM expenses + settlement
    waveTasks.push((async () => {
      await apiRequest(`/api/v1/trips/${tripId}/budget`, {
        method: 'PATCH',
        token: users[6].token,
        body: { budget: 7000000 },
      });

      const expEqual = await apiRequest(`/api/v1/trips/${tripId}/expenses`, {
        method: 'POST',
        token: users[6].token,
        body: {
          title: 'Ăn trưa nhóm (EQUAL)',
          category: 'FOOD',
          amount: 700000,
          splitMethod: 'EQUAL',
          paidByUserId: users[6].userId,
        },
      });
      if (expEqual.ok) report.metrics.expensesCreated++;
      else log('EXPENSE_ERR', `EQUAL: HTTP ${expEqual.status} ${expEqual.text}`);

      const customRes = await apiRequest(`/api/v1/trips/${tripId}/expenses`, {
        method: 'POST',
        token: users[0].token,
        body: {
          title: 'Thuê xe máy (CUSTOM)',
          category: 'TRANSPORT',
          amount: 350000,
          splitMethod: 'CUSTOM',
          paidByUserId: users[0].userId,
          splits: users.map((u) => ({ userId: u.userId, splitAmount: 50000 })),
        },
      });
      if (customRes.ok) report.metrics.expensesCreated++;
      else log('EXPENSE_ERR', `CUSTOM: HTTP ${customRes.status} ${customRes.text}`);

      const settleRes = await apiRequest(`/api/v1/trips/${tripId}/settlements`, {
        method: 'POST',
        token: users[1].token,
        body: {
          fromUserId: users[1].userId,
          toUserId: users[6].userId,
          amount: 50000,
        },
      });
      report.metrics.settlementStatus = settleRes.status;
    })());

    // Wait for entire simultaneous stress wave to finish
    await Promise.all(waveTasks);
    log('PHASE 4', 'Stress wave completed!');

    // Phase 5: Keepalive heartbeat check & convergence verification
    log('PHASE 5', `Holding all 7 wss:// sessions open for ${KEEP_ALIVE_MS / 1000}s heartbeat check...`);
    await sleep(KEEP_ALIVE_MS);

    report.metrics.wsUnexpectedDrops = sessions.filter((s) => s.wasDropped() || !s.isOpen()).length;
    report.metrics.wsEventsPerMember = sessions.map((s) => ({
      member: s.memberLabel,
      total: s.events.length,
      nonPresence: s.events.filter((e) => e.eventType !== 'PRESENCE_UPDATED').length,
      open: s.isOpen(),
      dropped: s.wasDropped(),
      closeReason: s.closeReason(),
    }));

    // Fetch authoritative DB state
    const [finalItinRes, finalMsgRes, finalPollRes, finalBalRes, finalExpRes] = await Promise.all([
      apiRequest(`/api/v1/trips/${tripId}/itinerary`, { token: ownerToken }),
      apiRequest(`/api/v1/trips/${tripId}/messages?page=0&size=50`, { token: ownerToken }),
      apiRequest(`/api/v1/trips/${tripId}/polls`, { token: ownerToken }),
      apiRequest(`/api/v1/trips/${tripId}/balances`, { token: ownerToken }),
      apiRequest(`/api/v1/trips/${tripId}/expenses`, { token: ownerToken }),
    ]);

    const finalItin = Array.isArray(finalItinRes.json) ? finalItinRes.json : [];
    const dbDay1Order = dayOrderKey(finalItin, 1);
    const dbDay2Order = dayOrderKey(finalItin, 2);
    const dupDay1 = hasDuplicateOrder(finalItin, 1);
    const dupDay2 = hasDuplicateOrder(finalItin, 2);

    const clientConvergence = sessions.map((s) => {
      const rebuilt = reconstructItineraryFromEvents(s.events, baselineItems);
      const day1 = dayOrderKey(rebuilt, 1);
      return {
        member: s.memberLabel,
        day1Order: day1,
        matchesDb: JSON.stringify(day1) === JSON.stringify(dbDay1Order),
      };
    });

    const messagesList = Array.isArray(finalMsgRes.json) ? finalMsgRes.json : finalMsgRes.json?.content || [];
    const pollsList = Array.isArray(finalPollRes.json) ? finalPollRes.json : [];
    const finalPoll = pollsList.find((p) => Number(p.pollId) === Number(pollId));
    const memberBalances = finalBalRes.json?.memberBalances || [];
    const netBalanceSum = memberBalances.reduce((acc, m) => acc + Number(m.netBalance ?? 0), 0);

    report.verification = {
      dbDay1Order,
      dbDay2Order,
      duplicatePositionDay1: dupDay1,
      duplicatePositionDay2: dupDay2,
      allClientsMatchDbOrder: clientConvergence.every((c) => c.matchesDb),
      clientConvergence,
      day2IdsCount: day2Ids.length,
      messagesPersistedCount: messagesList.length,
      pollTotalVotes: finalPoll?.totalVotes ?? null,
      pollUniqueVoters: finalPoll
        ? new Set(finalPoll.options.flatMap((o) => o.voterIds || [])).size
        : null,
      expensesCount: Array.isArray(finalExpRes.json) ? finalExpRes.json.length : null,
      netBalanceSum,
    };

    log('VERIFY', 'Convergence & integrity report', report.verification);
  } finally {
    log('TEARDOWN', 'Closing all wss:// connections & deleting test trip...');
    for (const s of sessions) {
      try {
        s.close();
      } catch {}
    }
    if (tripId && ownerToken) {
      try {
        const del = await apiRequest(`/api/v1/trips/${tripId}`, { method: 'DELETE', token: ownerToken });
        report.teardown = { tripId, deleteStatus: del.status, cleaned: del.ok };
        log('TEARDOWN', `Deleted test trip ${tripId}: HTTP ${del.status}`);
      } catch (err) {
        report.teardown = { tripId, error: err.message, cleaned: false };
      }
    }
  }

  console.log('\n=== STRESS_TEST_SUMMARY_JSON ===');
  console.log(JSON.stringify(report, null, 2));
}

main().catch((err) => {
  console.error('STRESS TEST FAILED:', err);
  console.log('\n=== STRESS_TEST_SUMMARY_JSON ===');
  console.log(JSON.stringify({ ...report, fatalError: String(err?.message || err) }, null, 2));
  process.exit(1);
});

