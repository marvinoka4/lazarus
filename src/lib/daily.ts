import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Server-only Daily module. DAILY_API_KEY is read here and nowhere else.
 * Errors carry only a short fixed message and an HTTP status, never a
 * response body, a room name or any appointment data.
 */

const DAILY_API = "https://api.daily.co/v1";

/** 2027-02-01T00:00:00Z, the end of 31 January 2027. */
export const ROOM_EXPIRY_UNIX = 1801440000;

/** Meeting tokens last at most two hours. */
export const TOKEN_LIFETIME_SECONDS = 7200;

export class DailyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DailyError";
  }
}

export type DailyDeps = {
  fetch: typeof fetch;
  /** Current time in seconds since the epoch. */
  nowSeconds: () => number;
  apiKey: () => string | undefined;
};

const defaultDeps: DailyDeps = {
  fetch: (...args) => fetch(...args),
  nowSeconds: () => Math.floor(Date.now() / 1000),
  apiKey: () => process.env.DAILY_API_KEY,
};

function call(
  deps: DailyDeps,
  path: string,
  init?: { method: "POST"; body: unknown },
): Promise<Response> {
  const key = deps.apiKey();
  if (!key) {
    throw new DailyError("Daily is not configured.");
  }
  return deps.fetch(`${DAILY_API}${path}`, {
    method: init?.method ?? "GET",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: init ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
}

async function readRoomUrl(res: Response): Promise<string> {
  let url: unknown;
  try {
    url = ((await res.json()) as { url?: unknown }).url;
  } catch {
    throw new DailyError("Daily returned an unreadable response.");
  }
  if (typeof url !== "string" || url.length === 0) {
    throw new DailyError("Daily response had no room URL.");
  }
  return url;
}

/**
 * Returns the room URL, creating the private room if it does not exist.
 * The URL always comes from the API response.
 */
export async function getOrCreateRoom(
  name: string,
  deps: DailyDeps = defaultDeps,
): Promise<{ url: string }> {
  const encoded = encodeURIComponent(name);

  const existing = await call(deps, `/rooms/${encoded}`);
  if (existing.ok) {
    return { url: await readRoomUrl(existing) };
  }
  if (existing.status !== 404) {
    throw new DailyError(`Daily room lookup failed (${existing.status}).`);
  }

  const created = await call(deps, "/rooms", {
    method: "POST",
    body: {
      name,
      privacy: "private",
      properties: { exp: ROOM_EXPIRY_UNIX },
    },
  });
  if (created.ok) {
    return { url: await readRoomUrl(created) };
  }

  // A concurrent request may have created the room first. Read it again.
  const again = await call(deps, `/rooms/${encoded}`);
  if (again.ok) {
    return { url: await readRoomUrl(again) };
  }
  throw new DailyError(`Daily room creation failed (${created.status}).`);
}

/** Mints a meeting token for one user in one room, valid for up to 2 hours. */
export async function createMeetingToken(
  input: { roomName: string; isOwner: boolean; userName: string },
  deps: DailyDeps = defaultDeps,
): Promise<string> {
  const res = await call(deps, "/meeting-tokens", {
    method: "POST",
    body: {
      properties: {
        room_name: input.roomName,
        user_name: input.userName,
        is_owner: input.isOwner,
        exp: deps.nowSeconds() + TOKEN_LIFETIME_SECONDS,
      },
    },
  });
  if (!res.ok) {
    throw new DailyError(`Daily token request failed (${res.status}).`);
  }
  let token: unknown;
  try {
    token = ((await res.json()) as { token?: unknown }).token;
  } catch {
    throw new DailyError("Daily returned an unreadable response.");
  }
  if (typeof token !== "string" || token.length === 0) {
    throw new DailyError("Daily response had no token.");
  }
  return token;
}

/** Minimal admin client shape, so tests can pass a stub. */
export type RoomNameStore = {
  from(table: "appointments"): {
    update(values: { daily_room_name: string }): {
      eq(column: "id", value: string): {
        eq(column: "daily_room_name", value: string): {
          select(columns: "id"): PromiseLike<{
            data: unknown[] | null;
            error: unknown;
          }>;
        };
      };
    };
    select(columns: "daily_room_name"): {
      eq(column: "id", value: string): {
        single(): PromiseLike<{
          data: { daily_room_name: string } | null;
          error: unknown;
        }>;
      };
    };
  };
};

/**
 * Stores the room name with a conditional update (only while it is still
 * empty). If another request stored a name first, that name is re-read and
 * used. The admin client is used for this and nothing else.
 */
export async function ensureRoomName(
  appointmentId: string,
  store: RoomNameStore = createAdminClient() as unknown as RoomNameStore,
): Promise<string> {
  const wanted = `appt-${appointmentId}`;
  const { data, error } = await store
    .from("appointments")
    .update({ daily_room_name: wanted })
    .eq("id", appointmentId)
    .eq("daily_room_name", "")
    .select("id");
  if (error) {
    throw new DailyError("Could not store the room name.");
  }
  if (data && data.length > 0) {
    return wanted;
  }

  const read = await store
    .from("appointments")
    .select("daily_room_name")
    .eq("id", appointmentId)
    .single();
  const stored = read.data?.daily_room_name;
  if (read.error || !stored) {
    throw new DailyError("Could not read the room name.");
  }
  return stored;
}

/**
 * Full flow for the consult page. Call it only after the access check has
 * passed. Returns only what the browser needs.
 */
export async function prepareCall(
  input: {
    appointmentId: string;
    userName: string;
    isDoctor: boolean;
    /** The stored name when the appointment already has one, else "". */
    storedRoomName: string;
  },
  deps: DailyDeps = defaultDeps,
  store?: RoomNameStore,
): Promise<{ roomUrl: string; token: string }> {
  const roomName =
    input.storedRoomName || (await ensureRoomName(input.appointmentId, store));
  const room = await getOrCreateRoom(roomName, deps);
  const token = await createMeetingToken(
    { roomName, isOwner: input.isDoctor, userName: input.userName },
    deps,
  );
  return { roomUrl: room.url, token };
}
