import { describe, expect, it } from "vitest";
import { calBookingToIngest, formatCallTime, parseCalEvent } from "@/lib/calcom/booking";

const ctx = { companyId: "c1", connectionId: "k1", formName: "Llamada presupuestos (Cal.com)" };

describe("reservas de Cal.com", () => {
  it("lee el evento, la reserva original y el slug", () => {
    const e = parseCalEvent({ triggerEvent: "BOOKING_RESCHEDULED", payload: { uid: "n", rescheduleUid: "o", eventType: { slug: "presupuestos" } } });
    expect(e).toMatchObject({ trigger: "BOOKING_RESCHEDULED", uid: "n", rescheduledFrom: "o", eventSlug: "presupuestos" });
    expect(parseCalEvent(null)).toMatchObject({ trigger: "", uid: null });
  });

  it("hora de la llamada en Madrid", () => {
    expect(formatCallTime("2026-07-01T08:00:00Z")).toMatch(/1 de julio de 2026.*10:00/);
    expect(formatCallTime("no-fecha")).toBeNull();
    expect(formatCallTime(null)).toBeNull();
  });

  it("traduce respuestas, teléfono, email y UTM", () => {
    const p = calBookingToIngest(parseCalEvent({
      triggerEvent: "BOOKING_CREATED",
      payload: {
        uid: "u1", type: "presupuestos", startTime: "2026-12-09T09:30:00Z",
        responses: { name: "Ana", email: { value: "ANA@Test.es" }, attendeePhoneNumber: { value: "612 345 678" },
          obra: { label: "Tipo de obra", value: ["Baño", "Cocina"] }, vacio: { label: "X", value: "" } },
        tracking: { utm_source: "fb", utm_content: "video1" },
      },
    }), ctx);
    expect(p).toMatchObject({
      source: "calendario", provider: "calcom", external_id: "u1", external_form_id: "presupuestos",
      full_name: "Ana", email: "ana@test.es", phone_e164: "+34612345678", ad_name: "video1", is_organic: false,
    });
    expect(p.form_answers).toEqual([
      { pregunta: "Llamada reservada", respuesta: expect.stringMatching(/10:30/) },
      { pregunta: "Tipo de obra", respuesta: "Baño, Cocina" },
      { pregunta: "Origen (UTM)", respuesta: "utm_source=fb · utm_content=video1" },
    ]);
  });

  it("sin UTM es orgánico; usa los datos del asistente si faltan respuestas", () => {
    const p = calBookingToIngest(parseCalEvent({ triggerEvent: "BOOKING_CREATED", payload: { uid: "u2", attendees: [{ name: "Luis", email: "l@x.es" }] } }), ctx);
    expect(p).toMatchObject({ full_name: "Luis", email: "l@x.es", is_organic: true, ad_name: null, phone_e164: null });
  });
});
