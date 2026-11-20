import { createFileRoute } from "@tanstack/react-router";
import { getCaller } from "@/lib/auth-session.server";

const HUBSPOT_API_URL = "https://api.hubapi.com";

interface SyncBody {
  action: "upsert_contact" | "create_deal" | "both";
  contact: {
    email?: string;
    phone?: string;
    firstname?: string;
    lastname?: string;
    national_id?: string;
  };
  deal?: {
    dealname: string;
    amount?: number;
    description?: string;
    pipeline?: string;
    dealstage?: string;
  };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

async function hubspotFetch(
  path: string,
  init: RequestInit,
  hubspotKey: string,
) {
  const res = await fetch(`${HUBSPOT_API_URL}${path}`, {
    ...init,
    headers: {
      ...(init.headers || {}),
      Authorization: `Bearer ${hubspotKey}`,
      "Content-Type": "application/json",
    },
  });
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    /* ignore */
  }
  return { ok: res.ok, status: res.status, json: data, text };
}

async function upsertContact(
  contact: SyncBody["contact"],
  hubspotKey: string,
) {
  if (!contact.email && !contact.phone) throw new Error("Contact must have email or phone");

  const properties: Record<string, string> = {};
  if (contact.email) properties.email = contact.email;
  if (contact.phone) properties.phone = contact.phone;
  if (contact.firstname) properties.firstname = contact.firstname;
  if (contact.lastname) properties.lastname = contact.lastname;

  const searchKey = contact.email ? "email" : "phone";
  const searchVal = contact.email || contact.phone!;
  let existingId: string | null = null;

  const search = await hubspotFetch(
    "/crm/v3/objects/contacts/search",
    {
      method: "POST",
      body: JSON.stringify({
        filterGroups: [{ filters: [{ propertyName: searchKey, operator: "EQ", value: searchVal }] }],
        properties: ["email", "phone"],
        limit: 1,
      }),
    },
    hubspotKey,
  );

  if (search.ok && search.json?.results?.length > 0) existingId = search.json.results[0].id;

  if (existingId) {
    const upd = await hubspotFetch(
      `/crm/v3/objects/contacts/${existingId}`,
      { method: "PATCH", body: JSON.stringify({ properties }) },
      hubspotKey,
    );
    if (!upd.ok) throw new Error(`HubSpot update contact failed [${upd.status}]: ${upd.text}`);
    return existingId;
  }

  const cre = await hubspotFetch(
    "/crm/v3/objects/contacts",
    { method: "POST", body: JSON.stringify({ properties }) },
    hubspotKey,
  );
  if (!cre.ok) throw new Error(`HubSpot create contact failed [${cre.status}]: ${cre.text}`);
  return cre.json.id as string;
}

async function createDeal(
  deal: NonNullable<SyncBody["deal"]>,
  contactId: string,
  hubspotKey: string,
) {
  const properties: Record<string, string> = {
    dealname: deal.dealname,
    pipeline: deal.pipeline || "default",
    dealstage: deal.dealstage || "appointmentscheduled",
  };
  if (typeof deal.amount === "number") properties.amount = String(deal.amount);
  if (deal.description) properties.description = deal.description;

  const res = await hubspotFetch(
    "/crm/v3/objects/deals",
    {
      method: "POST",
      body: JSON.stringify({
        properties,
        associations: [
          {
            to: { id: contactId },
            types: [{ associationCategory: "HUBSPOT_DEFINED", associationTypeId: 3 }],
          },
        ],
      }),
    },
    hubspotKey,
  );

  if (!res.ok) throw new Error(`HubSpot create deal failed [${res.status}]: ${res.text}`);
  return res.json.id as string;
}

export const Route = createFileRoute("/api/public/fn/hubspot-sync")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      POST: async ({ request }) => {
        const caller = await getCaller(request);
        if (!caller?.appUser) {
          return new Response(JSON.stringify({ success: false, error: "unauthorized" }), { status: 200, headers: { "Content-Type": "application/json" } });
        }
        try {
          const HUBSPOT_API_KEY = process.env["HUBSPOT_API_KEY"]?.trim();
          if (!HUBSPOT_API_KEY) {
            console.warn("[hubspot-sync] skipped: HubSpot not configured");
            return json({ success: true, skipped: true, reason: "hubspot_not_configured" });
          }

          const body = (await request.json()) as SyncBody;
          if (!body?.action || !body?.contact) {
            return json({ success: false, error: "Invalid body" }, 400);
          }

          let contactId: string | null = null;
          let dealId: string | null = null;

          if (body.action === "upsert_contact" || body.action === "both") {
            contactId = await upsertContact(body.contact, HUBSPOT_API_KEY);
          }

          if ((body.action === "create_deal" || body.action === "both") && body.deal) {
            if (!contactId) {
              contactId = await upsertContact(body.contact, HUBSPOT_API_KEY);
            }
            dealId = await createDeal(body.deal, contactId, HUBSPOT_API_KEY);
          }

          return json({ success: true, contactId, dealId });
        } catch (e) {
          const msg = e instanceof Error ? e.message : "Unknown error";
          console.error("hubspot-sync error:", msg);
          return json({ success: false, error: msg }, 500);
        }
      },
    },
  },
});
