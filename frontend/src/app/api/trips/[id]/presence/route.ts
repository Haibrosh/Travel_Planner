import type { OnlineMember } from '@/types/trip';

type Context = { params: Promise<{ id: string }> };
type Collaborator = OnlineMember & { email: string; status: string };
type Visit = { member: OnlineMember; expires: number };

// The standalone Next server shares these leases across requests. Each tab has its own lease.
const trips = new Map<string, Map<string, Visit>>();
const ttl = 30_000;

async function update(request: Request, context: Context) {
  const { id } = await context.params;
  const session = request.headers.get('X-Trip-Session') ?? '';
  const authorization = request.headers.get('Authorization') ?? '';
  if (!/^\d+$/.test(id) || !/^[\da-f-]{36}$/i.test(session)) {
    return new Response(null, { status: 400 });
  }
  if (!authorization.startsWith('Bearer ')) return new Response(null, { status: 401 });
  const base = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';
  const response = await fetch(base + '/api/v1/trips/' + id + '/collaborators', {
    headers: { Authorization: authorization }, cache: 'no-store',
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) return new Response(null, { status: response.status });
  // Spring has authenticated this JWT and authorized access to this specific roster.
  const { sub } = JSON.parse(Buffer.from(authorization.split('.')[1], 'base64url').toString());
  const collaborators: Collaborator[] = await response.json();
  const self = collaborators.find(c => c.email === sub && c.status === 'ACTIVE');
  if (!self) return new Response(null, { status: 403 });

  const now = Date.now();
  for (const [trip, visits] of trips) {
    for (const [key, visit] of visits) if (visit.expires <= now) visits.delete(key);
    if (!visits.size) trips.delete(trip);
  }
  const visits = trips.get(id) ?? new Map<string, Visit>();
  const key = self.userId + '/' + session;
  if (request.method === 'DELETE') visits.delete(key);
  else {
    const { userId, username, avatarUrl } = self;
    visits.set(key, { member: { userId, username, avatarUrl }, expires: now + ttl });
  }
  if (visits.size) trips.set(id, visits);
  else trips.delete(id);
  const members = new Map([...visits.values()].map(v => [v.member.userId, v.member]));
  return Response.json([...members.values()].sort((a, b) => a.userId - b.userId));
}

export const POST = update;
export const DELETE = update;
