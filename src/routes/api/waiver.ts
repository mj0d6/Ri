import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const MAX_FILE = 8 * 1024 * 1024;
const MAX_TOTAL = 20 * 1024 * 1024;
const attachment = z.object({
  type: z.string().trim().min(1).max(60),
  name: z.string().trim().min(1).max(200),
  pathname: z.string().min(1).max(400),
});
const schema = z.object({
  details: z.object({
    first: z.string().trim().min(1).max(50),
    middle: z.string().trim().min(1).max(50),
    last: z.string().trim().min(1).max(50),
    id: z.string().regex(/^[12]\d{9}$/),
    mobile: z.string().regex(/^05\d{8}$/),
    region: z.string().trim().min(1).max(80),
    city: z.string().trim().min(1).max(80),
    age: z.coerce.number().int().min(18).max(120),
    job: z.string().trim().min(1).max(80),
    bank: z.string().trim().min(1).max(100),
    summary: z.string().max(1500),
  }),
  products: z.array(z.object({
    type: z.string().trim().min(1).max(80),
    account: z.string().trim().max(100),
    amount: z.coerce.number().finite().positive().max(100000000),
  })).min(1).max(10),
  consents: z.tuple([z.literal(true), z.literal(true)]),
  signature: z.string().startsWith("data:image/png;base64,").max(350000),
  attachments: z.array(attachment).max(6),
  website: z.string().max(0).optional(),
});

