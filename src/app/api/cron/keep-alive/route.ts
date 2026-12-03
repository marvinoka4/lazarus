// Daily cron route: keeps the Supabase database awake and tops up
// consultation slots for every verified doctor. Vercel calls it
// once a day (see vercel.json). Free Supabase projects pause after
// a week without activity, so the keep-alive touch matters even
// when no slots need inserting.

import { NextResponse } from "next/server";

import { createAdminClient } from "@/lib/supabase/admin";
import { missingSlotDays } from "@/lib/domain/directory";

// Lagos is UTC+1 all year, with no daylight saving, so a fixed
// 60 minute shift converts between the wall clock and UTC.
const LAGOS_OFFSET_MINUTES = 60;

// Slot hours on the Lagos wall clock. Each slot is one hour, so
// the last one starts at 16:00 and ends at 17:00. Mirrors the
// seed script.
const SLOT_HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16];

/** The UTC instant of a Lagos wall clock hour on a Lagos day. */
function slotStartUtc(
  year: number,
  month: number,
  day: number,
  lagosHour: number,
): Date {
  return new Date(
    Date.UTC(year, month, day, lagosHour, 0, 0) -
      LAGOS_OFFSET_MINUTES * 60_000,
  );
}

/** The Lagos calendar day that is `dayOffset` days after `now`. */
function lagosCalendarDay(
  now: Date,
  dayOffset: number,
): { year: number; month: number; day: number } {
  const wallClock = new Date(now.getTime() + LAGOS_OFFSET_MINUTES * 60_000);
  const shifted = new Date(
    Date.UTC(
      wallClock.getUTCFullYear(),
      wallClock.getUTCMonth(),
      wallClock.getUTCDate() + dayOffset,
    ),
  );
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth(),
    day: shifted.getUTCDate(),
  };
}

export async function GET(request: Request) {
  // Only the cron secret may call this route.
  const expected = `Bearer ${process.env.CRON_SECRET ?? ""}`;
  if (
    !process.env.CRON_SECRET ||
    request.headers.get("authorization") !== expected
  ) {
    return NextResponse.json({ error: "unauthorised" }, { status: 401 });
  }

  const admin = createAdminClient();

  // Keep-alive touch. The admin client bypasses row level
  // security, so this hits the database even with no rows.
  const { error: touchError } = await admin
    .from("doctors")
    .select("id")
    .limit(1);
  if (touchError) {
    console.error(`Keep-alive query failed: ${touchError.message}`);
    return NextResponse.json({ ok: false }, { status: 500 });
  }

  // Verified doctors only: unverified doctors never appear in the
  // directory, so they get no slots.
  const { data, error: doctorsError } = await admin
    .from("doctors")
    .select("id")
    .eq("verified", true);
  if (doctorsError) {
    console.error(`Could not list doctors: ${doctorsError.message}`);
    return NextResponse.json({ ok: false }, { status: 500 });
  }

  // The admin client is untyped (no generated schema), so the row
  // shapes are declared here instead.
  const doctors = (data ?? []) as { id: string }[];
  if (doctors.length === 0) {
    return NextResponse.json({ ok: true });
  }

  const doctorIds = doctors.map((doctor) => doctor.id);

  const now = new Date();

  // Existing slot starts per doctor. Only future starts are
  // passed on: a slot that already ran today must not stop the
  // route from topping up the rest of today.
  const { data: slotData, error: slotsError } = await admin
    .from("availability_slots")
    .select("doctor_id, start_time")
    .in("doctor_id", doctorIds)
    .gt("start_time", now.toISOString());
  if (slotsError) {
    console.error(`Could not list slots: ${slotsError.message}`);
    return NextResponse.json({ ok: false }, { status: 500 });
  }

  const slots = (slotData ?? []) as { doctor_id: string; start_time: string }[];

  const startsByDoctor = new Map<string, string[]>();
  for (const slot of slots) {
    const list = startsByDoctor.get(slot.doctor_id) ?? [];
    list.push(slot.start_time);
    startsByDoctor.set(slot.doctor_id, list);
  }

  interface SlotRow {
    doctor_id: string;
    start_time: string;
    end_time: string;
  }

  for (const doctorId of doctorIds) {
    const existing = startsByDoctor.get(doctorId) ?? [];
    const missing = missingSlotDays(existing, now);

    for (const dayOffset of missing) {
      const { year, month, day } = lagosCalendarDay(now, dayOffset);

      const rows: SlotRow[] = [];
      for (const hour of SLOT_HOURS) {
        const start = slotStartUtc(year, month, day, hour);
        // Today: skip slots that would already have started.
        if (start.getTime() <= now.getTime()) {
          continue;
        }
        rows.push({
          doctor_id: doctorId,
          start_time: start.toISOString(),
          end_time: new Date(start.getTime() + 3_600_000).toISOString(),
        });
      }

      if (rows.length === 0) {
        continue;
      }

      // One insert per doctor-day. The unique constraint on
      // (doctor_id, start_time) makes this idempotent.
      const { error: insertError } = await admin
        .from("availability_slots")
        .upsert(rows, {
          onConflict: "doctor_id,start_time",
          ignoreDuplicates: true,
        });
      if (insertError) {
        console.error(
          `Could not top up slots for doctor ${doctorId}, day offset ${dayOffset}: ${insertError.message}`,
        );
        return NextResponse.json({ ok: false }, { status: 500 });
      }
    }
  }

  return NextResponse.json({ ok: true });
}
