import { readFile } from "node:fs/promises";
import path from "node:path";
import { createClient } from "@/lib/supabase/server";
import {
  buildPrescriptionPdf,
  type PrescriptionPdfItem,
} from "@/lib/pdf/prescription-pdf";

interface AppointmentRow {
  id: string;
  starts_at: string;
  doctors: {
    specialty: string;
    profiles: { full_name: string } | null;
  } | null;
}

interface PrescriptionRow {
  prescription_items: PrescriptionPdfItem[] | null;
}

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const NO_STORE = { "Cache-Control": "private, no-store" };

function lagosParts(date: Date) {
  const format = (options: Intl.DateTimeFormatOptions, locale: string) =>
    new Intl.DateTimeFormat(locale, {
      timeZone: "Africa/Lagos",
      ...options,
    }).format(date);
  return {
    // en-CA gives YYYY-MM-DD.
    iso: format({ year: "numeric", month: "2-digit", day: "2-digit" }, "en-CA"),
    long: format(
      { weekday: "long", day: "numeric", month: "long", year: "numeric" },
      "en-GB",
    ),
  };
}

async function readLogo(): Promise<Uint8Array | null> {
  try {
    return await readFile(
      path.join(process.cwd(), "public", "brand", "logo-curesync.png"),
    );
  } catch {
    return null;
  }
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ appointmentId: string }> },
) {
  const { appointmentId } = await params;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return new Response("Unauthorised", { status: 401, headers: NO_STORE });
  }

  const notFound = () =>
    new Response("Not found", { status: 404, headers: NO_STORE });

  if (!UUID.test(appointmentId)) return notFound();

  const { data: appointment } = await supabase
    .from("appointments")
    .select("id, starts_at, doctors ( specialty, profiles ( full_name ) )")
    .eq("id", appointmentId)
    .eq("patient_id", user.id)
    .maybeSingle<AppointmentRow>();
  if (!appointment) return notFound();

  const { data: prescription } = await supabase
    .from("prescriptions")
    .select(
      "prescription_items ( medicine, dose, frequency, duration, instructions )",
    )
    .eq("appointment_id", appointment.id)
    .maybeSingle<PrescriptionRow>();
  const items = prescription?.prescription_items ?? [];
  if (!prescription || items.length === 0) return notFound();

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", user.id)
    .maybeSingle<{ full_name: string }>();

  const date = lagosParts(new Date(appointment.starts_at));

  let bytes: Uint8Array;
  try {
    bytes = await buildPrescriptionPdf({
      patientName: profile?.full_name?.trim() || "Patient",
      doctorName: appointment.doctors?.profiles?.full_name?.trim() || "Doctor",
      specialty: appointment.doctors?.specialty,
      dateText: date.long,
      items,
      logoPng: await readLogo(),
    });
  } catch {
    // No details in the message: the data is health data.
    return new Response("Could not create the PDF", {
      status: 500,
      headers: NO_STORE,
    });
  }

  return new Response(Buffer.from(bytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="prescription-${date.iso}.pdf"`,
      "Content-Length": String(bytes.byteLength),
      ...NO_STORE,
    },
  });
}