function escapeHtml(s: unknown): string {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

const responseHeaders = { "Cache-Control": "no-store" };

export const Route = createFileRoute("/api/waiver")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!process.env["BLOB_READ_WRITE_TOKEN"]) {
          return Response.json({ error: "خدمة استقبال الطلبات غير مهيأة. يرجى المحاولة لاحقًا." }, { status: 503, headers: responseHeaders });
        }
        const contentLength = Number(request.headers.get("content-length") || 0);
        if (contentLength > 500000) {
          return Response.json({ error: "حجم البيانات المرسلة كبير جدًا" }, { status: 413, headers: responseHeaders });
        }
        let raw: unknown;
        try {
          raw = await request.json();
        } catch {
          return Response.json({ error: "بيانات الطلب غير صالحة" }, { status: 400, headers: responseHeaders });
        }
        const parsed = schema.safeParse(raw);
        if (!parsed.success) {
          return Response.json({ error: "يرجى التحقق من بيانات الطلب والمرفقات والتوقيع" }, { status: 400, headers: responseHeaders });
        }
        const data = parsed.data;
        const { head, put } = await import("@vercel/blob");
        const signatureBytes = Buffer.from(data.signature.slice("data:image/png;base64,".length), "base64");
        if (signatureBytes.length < 100 || signatureBytes.length > 250000 ||
            signatureBytes.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") {
          return Response.json({ error: "التوقيع الإلكتروني غير صالح" }, { status: 400, headers: responseHeaders });
        }
        try {
          const verifiedFiles = [];
          let totalBytes = 0;
          for (const file of data.attachments) {
            if (!/^waiver-inbox\/[0-9a-f-]{36}\/[a-zA-Z0-9_.-]{1,160}\.(pdf|png|jpe?g|webp)$/i.test(file.pathname)) {
              return Response.json({ error: "أحد المرفقات غير صالح" }, { status: 400, headers: responseHeaders });
            }
            const blob = await head(file.pathname);
            if (!blob || blob.size > MAX_FILE || !["application/pdf", "image/png", "image/jpeg", "image/webp"].includes(blob.contentType)) {
              return Response.json({ error: "تعذر التحقق من أحد المرفقات" }, { status: 400, headers: responseHeaders });
            }
            totalBytes += blob.size;
            verifiedFiles.push({ type: file.type, name: file.name, pathname: blob.pathname, size: blob.size, contentType: blob.contentType });
          }
          if (totalBytes > MAX_TOTAL) {
            return Response.json({ error: "مجموع أحجام المرفقات يتجاوز 20 ميجابايت" }, { status: 413, headers: responseHeaders });
          }

          const now = new Date();
          const date = now.toISOString().slice(0, 10).replace(/-/g, "");
          const reference = "RF-" + date + "-" + crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase();
          const folder = "waiver-requests/" + date + "/" + reference;
          const fullName = [data.details.first, data.details.middle, data.details.last].join(" ");
          const total = data.products.reduce((n, p) => n + p.amount, 0);
          const signaturePath = folder + "/signature.png";
          await put(signaturePath, signatureBytes, { access: "private", contentType: "image/png", addRandomSuffix: false });
          const record = {
            reference,
            receivedAt: now.toISOString(),
            details: data.details,
            products: data.products,
            total,
            consents: data.consents,
            signaturePath,
            attachments: verifiedFiles,
            emailTo: process.env["WAIVER_EMAIL_TO"] || "r.iifaanis@gmail.com",
          };
          await put(folder + "/request.json", JSON.stringify(record, null, 2), {
            access: "private", contentType: "application/json", addRandomSuffix: false,
          });

          let notification: "sent" | "not_configured" | "failed" = "not_configured";
          if (process.env["RESEND_API_KEY"]) {
            try {
              const { get } = await import("@vercel/blob");
              const { sendMail } = await import("@/lib/rifans-mail.server");
              const rows: [string, string][] = [
                ["رقم الطلب", reference], ["تاريخ الاستلام", now.toISOString()],
                ["الاسم الثلاثي", fullName], ["الهوية", data.details.id],
                ["رقم الجوال", data.details.mobile],
                ["المنطقة / المدينة", data.details.region + " / " + data.details.city],
                ["العمر", String(data.details.age)], ["الحالة الوظيفية", data.details.job],
                ["الجهة المالية", data.details.bank], ["الإجمالي (ريال)", total.toFixed(2)],
                ["ملخص الحالة", data.details.summary || "-"],
                ["التفويض والشروط", "موافق عليهما"],
              ];
              data.products.forEach((p, i) => rows.push([
                "المنتج " + (i + 1),
                p.type + " | الحساب: " + (p.account || "-") + " | المتبقي: " + p.amount.toFixed(2) + " ر.س",
              ]));
              const html = '<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;color:#250d32"><h2>طلب إعفاء جديد - ريفانس المالية</h2><table style="border-collapse:collapse;width:100%">' +
                rows.map(([k,v]) => '<tr><th style="border:1px solid #ddd;padding:8px;text-align:right;background:#f9f6f0">' + escapeHtml(k) +
                '</th><td style="border:1px solid #ddd;padding:8px">' + escapeHtml(v) + '</td></tr>').join("") +
                '</table><p>تم إرفاق التوقيع الإلكتروني وجميع المستندات بالرسالة.</p></div>';
              const emailAttachments: { filename: string; content: string }[] = [
                { filename: "signature-" + reference + ".png", content: signatureBytes.toString("base64") },
              ];
              for (const file of verifiedFiles) {
                const download = await get(file.pathname, { access: "private" });
                if (!download || download.statusCode !== 200) throw new Error("Unable to retrieve attachment for email");
                const buffer = Buffer.from(await new Response(download.stream).arrayBuffer());
                if (buffer.length !== file.size) throw new Error("Attachment size mismatch");
                emailAttachments.push({ filename: file.type.replace(/[^\p{L}\p{N} -]/gu, "") + "-" + file.name.replace(/[\\/]/g, "_"), content: buffer.toString("base64") });
              }
              const sent = await sendMail({
                to: process.env["WAIVER_EMAIL_TO"] || "r.iifaanis@gmail.com",
                from: process.env["WAIVER_EMAIL_FROM"] || undefined,
                subject: "طلب إعفاء جديد - " + reference + " - " + fullName,
                html,
                attachments: emailAttachments,
              });
              notification = sent && "skipped" in sent && sent.skipped ? "not_configured" : "sent";
            } catch (e) {
              notification = "failed";
              console.error("[waiver] email notification failed for " + reference, e instanceof Error ? e.message : "unknown error");
            }
          }
          try {
            await put(folder + "/notification.json", JSON.stringify({
              reference, status: notification, checkedAt: new Date().toISOString(),
            }), { access: "private", contentType: "application/json", addRandomSuffix: false });
          } catch (error) {
            console.error("[waiver] notification metadata save failed for " + reference);
          }
          return Response.json({ reference, notification }, { headers: responseHeaders });
        } catch (error) {
          console.error("[waiver] submission failed", error instanceof Error ? error.message : "unknown error");
          return Response.json({ error: "تعذر حفظ الطلب حاليًا. لم يُؤكد استلام الطلب، حاول مرة أخرى." }, { status: 500, headers: responseHeaders });
        }
      },
    },
  },
});
